/**
 * SHINUAN-BUG-64：local-sandbox HTTP API 測試之「程序內」傳輸層（不建立真實 TCP 連線）。
 *
 * 背景：Windows + Node v24.15.0 上，Vitest worker 於 127.0.0.1 loopback HTTP 往返期間會隨機原生崩潰
 * （`0xC0000409`）。依 PO 決策（SHINUAN-BUG-64 po-decisions.md §3 第一順位），API 測試改為不監聽任何埠、
 * 不對 127.0.0.1 發出 loopback 連線。
 *
 * 做法：伺服器端仍是真實 `node:http` `Server`（`createServer(createSandboxHandler(...))`，不呼叫 `listen`），
 * 用戶端仍是真實 `node:http` `request`；兩者之間以記憶體內的成對 Duplex 串流取代 TCP socket
 * （`server.emit('connection', serverSide)` ＋ `request({ createConnection: () => clientSide })`）。
 * 因此請求／回應仍完整經過 Node HTTP 序列化與解析（Host、Origin、Content-Type、Allow 標頭、狀態碼、主體），
 * 只有傳輸層不同。
 *
 * - `startInProcessServer(handler)`：建立伺服器並以虛擬 `http://127.0.0.1:<虛擬埠>` 註冊（不佔用真實埠）。
 * - `inProcessFetch(url, init)`：以 WHATWG `Response` 回傳，供原本呼叫全域 `fetch` 的測試沿用相同斷言。
 * - `inProcessHttpRequest(options, callback)`：與 `node:http` `request` 相同介面，供可自訂 Host／Origin 之原始請求。
 */
import {
  createServer,
  request as httpRequest,
  type ClientRequest,
  type IncomingMessage,
  type RequestListener,
  type RequestOptions,
} from 'node:http';
import { Duplex } from 'node:stream';

export interface InProcessServer {
  /** 虛擬 base URL（`http://127.0.0.1:<虛擬埠>`），僅用於路由到本程序內之伺服器，未監聽任何真實埠。 */
  readonly baseUrl: string;
  /** 解除註冊並銷毀尚未關閉之記憶體連線（可重複呼叫）。 */
  close(): Promise<void>;
}

interface Registered {
  readonly emitConnection: (socket: Duplex) => void;
}

const VIRTUAL_HOST = '127.0.0.1';
const registry = new Map<string, Registered>();
let nextVirtualPort = 41_000;

/** 建立記憶體內成對 Duplex：一端寫入的資料由另一端讀出（含背壓與 EOF 傳遞），取代 TCP socket。 */
function createDuplexPair(): [Duplex, Duplex] {
  const sides: Duplex[] = [];
  const pendingWrite: ((() => void) | null)[] = [null, null];
  const make = (index: 0 | 1): Duplex =>
    new Duplex({
      read() {
        const resume = pendingWrite[1 - index];
        if (resume) {
          pendingWrite[1 - index] = null;
          resume();
        }
      },
      write(chunk: Buffer, _encoding, callback) {
        const peer = sides[1 - index]!;
        if (peer.destroyed) {
          callback(new Error('in-process peer socket destroyed'));
          return;
        }
        if (peer.push(chunk)) callback();
        else pendingWrite[index] = () => callback();
      },
      final(callback) {
        const peer = sides[1 - index]!;
        if (!peer.destroyed) peer.push(null);
        callback();
      },
      destroy(error, callback) {
        pendingWrite[index] = null;
        const peer = sides[1 - index]!;
        if (!peer.destroyed) peer.destroy();
        callback(error);
      },
    });
  sides.push(make(0), make(1));
  return [sides[0]!, sides[1]!];
}

/** 以真實 `node:http` Server（不 listen）承接 handler，註冊於虛擬位址。 */
export function startInProcessServer(handler: RequestListener): InProcessServer {
  const server = createServer(handler);
  const port = nextVirtualPort;
  nextVirtualPort += 1;
  const key = `${VIRTUAL_HOST}:${port}`;
  const sockets = new Set<Duplex>();
  registry.set(key, {
    emitConnection: (socket) => {
      sockets.add(socket);
      socket.once('close', () => sockets.delete(socket));
      server.emit('connection', socket);
    },
  });
  return {
    baseUrl: `http://${key}`,
    close: async () => {
      registry.delete(key);
      for (const socket of sockets) socket.destroy();
      sockets.clear();
    },
  };
}

function lookup(hostname: string, port: string | number | null | undefined): Registered {
  const key = `${hostname}:${String(port ?? '')}`;
  const target = registry.get(key);
  if (target === undefined) {
    throw Object.assign(new Error(`in-process server not found for ${key} (no real TCP connection is attempted)`), {
      code: 'ECONNREFUSED',
    });
  }
  return target;
}

/**
 * 與 `node:http` `request(options, callback)` 相同介面；依 `hostname`／`port` 找到本程序內之伺服器，
 * 以記憶體 Duplex 取代 TCP（不經 Agent，不重用連線）。
 */
export function inProcessHttpRequest(options: RequestOptions, callback: (res: IncomingMessage) => void): ClientRequest {
  const target = lookup(options.hostname ?? options.host ?? VIRTUAL_HOST, options.port);
  const [clientSide, serverSide] = createDuplexPair();
  target.emitConnection(serverSide);
  const req = httpRequest({ ...options, createConnection: () => clientSide }, (res) => {
    res.once('end', () => clientSide.destroy());
    res.once('error', () => clientSide.destroy());
    callback(res);
  });
  req.once('error', () => clientSide.destroy());
  return req;
}

/** fetch 會將這些方法名稱正規化為大寫（WHATWG Fetch「normalize a method」）。 */
const NORMALIZED_METHODS = new Set(['DELETE', 'GET', 'HEAD', 'OPTIONS', 'POST', 'PUT']);
const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);

/**
 * 以程序內傳輸層模擬全域 `fetch`（僅支援字串主體；本測試套件之全部呼叫皆為字串或無主體）。
 * 與 fetch 一致之行為：方法名稱正規化、字串主體未指定 Content-Type 時補 `text/plain;charset=UTF-8`、
 * 補 `Content-Length`、Host 取自 URL。
 */
export function inProcessFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    try {
      const url = new URL(String(input)); // 僅型別修正（SHINUAN-WEB-E2E-01 D5）：避免 undici-types 與 node:url 的 URL 型別不相容
      const rawMethod = init.method ?? 'GET';
      const method = NORMALIZED_METHODS.has(rawMethod.toUpperCase()) ? rawMethod.toUpperCase() : rawMethod;
      const headers = new Headers(init.headers as ConstructorParameters<typeof Headers>[0]); // 僅型別修正（D5）
      const body = init.body ?? undefined;
      if (body !== undefined && body !== null && typeof body !== 'string') {
        throw new TypeError('inProcessFetch only supports string request bodies.');
      }
      if (typeof body === 'string') {
        if (!headers.has('content-type')) headers.set('content-type', 'text/plain;charset=UTF-8');
        headers.set('content-length', String(Buffer.byteLength(body)));
      }
      const req = inProcessHttpRequest(
        {
          hostname: url.hostname,
          port: url.port,
          path: `${url.pathname}${url.search}`,
          method,
          headers: Object.fromEntries(headers.entries()),
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('error', reject);
          res.on('end', () => {
            const responseHeaders = new Headers();
            for (let i = 0; i + 1 < res.rawHeaders.length; i += 2) {
              responseHeaders.append(res.rawHeaders[i]!, res.rawHeaders[i + 1]!);
            }
            const status = res.statusCode ?? 0;
            const hasBody = method !== 'HEAD' && !NULL_BODY_STATUSES.has(status);
            resolve(
              new Response(hasBody ? Buffer.concat(chunks) : null, {
                status,
                statusText: res.statusMessage ?? '',
                headers: responseHeaders,
              }),
            );
          });
        },
      );
      req.on('error', reject);
      if (typeof body === 'string') req.write(body);
      req.end();
    } catch (error) {
      reject(error);
    }
  });
}
