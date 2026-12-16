import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const APP_DIR = import.meta.dirname;
const REPO_ROOT = resolve(APP_DIR, '..', '..');
export const SPIKE_PORT = 5199;

/** 驗證頁專用靜態資料：只對映唯讀來源，拒絕路徑穿越。 */
const PARTS_DIRS: readonly string[] = [
  resolve(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face'),
  resolve(REPO_ROOT, 'assets', 'cats', 'shared_variants'),
  resolve(REPO_ROOT, 'assets', 'cats', 'poses'),
];
const MOUNTS: ReadonlyArray<{ prefix: string; dirs: readonly string[] }> = [
  { prefix: '/_riv/', dirs: [resolve(REPO_ROOT, 'assets', 'rive')] },
  { prefix: '/_parts/', dirs: PARTS_DIRS },
  { prefix: '/_slots/', dirs: [resolve(REPO_ROOT, 'test-results', '_tmp', 'rive-web-spike', 'slots')] },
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
          const allNames = new Set<string>();
          for (const d of mount.dirs) {
            if (!existsSync(d)) continue;
            for (const f of readdirSync(d)) {
              if (f.toLowerCase().endsWith('.png')) allNames.add(f);
            }
          }
          res.setHeader('Content-Type', MIME['.json']!);
          res.end(JSON.stringify([...allNames].sort()));
          return;
        }
        let target: string | null = null;
        for (const d of mount.dirs) {
          const candidate = normalize(join(d, rel));
          if (candidate.startsWith(d + sep) && existsSync(candidate) && statSync(candidate).isFile()) {
            target = candidate;
            break;
          }
        }
        if (!target) {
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
