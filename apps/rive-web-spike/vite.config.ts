import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const APP_DIR = import.meta.dirname;
const REPO_ROOT = resolve(APP_DIR, '..', '..');
export const SPIKE_PORT = 5199;

/** 驗證頁專用靜態資料：只對映 3 個唯讀來源，拒絕路徑穿越。 */
const MOUNTS: ReadonlyArray<{ prefix: string; dir: string }> = [
  { prefix: '/_riv/', dir: resolve(REPO_ROOT, 'assets', 'rive') },
  { prefix: '/_parts/', dir: resolve(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face') },
  { prefix: '/_slots/', dir: resolve(REPO_ROOT, 'test-results', '_tmp', 'rive-web-spike', 'slots') },
];

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.riv': 'application/octet-stream',
  '.json': 'application/json',
};

function staticMounts(): Plugin {
  return {
    name: 'shinuan-rive-web-spike-static',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0] ?? '';
        const mount = MOUNTS.find((m) => url.startsWith(m.prefix));
        if (!mount) return next();
        const rel = decodeURIComponent(url.slice(mount.prefix.length));
        // 列出 _parts 內可供預合成的 PNG（瀏覽器內合成模式使用）
        if (mount.prefix === '/_parts/' && rel === 'index.json') {
          const names = readdirSync(mount.dir).filter((f) => f.toLowerCase().endsWith('.png')).sort();
          res.setHeader('Content-Type', MIME['.json']!);
          res.end(JSON.stringify(names));
          return;
        }
        const target = normalize(join(mount.dir, rel));
        if (!target.startsWith(mount.dir + sep) || !existsSync(target) || !statSync(target).isFile()) {
          res.statusCode = 404;
          res.end(`not found: ${url}`);
          return;
        }
        res.setHeader('Content-Type', MIME[extname(target).toLowerCase()] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        createReadStream(target).pipe(res);
      });
    },
  };
}

export default defineConfig({
  root: APP_DIR,
  plugins: [staticMounts()],
  server: { port: SPIKE_PORT, strictPort: true, host: '127.0.0.1', fs: { allow: [REPO_ROOT] } },
  build: { outDir: resolve(REPO_ROOT, 'test-results', '_tmp', 'rive-web-spike', 'dist'), emptyOutDir: true },
});
