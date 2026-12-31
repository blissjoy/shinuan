/**
 * 量測各姿勢的貓身範圍，產生 `CatBoundsData.kt`（放養視窗大小的依據，#264）。更換 `.riv` 或貓圖素材後須重跑。
 *
 *   node scripts/measure-cat-window.mjs compose <工作目錄>   # 合成量測用的槽位圖；獨立一步，結束後即釋放約 2 GB 記憶體
 *   node scripts/measure-cat-window.mjs measure <工作目錄> [名稱規則]  # 中斷後重跑會略過已完成的項目；可用規則分批平行（如 ^body、^cat/normal）
 *   node scripts/measure-cat-window.mjs generate <工作目錄>  # 寫入 CatBoundsData.kt 與整貓核對資料 test/fixtures/cat-window-whole.json
 *   node scripts/measure-cat-window.mjs report <工作目錄>    # 列出各尾型 × 體型的視窗大小與透明比例
 *
 * 每張槽位圖只由體型、頭型、耳型、尾型其中之一決定（胸毛另受毛長、側面尾巴另受體型影響），所以分「軀幹、頭、尾」三部位各自量，
 * 使用時依貓的體型、頭型、尾型取聯集，涵蓋全部組合。耳型、毛長未傳給原生端，以疊圖一次涵蓋。
 * 體型等級 1、2 只改變身體，另量一組 `body/<體型>/<骨架>/fat`（兩個等級疊圖），其他部位沿用。
 * 另以 20 隻未拆部位的整貓（5 體型 × 4 頭型）量同一批姿勢，由 `overlay-cat-window.test.ts` 核對拆部位的結果。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire, registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CAT_IMAGE_DIRS, CAT_SIDE_DIR, RIV_PATH as RIV, kindOf, rivSha, sourcesSha } from './cat-window-sources.mjs';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const OUT = join(import.meta.dirname, '../android/app/src/main/java/com/shinuan/vslice/overlay/CatBoundsData.kt');
const WHOLE_OUT = join(import.meta.dirname, '../test/fixtures/cat-window-whole.json');
const HEADS = ['standard_round', 'chubby_round', 'flat_face', 'square_muzzle'];
const EARS = ['pointed_medium', 'small_round', 'tufted_large', 'folded_tip'];
const TAILS = ['long_straight', 'fluffy_plume', 'short_bobtail', 'kinked_kirin'];
const BODIES = ['normal', 'chubby', 'large_fluffy', 'giant_fluffy', 'short_legs'];
const CANVAS = 256; // 每格等於 1024 畫布的 4 單位，範圍向外取整
const ALPHA_MIN = 8; // 低於此值肉眼看不到
const shapeOf = (body) => (body === 'short_legs' ? 1 : 0);

const riv = rivSha();
const sources = sourcesSha();
const sha = `${riv} ${sources}`;
const [mode, workDir, only = ''] = process.argv.slice(2);
if (!workDir || !['compose', 'measure', 'generate', 'report'].includes(mode)) throw new Error('用法：compose|measure|generate|report <工作目錄> [名稱規則]');
mkdirSync(workDir, { recursive: true });

/** 部位清單：`cats` 為要疊在一起的外觀。 */
function parts() {
  const list = BODIES.map((body) => ({ name: `body/${body}/${shapeOf(body)}`, kind: 'body', shape: shapeOf(body), cats: [0, 1].map((fur) => ({ body, fur })) }));
  for (const body of BODIES) list.push({ name: `body/${body}/${shapeOf(body)}/fat`, kind: 'body', shape: shapeOf(body), cats: [1, 2].flatMap((level) => [0, 1].map((fur) => ({ body, fur, level }))) });
  for (const shape of [0, 1]) {
    const bodies = BODIES.filter((b) => shapeOf(b) === shape);
    for (const head of HEADS) list.push({ name: `head/${head}/${shape}`, kind: 'head', shape, cats: EARS.map((ears) => ({ body: bodies[0], head, ears })) });
    for (const tail of TAILS) list.push({ name: `tail/${tail}/${shape}`, kind: 'tail', shape, cats: bodies.flatMap((body) => [0, 1].map((fur) => ({ body, tail, fur }))) });
  }
  return list;
}

/** 整貓核對：每種體型 × 頭型一隻，尾型、耳型輪替，使體型 × 尾型、頭型 × 尾型、頭型 × 耳型也各出現一次以上。 */
function wholeCats() {
  return BODIES.flatMap((body, b) => HEADS.map((head, h) => {
    const cat = { body, head, tail: TAILS[(h + b) % 4], ears: EARS[(h + 3 * b + 1) % 4], fur: (h + (b >> 1)) % 2 };
    return { name: `cat/${body}/${head}/${cat.tail}/${cat.ears}/${cat.fur}`, kind: 'cat', shape: shapeOf(body), cats: [cat] };
  }));
}

/** 要量的姿勢。`key` 為 c＋coreAnimIndex 或 l＋localMotionIndex；側面動作加 R／L 朝向。 */
function poses(tails) {
  const list = [];
  const looks = [];
  for (const [turnDir, look] of [[-1, -1], [1, 1], [0, 0]]) for (const petTilt of [-0.6, 0.6]) looks.push({ turnDir, lookX: look, lookY: look, petTilt });
  const rest = { turnDir: 0, petTilt: 0, lookX: 0, lookY: 0 };
  for (const t of tails) {
    for (const c of [0, 1, 2, 3, 4, 5, 6, 7, 14, 21, 22, 23, 24, 25]) {
      const combos = [...looks.map((set) => ({ set, skip: 3, n: 4, ms: 200 })), { set: rest, skip: 3, n: 8, ms: 250 }];
      if (c === 0 || c === 2 || c === 6) combos.push({ set: { isHealthCritical: true }, skip: 3, n: 5, ms: 250 }, { set: { isHealthCritical: false, isSleeping: true }, skip: 3, n: 5, ms: 250 });
      list.push({ key: `c${c}`, t, pre: { coreAnimIndex: c, tailStateIndex: t, isSleeping: c === 3 || c === 14 }, combos });
    }
    // 貓可能正在做自主行為（打盹、伸懶腰、理毛），取樣時間須對準；也可能與局部動作重疊
    const stretch = (key, wait, set, n, ms) => list.push({ key, t, pre: { coreAnimIndex: 2, tailStateIndex: t }, combos: [{ set: { coreAnimIndex: 0 }, skip: 59, n: 0, ms: 1000 }, { set: {}, skip: wait, n: 0, ms: 100 }, { set, skip: 0, n, ms }] });
    for (const turnDir of [-1, 0, 1]) stretch('c0', 0, { turnDir, lookX: turnDir, lookY: turnDir, petTilt: 0.6 * turnDir }, 30, 100);
    for (const local of [1, 2, 3, 4, 5]) stretch(`l${local}`, 12, { localMotionIndex: local }, 24, 50);
    for (const [d, f] of [['R', 1], ['L', -1]]) stretch(`l9${d}`, 12, { turnDir: f, localMotionIndex: 9 }, 24, 50);
    for (const c of [0, 1]) list.push({ key: 'l1', t, pre: { coreAnimIndex: c, localMotionIndex: 1, tailStateIndex: t }, combos: looks.map((set) => ({ set, skip: 5, n: 6, ms: 70 })) });
    for (const f of [-1, 1]) {
      list.push({ key: 'l2', t, pre: { tailStateIndex: t }, combos: [{ set: { localMotionIndex: 2, turnDir: 0.8 * f }, skip: 4, n: 24, ms: 33 }] });
      list.push({ key: 'l3', t, pre: { tailStateIndex: t, localMotionIndex: 3, turnDir: f }, combos: [{ set: {}, skip: 0, n: 20, ms: 50 }] });
      list.push({ key: 'l4', t, pre: { tailStateIndex: t, localMotionIndex: 3, turnDir: f }, combos: [{ set: { localMotionIndex: 4, turnDir: 0 }, skip: 0, n: 24, ms: 33 }] });
    }
    list.push({ key: 'l3', t, pre: { tailStateIndex: t, localMotionIndex: 3 }, combos: [{ set: {}, skip: 0, n: 20, ms: 50 }] });
    list.push({ key: 'l5', t, pre: { tailStateIndex: t, localMotionIndex: 5 }, combos: [{ set: {}, skip: 0, n: 40, ms: 70 }] });
    for (const [d, f] of [['R', 1], ['L', -1]]) {
      const side = (local, pre, combos) => list.push({ key: `l${local}${d}`, t, pre: { tailStateIndex: t, ...pre }, combos });
      side(6, {}, [{ set: { turnDir: f, localMotionIndex: 6 }, skip: 0, n: 70, ms: 16 }]);
      side(7, { turnDir: f, localMotionIndex: 6 }, [{ set: { localMotionIndex: 7 }, skip: 0, n: 40, ms: 33 }]);
      side(8, { turnDir: f, localMotionIndex: 8 }, [{ set: {}, skip: 0, n: 50, ms: 60 }]);
      side(9, { turnDir: f, localMotionIndex: 9 }, [{ set: {}, skip: 0, n: 60, ms: 33 }, { set: { sideWalkSpeed: 2 }, skip: 0, n: 30, ms: 33 }]);
      side(10, { turnDir: f, localMotionIndex: 8 }, [{ set: { localMotionIndex: 10 }, skip: 0, n: 70, ms: 16 }]);
    }
  }
  return list;
}

const PAGE = `<!doctype html><body><script>
let q=[],id=0,now=1000;window.requestAnimationFrame=f=>{q.push([++id,f]);return id};window.cancelAnimationFrame=i=>{q=q.filter(x=>x[0]!==i)};performance.now=()=>now;
const step=(ms=16)=>{now+=ms;const r=q;q=[];for(const[,f]of r)f(now)};
</script><script src="/rive.js"></script><script>
const R=window.rive,N=${CANVAS};R.RuntimeLoader.setWasmUrl('/rive.wasm');let S;
const get=async u=>{for(let i=0;;i++){try{const r=await fetch(u);if(r.ok)return await r.arrayBuffer();throw Error(r.status+' '+u)}catch(e){if(i>=5)throw e;await new Promise(r=>setTimeout(r,300))}}};
const set=o=>{const v=S.r.viewModelInstance;for(const n in o)typeof o[n]==='boolean'?v.boolean(n).value=o[n]:v.number(n).value=o[n]};
async function boot(shape){if(S){S.r.cleanup();S.cv.remove()}
 const cv=document.createElement('canvas');cv.width=cv.height=N;document.body.append(cv);cv.getContext('webgl2',{preserveDrawingBuffer:true,stencil:true,alpha:true,antialias:false});
 const buffer=await get('/riv'),wait=[];S={cv};
 await new Promise((ok,no)=>{S.r=new R.Rive({buffer,canvas:cv,artboard:'ShinuanCatRoot',stateMachine:'CatMainSM',autoplay:true,autoBind:true,onLoad:ok,onLoadError:e=>no(Error(JSON.stringify(e))),
  assetLoader:a=>{if(!a.isImage||!a.name.startsWith('slot_'))return false;wait.push(get('/slot/'+a.name.replace(/-\\d+$/,'')).then(b=>R.decodeImage(new Uint8Array(b))).then(i=>a.setRenderImage(i)));return true}})});
 await Promise.all(wait);set({bodyShapeIndex:shape});for(let i=0;i<120;i++){step();if(i%30===0)await new Promise(r=>setTimeout(r,5))}return wait.length}
const mask=d=>{const b=new Uint8Array(N*N/8);for(let i=0;i<N*N;i++)if(d[i*4+3]>=${ALPHA_MIN})b[i>>3]|=1<<(i&7);let s='';for(const v of b)s+=String.fromCharCode(v);return btoa(s)};
function measure(poses){const a=document.createElement('canvas');a.width=a.height=N;const x=a.getContext('2d',{willReadFrequently:true});
 const base={coreAnimIndex:0,localMotionIndex:0,turnDir:0,petTilt:0,lookX:0,lookY:0,tailStateIndex:0,isSleeping:false,isHealthCritical:false,eyelidExprIndex:0,mouthExprIndex:0,sideWalkSpeed:1};
 return poses.map(p=>{x.clearRect(0,0,N,N);set({...base,...p.pre});for(let i=0;i<10;i++)step(200);
  for(const c of p.combos){set(c.set);for(let i=0;i<c.skip;i++)step(c.ms);for(let i=0;i<c.n;i++){step(c.ms);x.drawImage(S.cv,0,0)}}
  const d=x.getImageData(0,0,N,N).data;let l=N,t=N,r=0,b=0;for(let j=0;j<N;j++)for(let i=0;i<N;i++)if(d[(j*N+i)*4+3]>=${ALPHA_MIN}){if(i<l)l=i;if(i>=r)r=i+1;if(j<t)t=j;if(j>=b)b=j+1}
  x.clearRect(0,0,N,N);x.drawImage(S.cv,0,0);const k=1024/N;
  return {key:p.key,t:p.t,box:r?[l*k,t*k,r*k,b*k]:null,last:mask(x.getImageData(0,0,N,N).data)}})}
</script>`;

/** 同一槽位多張圖疊成一張，每點取最不透明者。 */
function overlay(images) {
  const [first, ...rest] = images;
  const data = first.data.slice();
  for (const img of rest) for (let i = 3; i < data.length; i += 4) if (img.data[i] > data[i]) data.set(img.data.subarray(i - 3, i + 1), i - 3);
  return { ...first, data };
}

const slotDirOf = (part) => join(workDir, 'slots', part.name.replaceAll('/', '-'));
const targets = () => [...parts(), ...wholeCats()].filter((p) => new RegExp(only).test(p.name));

async function compose() {
  // 套件原始碼的匯入未寫副檔名，Node 需補上 .ts
  registerHooks({
    resolve(spec, ctx, next) {
      try {
        return next(spec, ctx);
      } catch (e) {
        if (!spec.startsWith('.')) throw e;
        return next(`${spec}.ts`, ctx);
      }
    },
  });
  const src = (f) => pathToFileURL(join(ROOT, 'packages/cat-compositor/src', f)).href;
  const node = await import(src('node.ts'));
  const { createCatCompositor } = await import(src('compositor.ts'));
  const assets = (d) => join(ROOT, 'assets/cats', d);
  const pool = node.loadCatAssetPoolFromDirectories(CAT_IMAGE_DIRS.map(assets), { resolution: 1024 });
  const compositor = createCatCompositor(pool, { cacheCapacity: 0, sidePool: node.loadCatSideAssetPoolFromDirectory(assets(CAT_SIDE_DIR), { resolution: 512 }), onWarning: (w) => console.warn(JSON.stringify(w)) });
  const slotsOf = ({ body, head = HEADS[0], ears = EARS[0], tail = TAILS[0], fur = 0, level = 0 }) =>
    compositor.composeCatParts(
      { head, ears, eyes: 'big_round', pupilColor: 'amber', coatPattern: 'solid', tail, body, colorParams: { primaryHex: '#E89246', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 } },
      { furLength: fur ? 'long' : 'short', includePoseSlots: true, includeSideSlots: true, bodyLevel: level },
    ).slots;

  for (const part of targets()) {
    const dir = slotDirOf(part);
    const cats = part.cats.map(slotsOf);
    mkdirSync(dir, { recursive: true });
    for (const slot of Object.keys(cats[0])) {
      const img = overlay(cats.map((c) => c[slot]));
      node.writePngFile(join(dir, `${slot}.png`), part.kind === 'cat' || kindOf(slot) === part.kind ? img : { ...img, data: new img.data.constructor(img.data.length) });
    }
    writeFileSync(join(dir, 'sha.txt'), sha);
    console.log('已合成', part.name);
  }
}

async function measure() {
  const { chromium } = createRequire(join(ROOT, 'apps/rive-web-spike/package.json'))('@playwright/test');
  const web = join(ROOT, 'apps/rive-web-spike/node_modules/@rive-app/webgl2');
  let slotDir = '';
  const server = http.createServer((req, res) => {
    const u = req.url;
    if (u === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    const file = u === '/riv' ? RIV : u === '/rive.js' || u === '/rive.wasm' ? join(web, u) : /^\/slot\/\w+$/.test(u) ? join(slotDir, `${u.slice(6)}.png`) : null;
    if (!file || !existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  try {
    for (const part of targets()) {
      const file = join(workDir, `${part.name.replaceAll('/', '-')}.json`);
      if (existsSync(file) && JSON.parse(readFileSync(file, 'utf8')).sha === sha) continue;
      const started = Date.now();
      slotDir = slotDirOf(part);
      if (!existsSync(join(slotDir, 'sha.txt')) || readFileSync(join(slotDir, 'sha.txt'), 'utf8') !== sha) throw new Error(`${part.name} 沒有現行素材的槽位圖，請先執行 compose`);
      const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); // 每項重開，避免記憶體累積
      try {
        const page = await browser.newPage();
        page.on('pageerror', (e) => console.error(String(e)));
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        const slots = await page.evaluate((s) => boot(s), part.shape);
        const rows = [];
        for (const t of part.kind === 'tail' || part.kind === 'cat' ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1]) rows.push(...(await page.evaluate((p) => measure(p), poses([t]))));
        writeFileSync(file, JSON.stringify({ sha, slots, rows }));
        console.log(part.name, `槽位 ${slots}`, `${((Date.now() - started) / 1000).toFixed(0)}s`);
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.close();
  }
}

const union = (a, b) => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
const load = (name) => {
  const r = JSON.parse(readFileSync(join(workDir, `${name.replaceAll('/', '-')}.json`), 'utf8'));
  if (r.sha !== sha) throw new Error(`${name} 不是現行 .riv、素材與合成器的量測結果，請重量`);
  return r.rows;
};
const DROOPED = 5; // 垂尾會伸到畫布底部，另存一組
/** 部位 → { 姿勢 → 範圍 }；尾巴的垂尾姿勢以 d 結尾。 */
function table() {
  const out = new Map();
  for (const { name } of parts()) {
    const boxes = {};
    for (const { key, t, box } of load(name)) {
      const k = t === DROOPED ? `${key}d` : key;
      boxes[k] = union(boxes[k], box);
    }
    out.set(name, boxes);
  }
  return out;
}

function generate() {
  const lines = [...table()].map(([name, boxes]) => `  "${name}" to\n    "${Object.entries(boxes).filter(([, b]) => b).map(([k, b]) => `${k} ${b.join(' ')}`).join(';')}",`);
  writeFileSync(OUT, `package com.shinuan.vslice.overlay

// 由 scripts/measure-cat-window.mjs 產生，請勿手改；更換 .riv 或貓圖素材後重跑。

/** 量測所用 \`shinuan_cat_core.riv\` 的 SHA-256；與現行檔案不符時 \`overlay-cat-window.test.ts\` 會失敗。 */
internal const val CAT_BOUNDS_RIV_SHA256 = "${riv}"

/** 量測所用 \`assets/cats\` 素材與合成器程式的合併雜湊（\`cat-window-sources.mjs\`）；不符時同一測試會失敗。 */
internal const val CAT_BOUNDS_SOURCES_SHA256 = "${sources}"

/**
 * 部位 → 各姿勢的「左 上 右 下」（1024 畫布單位，右、下不含在內）。部位為 \`body/<體型>/<骨架>\`、\`head/<頭型>/<骨架>\`、\`tail/<尾型>/<骨架>\`，骨架 0 一般、1 短腿；\`/fat\` 為體型等級 1、2 的身體。
 * 姿勢為 c＋coreAnimIndex 或 l＋localMotionIndex，側面動作加朝向 R／L；尾巴的垂尾（\`tailStateIndex\` 5）加 d。沒列出代表該部位在此姿勢看不見。
 */
internal val CAT_BOUNDS_DATA: Map<String, String> = mapOf(
${lines.join('\n')}
)
`);
  const cats = wholeCats().map(({ name }) => {
    const boxes = new Map();
    for (const { key, t, box } of load(name)) boxes.set(`${key} ${t}`, union(boxes.get(`${key} ${t}`), box));
    return `    ${JSON.stringify(name.slice(4))}: ${JSON.stringify([...boxes].map(([k, b]) => `${k} ${b.join(' ')}`).join(';'))}`;
  });
  mkdirSync(join(WHOLE_OUT, '..'), { recursive: true });
  writeFileSync(WHOLE_OUT, `{
  "說明": "整貓核對資料，由 scripts/measure-cat-window.mjs 產生，請勿手改。鍵為 體型/頭型/尾型/耳型/長毛；值為 姿勢 tailStateIndex 左 上 右 下（1024 畫布單位）。",
  "riv": "${riv}",
  "sources": "${sources}",
  "cats": {
${cats.join(',\n')}
  }
}
`);
  console.log('已寫入', OUT, WHOLE_OUT);
}

function report() {
  const t = table();
  const NAMES = { c0: '站立', c1: '走路', c2: '坐下', c3: '睡覺', c4: '吃飯', c5: '被摸', c6: '貓吐司', c7: '玩耍', c14: '側躺', l1: '追逐', l2: '起跳落地', l5: '翻肚', l6R: '側面朝右', l6L: '側面朝左' };
  const groups = { l2: ['l2', 'l3', 'l4'], l6R: [6, 7, 8, 9, 10].map((n) => `l${n}R`), l6L: [6, 7, 8, 9, 10].map((n) => `l${n}L`) };
  const probe = { l2: 'l3', l6R: 'l9R', l6L: 'l9L' }; // 透明比例取該段動作中的一格
  const masks = new Map(parts().map((p) => [p.name, load(p.name).filter((r) => r.t === 0)]));
  const margin = (8 / 136) * 1024;
  console.log('體型 | 尾型 | 姿勢 | 視窗 dp（四種頭型最小～最大） | 透明比例');
  const all = {};
  for (const body of BODIES) for (const tail of TAILS) for (const [pose, label] of Object.entries(NAMES)) {
    const sizes = [];
    const clear = [];
    for (const head of HEADS) {
      const names = [`body/${body}/${shapeOf(body)}`, `head/${head}/${shapeOf(body)}`, `tail/${tail}/${shapeOf(body)}`];
      let box = null;
      for (const n of names) for (const k of groups[pose] ?? [pose]) box = union(box, t.get(n)[k]);
      const [l, top, r, b] = [Math.max(0, box[0] - margin), Math.max(0, box[1] - margin), Math.min(1024, box[2] + margin), Math.min(1024, box[3] + margin)];
      const bits = names.map((n) => Buffer.from(masks.get(n)[pose === 'c0' ? 'find' : 'findLast']((m) => m.key === (probe[pose] ?? pose)).last, 'base64'));
      let solid = 0;
      for (let i = 0; i < bits[0].length; i++) for (let v = bits[0][i] | bits[1][i] | bits[2][i]; v; v &= v - 1) solid++;
      sizes.push([((r - l) * 136) / 1024, ((b - top) * 136) / 1024]);
      clear.push(1 - (solid * (1024 / CANVAS) ** 2) / ((r - l) * (b - top)));
    }
    const span = (v, f) => { const [a, z] = [f(Math.min(...v)), f(Math.max(...v))]; return a === z ? a : `${a}～${z}`; };
    const show = (s, c) => `${span(s.map((v) => v[0]), Math.round)}×${span(s.map((v) => v[1]), Math.round)} | ${span(c, (v) => `${Math.round(v * 100)}%`)}`;
    console.log(`${body} | ${tail} | ${label} | ${show(sizes, clear)}`);
    (all[label] ??= [[], []])[0].push(...sizes);
    all[label][1].push(...clear);
    all[label].show = show;
  }
  console.log('\n全部組合');
  for (const [label, v] of Object.entries(all)) console.log(`${label} | ${v.show(v[0], v[1])}`);
}

await { compose, measure, generate, report }[mode]();
