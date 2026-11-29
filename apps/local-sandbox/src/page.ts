/**
 * 本機可視化驗收看板 HTML（S1-03 設計 §4.6；Phase A Spec Map §三）。
 *
 * 純呈現：前端 JS 只負責發送請求與繪製後端回傳結果，不含任何品種權重、相容規則、色碼插值或性格計算。
 * 零外部框架、零 CDN 資源；動態資料一律以 textContent 寫入以防 XSS。
 */
import { escapeHtml } from './status';

export interface DashboardPageInfo {
  readonly configSource: string;
  readonly prdVersion: string;
  readonly versions: {
    readonly prngAlgorithmVersion: string;
    readonly geneticsVersion: string;
    readonly rulesVersion: string;
  };
  readonly breedCount: number;
}

const STYLE = `
:root { color-scheme: light; --bg:#faf7f2; --card:#fff; --ink:#2d2a26; --muted:#7a736a; --accent:#d9822b; --line:#e8e1d6; --rare:#c9a227; --fix:#3b82c4; }
* { box-sizing: border-box; }
body { margin:0; font-family: "Segoe UI","Microsoft JhengHei",sans-serif; background:var(--bg); color:var(--ink); }
header { padding:16px 24px; border-bottom:1px solid var(--line); background:var(--card); }
header h1 { margin:0; font-size:20px; }
header p { margin:4px 0 0; color:var(--muted); font-size:13px; }
nav { display:flex; gap:4px; padding:8px 24px 0; background:var(--card); border-bottom:1px solid var(--line); flex-wrap:wrap; }
nav button { border:1px solid var(--line); border-bottom:none; background:#f3eee6; padding:8px 14px; border-radius:6px 6px 0 0; cursor:pointer; font-size:14px; }
nav button.active { background:var(--bg); font-weight:600; }
nav button:disabled { color:#b5aea4; cursor:not-allowed; }
main { padding:20px 24px 48px; }
section.tab { display:none; }
section.tab.active { display:block; }
.card { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:16px; margin-bottom:16px; }
.card h2 { margin:0 0 12px; font-size:16px; }
.card h3 { margin:12px 0 6px; font-size:14px; }
.row { display:flex; gap:12px; flex-wrap:wrap; align-items:flex-end; }
label { display:flex; flex-direction:column; font-size:12px; color:var(--muted); gap:4px; }
select, input { font-size:14px; padding:6px 8px; border:1px solid var(--line); border-radius:6px; min-width:160px; }
button.action { background:var(--accent); color:#fff; border:none; border-radius:6px; padding:8px 14px; font-size:14px; cursor:pointer; }
button.ghost { background:#fff; color:var(--ink); border:1px solid var(--line); border-radius:6px; padding:6px 10px; font-size:13px; cursor:pointer; }
.quick { margin-top:10px; display:flex; gap:6px; flex-wrap:wrap; }
.grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:8px; }
.layer { border:1px solid var(--line); border-radius:8px; padding:8px; font-size:13px; }
.layer .name { color:var(--muted); font-size:12px; }
.layer .value { font-weight:600; margin:4px 0; word-break:break-all; }
.layer .src { font-size:11px; color:var(--muted); }
.badge { display:inline-block; font-size:11px; padding:1px 6px; border-radius:10px; margin:2px 2px 0 0; }
.badge.rare { background:var(--rare); color:#fff; }
.badge.fix { background:var(--fix); color:#fff; }
.badge.quirk { background:#efe6d8; color:var(--ink); font-size:13px; padding:3px 10px; }
.swatches { display:flex; gap:12px; flex-wrap:wrap; }
.swatch { width:150px; }
.swatch .block { height:90px; border-radius:8px; border:1px solid var(--line); }
.swatch .hex { font-family:Consolas,monospace; font-size:13px; margin-top:4px; }
.bar-row { display:grid; grid-template-columns:160px 1fr 110px; gap:8px; align-items:center; font-size:12px; margin:3px 0; }
.bar { background:#f1ece4; border-radius:4px; height:14px; overflow:hidden; }
.bar > span { display:block; height:100%; background:var(--accent); }
.bar.rare > span { background:var(--rare); }
.meta { font-size:12px; color:var(--muted); }
pre { background:#f6f2ec; padding:10px; border-radius:6px; overflow:auto; font-size:12px; }
.error { color:#b42318; font-size:13px; min-height:18px; }
.placeholder { color:#a39b90; }
.cols { display:grid; grid-template-columns:repeat(auto-fill,minmax(360px,1fr)); gap:12px; }
`;

/** 前端腳本：只發請求與繪製，零遊戲規則計算。 */
const SCRIPT = `
(function () {
  'use strict';
  var LAYER_LABELS = { head: '頭型 head', ears: '耳朵 ears', eyes: '眼型 eyes', pupilColor: '瞳色 pupilColor', coatPattern: '花色 coatPattern', tail: '尾巴 tail', body: '體型 body' };
  var LAYERS = ['head', 'ears', 'eyes', 'pupilColor', 'coatPattern', 'tail', 'body'];
  var PERSONALITY_LABELS = { affection: '親人 affection', laziness: '慵懶 laziness', tsundere: '傲嬌 tsundere', curiosity: '好奇 curiosity' };
  var HEX = /^#[0-9A-F]{6}$/;
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function showError(id, message) { $(id).textContent = message || ''; }

  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }

  function barRow(label, percent, countText, rare) {
    var row = el('div', 'bar-row');
    row.appendChild(el('div', null, label));
    var bar = el('div', rare ? 'bar rare' : 'bar');
    var fill = el('span');
    fill.style.width = Math.max(0, Math.min(100, Number(percent) || 0)) + '%';
    bar.appendChild(fill);
    row.appendChild(bar);
    row.appendChild(el('div', 'meta', countText));
    return row;
  }

  // ---------------- Tabs ----------------
  Array.prototype.forEach.call(document.querySelectorAll('nav button[data-tab]'), function (btn) {
    btn.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('nav button[data-tab]'), function (b) { b.classList.remove('active'); });
      Array.prototype.forEach.call(document.querySelectorAll('section.tab'), function (s) { s.classList.remove('active'); });
      btn.classList.add('active');
      $(btn.getAttribute('data-tab')).classList.add('active');
    });
  });

  // ---------------- Breeds ----------------
  function loadBreeds() {
    return fetch('/api/breeds').then(function (r) { return r.json(); }).then(function (data) {
      if (!data.ok) { showError('roll-error', data.message); return; }
      ['father', 'mother'].forEach(function (id) {
        var select = $(id);
        clear(select);
        data.breeds.forEach(function (b) {
          var opt = el('option', null, b.displayName + ' (' + b.id + ')');
          opt.value = b.id;
          select.appendChild(opt);
        });
      });
      $('mother').value = data.breeds.length > 1 ? data.breeds[1].id : data.breeds[0].id;
    });
  }

  function loadStatus() {
    return fetch('/api/status').then(function (r) { return r.json(); }).then(function (s) {
      $('status-json').textContent = JSON.stringify(s, null, 2);
    });
  }

  // ---------------- Roll ----------------
  function renderRoll(data) {
    var out = $('roll-result');
    clear(out);
    var g = data.genetics;
    var a = g.appearance;
    var cp = a.colorParams;
    var t = data.trace;

    out.appendChild(el('div', 'meta', 'seed: ' + g.seed + (data.seedGenerated ? '（後端產生）' : '') + '　seedUint32: ' + t.seedUint32 +
      '　' + g.prngAlgorithmVersion + ' / genetics ' + g.geneticsVersion + ' / rules ' + g.rulesVersion));

    out.appendChild(el('h3', null, '毛色 colorParams'));
    var sw = el('div', 'swatches');
    [['主色 primaryHex', cp.primaryHex], ['輔色 secondaryHex', cp.secondaryHex]].forEach(function (pair) {
      var box = el('div', 'swatch');
      var block = el('div', 'block');
      if (pair[1] && HEX.test(pair[1])) block.style.backgroundColor = pair[1];
      else block.classList.add('placeholder');
      box.appendChild(block);
      box.appendChild(el('div', 'hex', pair[0] + '：' + (pair[1] === null ? 'null' : pair[1])));
      sw.appendChild(box);
    });
    out.appendChild(sw);
    out.appendChild(el('div', 'meta', '色盤來源品種：' + t.colorPaletteBreed + '（色碼組 #' + t.colorSwatchIndex + '）　lightnessDelta: ' +
      cp.lightnessDelta + '　saturationDelta: ' + cp.saturationDelta));

    out.appendChild(el('h3', null, '七大外觀圖層'));
    var grid = el('div', 'grid');
    LAYERS.forEach(function (layer) {
      var card = el('div', 'layer');
      card.appendChild(el('div', 'name', LAYER_LABELS[layer]));
      card.appendChild(el('div', 'value', a[layer]));
      card.appendChild(el('div', 'src', '來源：' + t.layerSources[layer]));
      if (data.annotations.rareLayers.indexOf(layer) >= 0) card.appendChild(el('span', 'badge rare', '★ 稀有突變'));
      if (data.annotations.correctedLayers.indexOf(layer) >= 0) {
        card.appendChild(el('span', 'badge fix', '相容修正：' + t.rawLayers[layer] + ' → ' + a[layer]));
      }
      grid.appendChild(card);
    });
    out.appendChild(grid);
    out.appendChild(el('div', 'meta', '觸發相容規則：' + (t.appliedCompatibilityRuleIds.length ? t.appliedCompatibilityRuleIds.join(' → ') : '無') +
      '　規則 4 回退：' + (t.fallbackTriggered ? '是' : '否')));

    out.appendChild(el('h3', null, '初始基礎性格 breedBase'));
    Object.keys(PERSONALITY_LABELS).forEach(function (key) {
      var v = data.basePersonality[key];
      out.appendChild(barRow(PERSONALITY_LABELS[key], v, String(v)));
    });

    out.appendChild(el('h3', null, '小怪癖 quirks'));
    var q = el('div');
    if (data.quirks.length === 0) q.appendChild(el('span', 'meta', '（無）'));
    data.quirks.forEach(function (id) { q.appendChild(el('span', 'badge quirk', id)); });
    out.appendChild(q);

    var details = el('details');
    details.appendChild(el('summary', null, '鎖定 PetGenetics 原始 JSON'));
    details.appendChild(el('pre', null, JSON.stringify(g, null, 2)));
    out.appendChild(details);
  }

  function roll() {
    showError('roll-error', '');
    var body = { fatherBreed: $('father').value, motherBreed: $('mother').value, seed: $('seed').value };
    return post('/api/genetics/roll', body).then(function (data) {
      if (!data.ok) { showError('roll-error', data.code + '：' + data.message); return; }
      $('seed').value = data.genetics.seed;
      renderRoll(data);
    }).catch(function (e) { showError('roll-error', String(e)); });
  }

  // ---------------- Simulate ----------------
  function renderSimulation(s) {
    var out = $('sim-result');
    clear(out);
    out.appendChild(el('div', 'meta', s.fatherBreed + ' × ' + s.motherBreed + '　共 ' + s.count + ' 隻（' + s.firstSeed + ' ~ ' + s.lastSeed + '）'));
    if (s.basePersonality) {
      out.appendChild(el('div', 'meta', '初始基礎性格：' + JSON.stringify(s.basePersonality)));
    }
    var cols = el('div', 'cols');
    LAYERS.forEach(function (layer) {
      var card = el('div', 'card');
      card.appendChild(el('h2', null, LAYER_LABELS[layer]));
      s.layers[layer].forEach(function (e) {
        card.appendChild(barRow(e.trait + (e.isRare ? ' ★' : ''), e.percent, e.count + '（' + e.percent + '%）', e.isRare));
      });
      card.appendChild(el('h3', null, '來源路徑'));
      Object.keys(s.layerSources[layer]).forEach(function (src) {
        var e = s.layerSources[layer][src];
        if (e.count > 0) card.appendChild(barRow(src, e.percent, e.count + '（' + e.percent + '%）', src === 'mutation_rare'));
      });
      cols.appendChild(card);
    });

    var misc = el('div', 'card');
    misc.appendChild(el('h2', null, '稀有突變／相容規則／色盤／小怪癖'));
    misc.appendChild(barRow('最終外觀含 ≥1 稀有突變', s.rareSummary.percent, s.rareSummary.count + '（' + s.rareSummary.percent + '%）', true));
    misc.appendChild(el('h3', null, '相容規則觸發'));
    s.compatibilitySummary.rules.forEach(function (r) {
      misc.appendChild(barRow('規則 ' + r.order + ' ' + r.id, r.percent, r.count + '（' + r.percent + '%）'));
    });
    misc.appendChild(barRow('規則 4 回退', s.compatibilitySummary.fallbackPercent, String(s.compatibilitySummary.fallbackCount)));
    misc.appendChild(el('h3', null, '色盤來源品種'));
    s.paletteBreedCounts.forEach(function (p) { misc.appendChild(barRow(p.breed, p.percent, p.count + '（' + p.percent + '%）')); });
    misc.appendChild(el('h3', null, '小怪癖數量'));
    ['0', '1', '2'].forEach(function (k) {
      var e = s.quirkCountDistribution[k];
      misc.appendChild(barRow(k + ' 個', e.percent, e.count + '（' + e.percent + '%）'));
    });
    misc.appendChild(el('h3', null, '小怪癖出現次數'));
    s.quirkIdCounts.forEach(function (q) { misc.appendChild(barRow(q.quirkId, q.percent, q.count + '（' + q.percent + '%）')); });
    cols.appendChild(misc);
    out.appendChild(cols);
  }

  function simulate() {
    showError('sim-error', '');
    $('sim-result').textContent = '計算中…';
    var body = { fatherBreed: $('father').value, motherBreed: $('mother').value, count: 1000 };
    return post('/api/genetics/simulate', body).then(function (data) {
      if (!data.ok) { $('sim-result').textContent = ''; showError('sim-error', data.code + '：' + data.message); return; }
      renderSimulation(data);
    }).catch(function (e) { showError('sim-error', String(e)); });
  }

  $('roll-btn').addEventListener('click', roll);
  $('new-seed-btn').addEventListener('click', function () { $('seed').value = ''; roll(); });
  $('sim-btn').addEventListener('click', simulate);
  Array.prototype.forEach.call(document.querySelectorAll('button[data-father]'), function (btn) {
    btn.addEventListener('click', function () {
      $('father').value = btn.getAttribute('data-father');
      $('mother').value = btn.getAttribute('data-mother');
      simulate();
    });
  });

  loadBreeds().then(loadStatus);
})();
`;

/** TC-02 6 組必測配對快捷按鈕（僅預填父母品種，不含任何規則）。 */
const QUICK_PAIRS: readonly (readonly [string, string, string])[] = [
  ['munchkin', 'maine_coon', '曼赤肯 × 緬因'],
  ['munchkin', 'munchkin', '曼赤肯 × 曼赤肯'],
  ['exotic', 'domestic', '異國 × 米克斯'],
  ['exotic', 'exotic', '異國 × 異國'],
  ['domestic', 'ragdoll', '米克斯 × 布偶'],
  ['ragdoll', 'ragdoll', '布偶 × 布偶'],
];

export function renderDashboardPage(info: DashboardPageInfo): string {
  const quickButtons = QUICK_PAIRS.map(
    ([father, mother, label]) =>
      `<button class="ghost" data-father="${escapeHtml(father)}" data-mother="${escapeHtml(mother)}">TC-02：${escapeHtml(label)}</button>`,
  ).join('\n        ');
  const versionLine = `PRD ${info.prdVersion} ・ ${info.versions.prngAlgorithmVersion} ・ genetics ${info.versions.geneticsVersion} ・ rules ${info.versions.rulesVersion} ・ 設定來源 ${info.configSource}`;

  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>shinuan local-sandbox</title>
<style>${STYLE}</style>
</head>
<body>
<header>
  <h1>拾暖伴伴 本機可視化驗收看板</h1>
  <p id="version-line">${escapeHtml(versionLine)}</p>
</header>
<nav>
  <button class="active" data-tab="tab-genetics">Tab 1：領養盲盒與基因統計</button>
  <button disabled title="S2-01 / S2-02">Tab 2：即時照護與時間模擬器</button>
  <button disabled title="S3-01 / S3-02">Tab 3：原生廣告商店與存檔測試</button>
  <button disabled title="S4-01 / S4-03">Tab 4：行為互動與長時模擬曲線</button>
  <button data-tab="tab-status">系統狀態</button>
</nav>
<main>
  <section id="tab-genetics" class="tab active">
    <div class="card">
      <h2>領養盲盒</h2>
      <div class="row">
        <label>父親品種 fatherBreed<select id="father"></select></label>
        <label>母親品種 motherBreed<select id="mother"></select></label>
        <label>種子 seed（留空由後端產生）<input id="seed" type="text" maxlength="256" placeholder="例：test-seed-001"></label>
        <button class="ghost" id="new-seed-btn">隨機新種子</button>
        <button class="action" id="roll-btn">抽盲盒生貓</button>
        <button class="action" id="sim-btn">一鍵抽 1,000 隻（seed_0001 ~ seed_1000）</button>
      </div>
      <div class="quick">
        ${quickButtons}
      </div>
      <div class="error" id="roll-error"></div>
    </div>
    <div class="card">
      <h2>單貓盲盒結果</h2>
      <div id="roll-result" class="placeholder">選擇父母品種後按「抽盲盒生貓」。</div>
    </div>
    <div class="card">
      <h2>1,000 隻統計分布</h2>
      <div class="error" id="sim-error"></div>
      <div id="sim-result" class="placeholder">按「一鍵抽 1,000 隻」或 TC-02 快捷配對。</div>
    </div>
  </section>
  <section id="tab-status" class="tab">
    <div class="card">
      <h2>系統狀態</h2>
      <p id="health">Health check: OK</p>
      <p>品種數：${escapeHtml(String(info.breedCount))}　設定來源：${escapeHtml(info.configSource)}</p>
      <pre id="status-json">載入中…</pre>
    </div>
  </section>
</main>
<script>${SCRIPT}</script>
</body>
</html>`;
}
