/**
 * 本機 Sandbox HTTP 路由（S1-03 設計 §4.6）。
 *
 * - `GET /`、`GET /api/status`、`GET /api/breeds`、`POST /api/genetics/roll`、`POST /api/genetics/simulate`
 * - 所有基因生成一律呼叫 `@shinuan/game-core` GeneticsEngine；本檔只做輸入驗證、轉發與計數彙整。
 * - 請求體上限 16 KB；非法輸入統一 HTTP 400 `{ ok: false, code, message }`；未知路徑 404；不支援之 Method 405。
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  APPEARANCE_LAYER_NAMES,
  BREED_IDS,
  RARE_MUTATION_TRAITS,
  type AppearanceLayerName,
  type BreedId,
  type ValidatedGameConfig,
} from '@shinuan/contracts';
import {
  GENETICS_VERSION,
  GeneticsEngine,
  GeneticsError,
  PRNG_ALGORITHM_VERSION,
  type GeneticsGenerationResult,
} from '@shinuan/game-core';
import { renderDashboardPage } from './page';
import { DEFAULT_STATUS } from './status';
import { summarizeSimulation } from './simulate';

export const PRD_VERSION = 'v2.1.29' as const;
export const MAX_BODY_BYTES = 16 * 1024;
export const SIMULATE_DEFAULT_COUNT = 1000;
export const SIMULATE_MAX_COUNT = 5000;
export const SIMULATE_DEFAULT_SEED_PREFIX = 'seed_';
export const MAX_SEED_LENGTH = 256;
export const MAX_SEED_PREFIX_LENGTH = 64;

export type ConfigSource = 'content' | 'fallback';

export interface SandboxHandlerOptions {
  readonly config: ValidatedGameConfig;
  readonly configSource: ConfigSource;
  /** 產生預設盲盒種子用之時間來源（僅 Sandbox 使用；測試可注入固定值）。 */
  readonly now?: () => number;
}

export type SandboxHandler = (req: IncomingMessage, res: ServerResponse) => void;

class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  });
  res.end(text);
}

function sendError(res: ServerResponse, status: number, code: string, message: string, headers?: Record<string, string>): void {
  sendJson(res, status, { ok: false, code, message }, headers);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(new HttpError(400, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${MAX_BODY_BYTES} bytes.`));
        return;
      }
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (error) => reject(error));
  });
}

async function readJsonObject(req: IncomingMessage): Promise<Record<string, unknown>> {
  const text = await readBody(req);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

function requireBreed(value: unknown, field: string): BreedId {
  if (typeof value !== 'string' || !(BREED_IDS as readonly string[]).includes(value)) {
    throw new HttpError(400, 'INVALID_BREED', `${field} must be one of ${BREED_IDS.join(', ')}.`);
  }
  return value as BreedId;
}

/** 單貓顯示標註（純比對既有結果欄位，不含遺傳規則）。 */
function annotate(result: GeneticsGenerationResult): {
  readonly rareLayers: readonly AppearanceLayerName[];
  readonly correctedLayers: readonly AppearanceLayerName[];
} {
  const rareMap = RARE_MUTATION_TRAITS as Readonly<Partial<Record<AppearanceLayerName, string>>>;
  const appearance = result.genetics.appearance;
  return {
    rareLayers: APPEARANCE_LAYER_NAMES.filter((layer) => rareMap[layer] === appearance[layer]),
    correctedLayers: APPEARANCE_LAYER_NAMES.filter((layer) => result.trace.rawLayers[layer] !== appearance[layer]),
  };
}

export function createSandboxHandler(options: SandboxHandlerOptions): SandboxHandler {
  const { config, configSource } = options;
  const now = options.now ?? (() => Date.now());
  const engine = new GeneticsEngine(config);
  let seedSequence = 0;

  const versions = {
    prngAlgorithmVersion: PRNG_ALGORITHM_VERSION,
    geneticsVersion: GENETICS_VERSION,
    rulesVersion: config.breeds.version,
  };

  const statusBody = () => ({
    ok: true,
    name: DEFAULT_STATUS.name,
    phase: 'Phase A / S1-03',
    healthy: true,
    configSource,
    prdVersion: PRD_VERSION,
    versions,
    breedCount: config.breeds.breeds.length,
    foodCount: config.foodCatalog.items.length,
  });

  const routes: Record<string, { readonly method: 'GET' | 'POST'; readonly handle: (req: IncomingMessage, res: ServerResponse) => Promise<void> }> = {
    '/': {
      method: 'GET',
      handle: async (_req, res) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(renderDashboardPage({ configSource, prdVersion: PRD_VERSION, versions, breedCount: config.breeds.breeds.length }));
      },
    },
    '/api/status': {
      method: 'GET',
      handle: async (_req, res) => sendJson(res, 200, statusBody()),
    },
    '/api/breeds': {
      method: 'GET',
      handle: async (_req, res) => sendJson(res, 200, { ok: true, version: config.breeds.version, breeds: config.breeds.breeds }),
    },
    '/api/genetics/roll': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const fatherBreed = requireBreed(body['fatherBreed'], 'fatherBreed');
        const motherBreed = requireBreed(body['motherBreed'], 'motherBreed');
        const rawSeed = body['seed'];
        let seed: string;
        let seedGenerated = false;
        if (rawSeed === undefined || rawSeed === null || (typeof rawSeed === 'string' && rawSeed.trim() === '')) {
          seedSequence += 1;
          seed = `blindbox-${now()}-${seedSequence}`;
          seedGenerated = true;
        } else if (typeof rawSeed === 'string' && rawSeed.length <= MAX_SEED_LENGTH) {
          seed = rawSeed;
        } else {
          throw new HttpError(400, 'INVALID_SEED', `seed must be a string of at most ${MAX_SEED_LENGTH} characters.`);
        }
        const result = engine.generate({ fatherBreed, motherBreed, seed });
        sendJson(res, 200, { ok: true, seedGenerated, ...result, annotations: annotate(result) });
      },
    },
    '/api/genetics/simulate': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const fatherBreed = requireBreed(body['fatherBreed'], 'fatherBreed');
        const motherBreed = requireBreed(body['motherBreed'], 'motherBreed');
        const rawCount = body['count'];
        const count = rawCount === undefined ? SIMULATE_DEFAULT_COUNT : rawCount;
        if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > SIMULATE_MAX_COUNT) {
          throw new HttpError(400, 'INVALID_COUNT', `count must be an integer in 1..${SIMULATE_MAX_COUNT}.`);
        }
        const rawPrefix = body['seedPrefix'];
        const seedPrefix = rawPrefix === undefined ? SIMULATE_DEFAULT_SEED_PREFIX : rawPrefix;
        if (typeof seedPrefix !== 'string' || seedPrefix.length > MAX_SEED_PREFIX_LENGTH) {
          throw new HttpError(
            400,
            'INVALID_SEED_PREFIX',
            `seedPrefix must be a string of at most ${MAX_SEED_PREFIX_LENGTH} characters.`,
          );
        }
        const seeds = Array.from({ length: count }, (_, i) => `${seedPrefix}${String(i + 1).padStart(4, '0')}`);
        const results = seeds.map((seed) => engine.generate({ fatherBreed, motherBreed, seed }));
        const summary = summarizeSimulation(results, {
          fatherBreed,
          motherBreed,
          seedPrefix,
          seeds,
          compatibility: config.appearanceCompatibility,
        });
        sendJson(res, 200, { ok: true, ...summary });
      },
    },
  };

  return (req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    const route = Object.hasOwn(routes, pathname) ? routes[pathname] : undefined;
    if (route === undefined) {
      req.resume();
      sendError(res, 404, 'NOT_FOUND', `No route for ${pathname}.`);
      return;
    }
    if (req.method !== route.method) {
      req.resume();
      sendError(res, 405, 'METHOD_NOT_ALLOWED', `${req.method ?? ''} is not allowed for ${pathname}.`, {
        allow: route.method,
      });
      return;
    }
    route.handle(req, res).catch((error: unknown) => {
      if (res.headersSent) {
        res.end();
        return;
      }
      if (error instanceof HttpError) {
        sendError(res, error.status, error.code, error.message);
      } else if (error instanceof GeneticsError) {
        sendError(res, 400, error.code, error.message);
      } else {
        sendError(res, 500, 'INTERNAL_ERROR', error instanceof Error ? error.message : String(error));
      }
    });
  };
}
