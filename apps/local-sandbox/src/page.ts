/**
 * 本機可視化驗收看板 HTML（S1-03 設計 §4.6；S1-04 設計 §5；Phase A Spec Map §三）。
 *
 * 純呈現：前端 JS 只負責發送請求與繪製後端回傳結果，不含任何品種權重、相容規則、色碼插值、性格計算、
 * 孟德爾遺傳、配對機率、每日胎數或帳號名額判定（S1-04 7 圖層 SVG 僅依後端回傳之圖層 ID 與 HEX 繪圖）。
 * S2-01 Tab 2 照護模擬器：需求衰退、日夜係數、跨日與時鐘回撥全部由後端 game-core 計算，前端只顯示後端回傳數值與日夜旗標。
 * S2-02 Tab 2 完整版：RecoveryState 燈號、Boost 進度、低心情計時、CarePause 開關與一鍵演練結果全部由後端 game-core 產生，
 * 前端只依回傳之狀態字串套 CSS 類別並以 textContent 顯示數值。
 * S3-01 Tab 3 原生廣告商店與背包：積分、上限、防重、跨日重置、購買與背包消耗全部由後端 game-core EconomyEngine 計算，
 * 商品詳情倒數僅為前端 UI 計時（秒數取自後端回傳值），前端只繪製後端回傳結果。
 * S3-02 Tab 3 存檔驗證區塊：防損寫檔、讀檔驗證、遷移與 save.bak 回退全部由後端 @shinuan/storage-json 執行，前端只顯示回傳診斷。
 * S4-01 Tab 4 行為互動與冷卻驗證：6 級仲裁、10 秒 Poke 滑窗、15 秒冷卻、60 秒提醒冷卻、30 日四維度人格與 PetViewModel
 * 全部由後端 game-core 計算；冷卻倒數條長度只依後端回傳之剩餘／總毫秒繪製，前端零規則計算。
 * S4-03 Tab 4 長時模擬趨勢曲線：60 天／365 天模擬全部由後端 GameEngine 執行，前端只把後端回傳之取樣序列
 * 依座標縮放繪成純原生 SVG 折線（零外部圖表套件、零規則計算）。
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
.subnav { display:flex; gap:6px; margin-bottom:12px; flex-wrap:wrap; }
.subnav button { border:1px solid var(--line); background:#f3eee6; padding:6px 12px; border-radius:16px; cursor:pointer; font-size:13px; }
.subnav button.active { background:var(--accent); color:#fff; border-color:var(--accent); }
div.subtab { display:none; }
div.subtab.active { display:block; }
.parents { display:grid; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); gap:12px; }
.parent-card { text-align:center; }
.parent-name { font-weight:600; margin-top:4px; }
.balls { display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin:8px 0; }
.ball { width:54px; height:54px; border-radius:50%; border:2px solid var(--line); cursor:pointer; position:relative; padding:0; }
.ball.active { border-color:var(--accent); box-shadow:0 0 0 3px #f6d6b4; }
.ball-name { position:absolute; bottom:-18px; left:50%; transform:translateX(-50%); font-size:11px; white-space:nowrap; color:var(--ink); }
.pairing { font-size:16px; font-weight:600; text-align:center; margin:10px 0; min-height:22px; }
.kittens { display:grid; grid-template-columns:repeat(auto-fill,minmax(200px,1fr)); gap:10px; }
.kitten { border:1px solid var(--line); border-radius:10px; padding:8px; display:block; text-align:center; font-size:12px; background:#fffdf9; }
.kitten-head { display:flex; gap:6px; align-items:center; justify-content:center; margin:4px 0; font-size:13px; }
.egg { background:var(--rare); color:#fff; border-radius:6px; padding:4px; font-weight:600; margin-bottom:4px; }
.quirk-hint { color:#8a5a00; margin-top:4px; }
.tags { margin-top:4px; }
.badge.gene { background:#e9f1e4; color:#2d4a22; }
.dot-row { display:inline-flex; gap:4px; align-items:center; margin:2px 6px; }
.dot { display:inline-block; width:12px; height:12px; border-radius:50%; border:1px solid var(--line); }
#tab-care .care-sky { border-radius:10px; padding:16px; margin-bottom:16px; border:1px solid var(--line); background:#fff4d6; color:var(--ink); }
#tab-care .care-sky.night { background:#1f2a44; color:#e8ecf7; }
#tab-care .care-clock { font-size:28px; font-weight:600; font-family:Consolas,monospace; }
#tab-care .care-bars .bar-row { grid-template-columns:120px 1fr 90px; }
#tab-care .care-bars .bar { height:18px; }
#tab-care .care-log { font-family:Consolas,monospace; font-size:12px; }
#tab-care .lamp { display:inline-block; padding:4px 12px; border-radius:999px; font-weight:600; color:#fff; background:#888; }
#tab-care .lamp.state-NORMAL { background:#2f9e44; }
#tab-care .lamp.state-CRITICAL { background:#c92a2a; }
#tab-care .lamp.state-RECOVERY_BOOST { background:#e67700; }
#tab-care .lamp.state-NATURAL_RECOVERY { background:#1971c2; }
#tab-care .lamp.paused { outline:3px dashed #7a736a; }
#tab-care table.drill { border-collapse:collapse; width:100%; font-size:12px; }
#tab-care table.drill th, #tab-care table.drill td { border:1px solid var(--line); padding:4px 6px; text-align:left; }
#tab-shop .shop-clock { font-size:22px; font-weight:600; font-family:Consolas,monospace; }
#tab-shop .shop-coins { font-size:18px; font-weight:600; margin:6px 0; color:var(--accent); }
#tab-shop .care-bars .bar-row { grid-template-columns:120px 1fr 90px; }
#tab-shop .care-log { font-family:Consolas,monospace; font-size:12px; }
#tab-shop .shop-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(230px,1fr)); gap:10px; }
#tab-shop .shop-item { border:1px solid var(--line); border-radius:10px; padding:10px; background:#fffdf9; font-size:13px; }
#tab-shop .shop-item .title { font-weight:600; margin-bottom:4px; }
#tab-shop .badge.sponsored { background:#7048e8; color:#fff; }
#tab-shop .badge.mock { background:#868e96; color:#fff; }
#tab-shop .badge.free { background:#2f9e44; color:#fff; }
#tab-shop .badge.explored { background:#e9f1e4; color:#2d4a22; }
#tab-shop .badge.discontinued { background:#c92a2a; color:#fff; }
#tab-shop .outcome-rejected { color:#b42318; }
#tab-behavior .bh-clock { font-size:22px; font-weight:600; font-family:Consolas,monospace; }
#tab-behavior .bh-anim { font-size:26px; font-weight:700; color:var(--accent); margin:6px 0; }
#tab-behavior .bh-prio { display:inline-block; padding:3px 10px; border-radius:999px; background:#888; color:#fff; font-weight:600; font-size:13px; }
#tab-behavior .bh-prio.p100 { background:#c92a2a; }
#tab-behavior .bh-prio.p90 { background:#e8590c; }
#tab-behavior .bh-prio.p80 { background:#364fc7; }
#tab-behavior .bh-prio.p60 { background:#e67700; }
#tab-behavior .bh-prio.p40 { background:#2f9e44; }
#tab-behavior .bh-prio.p10 { background:#868e96; }
#tab-behavior .care-bars .bar-row { grid-template-columns:150px 1fr 110px; }
#tab-behavior .bh-cooldown .bar { height:20px; }
#tab-behavior .bh-cooldown .bar > span { background:#e8590c; }
#tab-behavior .care-log { font-family:Consolas,monospace; font-size:12px; }
#tab-behavior table.bh-window { border-collapse:collapse; width:100%; font-size:12px; margin-top:8px; }
#tab-behavior table.bh-window th, #tab-behavior table.bh-window td { border:1px solid var(--line); padding:4px 6px; text-align:right; }
#tab-behavior table.bh-window th:first-child, #tab-behavior table.bh-window td:first-child { text-align:left; }
#tab-behavior .outcome-rejected { color:#b42318; }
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

/** S1-04 皮克敏式選爸媽 → 一胎 3～5 隻領養子分頁腳本：只發請求與繪製，零遊戲規則計算。 */
const LITTER_SCRIPT = `
(function () {
  'use strict';
  var HEX = /^#[0-9A-Fa-f]{6}$/;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var $ = function (id) { return document.getElementById(id); };
  var GENDER_LABEL = { male: '♂ 公', female: '♀ 母' };
  var PUPIL_HEX = { amber: '#D9A030', emerald: '#3FA672', sapphire: '#3D7CC9', copper: '#B8682E' };
  var FAMILY_LABEL = {
    white: '純白', colorpoint_seal: '海豹重點', colorpoint_blue: '藍重點', colorpoint_chocolate: '巧克力重點',
    colorpoint_lilac: '丁香重點', colorpoint_flame: '火焰重點', colorpoint_cream: '奶油重點', colorpoint_tortie: '玳瑁重點',
    calico: '三花', tortoiseshell: '玳瑁', ginger: '橘貓', cream: '奶油', silver_tabby: '銀漸層', smoke: '煙燻',
    black: '黑色系', blue: '藍灰', chocolate: '巧克力', lilac: '丁香'
  };
  var TAG_LABEL = {
    dominant_white_expression: '顯性純白基因', inherited_colorpoint: '重點色表現（cs/cs）', colorpoint_carrier: '隱性重點色基因',
    calico_tricolor_expression: '三花（O/o + 白斑）', tortoiseshell_expression: '玳瑁（O/o）',
    dilute_cream_expression: '稀釋奶油色', dilute_blue_expression: '稀釋藍灰色', dilute_carrier: '隱性稀釋基因',
    chocolate_expression: '巧克力色表現', chocolate_carrier: '隱性巧克力基因', silver_inhibitor_expression: '銀色抑制（漸層／煙燻）',
    golden_shaded_expression: '暖金漸層', white_spotting_expression: '白斑基因', long_coat_expression: '長毛（l/l）',
    long_coat_carrier: '隱性長毛基因', rare_male_calico_easter_egg: '罕見公三花彩蛋', rare_male_tortoiseshell_easter_egg: '罕見公玳瑁彩蛋'
  };
  var state = { parents: [], father: null, mother: null, pending: null, selected: {} };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function safeHex(hex, fallback) { return typeof hex === 'string' && HEX.test(hex) ? hex : fallback; }
  function showError(message) { $('litter-error').textContent = message || ''; }
  function request(method, url, body) {
    var init = { method: method };
    if (body !== undefined) { init.headers = { 'content-type': 'application/json' }; init.body = JSON.stringify(body); }
    return fetch(url, init).then(function (r) { return r.json(); });
  }

  // ---------------- 7 圖層 SVG 向量貓咪（純呈現） ----------------
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, String(attrs[k])); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function renderCat(look, size) {
    var L = look.layers;
    var primary = safeHex(look.primaryHex, '#CCCCCC');
    var secondary = look.secondaryHex ? safeHex(look.secondaryHex, null) : null;
    var root = svg('svg', { viewBox: '0 0 200 200', width: size, height: size, role: 'img' });
    var bodyR = { normal: [48, 36], chubby: [58, 42], short_legs: [50, 34], large_fluffy: [56, 42], giant_fluffy: [64, 46] }[L.body] || [48, 36];
    var legH = L.body === 'short_legs' ? 8 : 20;
    var bodyY = 132;
    var pointColor = (L.coatPattern === 'colorpoint' || L.coatPattern === 'bicolor_tuxedo') && secondary ? secondary : null;
    var patchColor = (L.coatPattern === 'calico' || L.coatPattern === 'tortoiseshell') && secondary ? secondary : null;
    var base = L.coatPattern === 'calico' ? '#FAFAF7' : primary;
    // 尾巴
    var tailColor = pointColor || primary;
    if (L.tail === 'short_bobtail') svg('circle', { cx: 100 + bodyR[0], cy: bodyY - 8, r: 9, fill: tailColor }, root);
    else if (L.tail === 'kinked_kirin') svg('path', { d: 'M' + (96 + bodyR[0]) + ' ' + bodyY + ' l18 -14 l-8 -12 l16 -10', stroke: tailColor, 'stroke-width': 9, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, root);
    else svg('path', { d: 'M' + (96 + bodyR[0]) + ' ' + bodyY + ' q34 -10 26 -58', stroke: tailColor, 'stroke-width': L.tail === 'fluffy_plume' ? 18 : 9, fill: 'none', 'stroke-linecap': 'round' }, root);
    // 腳與肉球
    [-30, -12, 12, 30].forEach(function (dx) {
      var legColor = pointColor && L.coatPattern === 'colorpoint' ? pointColor : base;
      svg('rect', { x: 100 + dx - 6, y: bodyY + bodyR[1] - 10, width: 12, height: legH + 10, rx: 5, fill: legColor }, root);
      svg('ellipse', { cx: 100 + dx, cy: bodyY + bodyR[1] + legH, rx: 5, ry: 2.5, fill: safeHex(look.pawHex, '#F2A7B5') }, root);
      if (look.pawSecondaryHex && HEX.test(look.pawSecondaryHex)) svg('circle', { cx: 100 + dx + 3, cy: bodyY + bodyR[1] + legH, r: 1.6, fill: look.pawSecondaryHex }, root);
    });
    // 身體
    svg('ellipse', { cx: 100, cy: bodyY, rx: bodyR[0], ry: bodyR[1], fill: base }, root);
    if (patchColor) {
      if (L.coatPattern === 'calico') svg('ellipse', { cx: 82, cy: bodyY - 10, rx: 20, ry: 14, fill: primary }, root);
      svg('ellipse', { cx: 116, cy: bodyY + 4, rx: 18, ry: 12, fill: patchColor }, root);
      if (L.coatPattern === 'tortoiseshell') svg('ellipse', { cx: 84, cy: bodyY + 10, rx: 12, ry: 9, fill: patchColor }, root);
    }
    if (L.coatPattern === 'tabby_mackerel') {
      [-24, -8, 8, 24].forEach(function (dx) { svg('path', { d: 'M' + (100 + dx) + ' ' + (bodyY - bodyR[1] + 4) + ' q4 14 0 26', stroke: '#000', 'stroke-opacity': 0.22, 'stroke-width': 4, fill: 'none' }, root); });
    }
    if (L.coatPattern === 'bicolor_tuxedo') svg('ellipse', { cx: 100, cy: bodyY + 8, rx: bodyR[0] * 0.55, ry: bodyR[1] * 0.7, fill: '#FFFFFF' }, root);
    if (L.coatPattern === 'starry_rare') {
      [[80, 124], [112, 118], [96, 142], [124, 136], [70, 140]].forEach(function (p) { svg('circle', { cx: p[0], cy: p[1], r: 2.4, fill: '#FFF8C8' }, root); });
    }
    // 耳朵
    var earColor = pointColor || (patchColor || primary);
    var ears = {
      pointed_medium: ['M64 62 L72 26 L90 50 Z', 'M136 62 L128 26 L110 50 Z'],
      small_round: ['M68 58 Q72 36 88 48 Z', 'M132 58 Q128 36 112 48 Z'],
      tufted_large: ['M60 64 L68 14 L92 48 Z', 'M140 64 L132 14 L108 48 Z'],
      folded_tip: ['M66 52 Q74 40 90 46 Q80 52 70 56 Z', 'M134 52 Q126 40 110 46 Q120 52 130 56 Z']
    }[L.ears] || [];
    ears.forEach(function (d) { svg('path', { d: d, fill: earColor }, root); });
    if (L.ears === 'tufted_large') { svg('line', { x1: 68, y1: 14, x2: 66, y2: 6, stroke: earColor, 'stroke-width': 2 }, root); svg('line', { x1: 132, y1: 14, x2: 134, y2: 6, stroke: earColor, 'stroke-width': 2 }, root); }
    // 頭
    var head = { standard_round: [38, 34], chubby_round: [44, 36], flat_face: [42, 32], square_muzzle: [40, 36] }[L.head] || [38, 34];
    var headColor = L.coatPattern === 'calico' ? '#FAFAF7' : primary;
    if (L.head === 'square_muzzle') svg('rect', { x: 100 - head[0], y: 78 - head[1], width: head[0] * 2, height: head[1] * 2, rx: 22, fill: headColor }, root);
    else svg('ellipse', { cx: 100, cy: 78, rx: head[0], ry: head[1], fill: headColor }, root);
    if (patchColor) svg('ellipse', { cx: 84, cy: 66, rx: 14, ry: 10, fill: L.coatPattern === 'calico' ? primary : patchColor }, root);
    if (pointColor) svg('ellipse', { cx: 100, cy: 88, rx: head[0] * 0.55, ry: head[1] * 0.5, fill: pointColor, 'fill-opacity': L.coatPattern === 'colorpoint' ? 0.9 : 0.55 }, root);
    if (L.coatPattern === 'bicolor_tuxedo') svg('ellipse', { cx: 100, cy: 96, rx: 14, ry: 10, fill: '#FFFFFF' }, root);
    if (L.coatPattern === 'tabby_mackerel') [-10, 0, 10].forEach(function (dx) { svg('line', { x1: 100 + dx, y1: 48, x2: 100 + dx, y2: 60, stroke: '#000', 'stroke-opacity': 0.22, 'stroke-width': 3 }, root); });
    // 眼睛
    var eyeShape = { almond: [8, 5], big_round: [9, 9], droopy_cute: [8, 7] }[L.eyes] || [8, 5];
    [[84, 'left'], [116, 'right']].forEach(function (p) {
      var color = L.pupilColor === 'heterochromia_blue_gold' ? (p[1] === 'left' ? PUPIL_HEX.sapphire : PUPIL_HEX.amber) : (PUPIL_HEX[L.pupilColor] || '#888888');
      var eye = svg('ellipse', { cx: p[0], cy: L.eyes === 'droopy_cute' ? 80 : 76, rx: eyeShape[0], ry: eyeShape[1], fill: color, stroke: '#2B2B2B', 'stroke-width': 1.2 }, root);
      if (L.eyes === 'droopy_cute') eye.setAttribute('transform', 'rotate(' + (p[1] === 'left' ? 12 : -12) + ' ' + p[0] + ' 80)');
      svg('ellipse', { cx: p[0], cy: L.eyes === 'droopy_cute' ? 80 : 76, rx: 2, ry: eyeShape[1] * 0.8, fill: '#1A1A1A' }, root);
    });
    // 鼻頭
    svg('path', { d: 'M94 90 L106 90 L100 97 Z', fill: safeHex(look.noseHex, '#E89993') }, root);
    return root;
  }

  function lookOfParent(p) {
    var layers = {}; Object.keys(p.appearanceLayers).forEach(function (k) { layers[k] = p.appearanceLayers[k]; });
    layers.coatPattern = p.phenotypeCoatPattern;
    return { layers: layers, primaryHex: p.colors.primaryHex, secondaryHex: p.colors.secondaryHex, noseHex: p.noseColor.hex, pawHex: p.pawPadColor.hex, pawSecondaryHex: p.pawPadColor.secondaryHex };
  }
  function lookOfKitten(k) {
    var a = k.genetics.appearance;
    return { layers: a, primaryHex: a.colorParams.primaryHex, secondaryHex: a.colorParams.secondaryHex, noseHex: k.genetics.noseColor.hex, pawHex: k.genetics.pawPadColor.hex, pawSecondaryHex: k.genetics.pawPadColor.secondaryHex };
  }
  function tagList(tags) {
    var wrap = el('div', 'tags');
    tags.forEach(function (t) { wrap.appendChild(el('span', 'badge gene', TAG_LABEL[t] || t)); });
    return wrap;
  }
  function featureDot(label, color) {
    var row = el('span', 'dot-row');
    var dot = el('span', 'dot');
    dot.style.backgroundColor = safeHex(color.hex, '#CCCCCC');
    row.appendChild(dot);
    if (color.secondaryHex && HEX.test(color.secondaryHex)) { var d2 = el('span', 'dot'); d2.style.backgroundColor = color.secondaryHex; row.appendChild(d2); }
    row.appendChild(el('span', 'meta', label + ' ' + color.id));
    return row;
  }

  // ---------------- 父母選擇（皮克敏式換色） ----------------
  function renderPicker(role) {
    var gender = role === 'father' ? 'male' : 'female';
    var breedSelect = $(role + '-breed');
    var balls = $(role + '-balls');
    clear(balls);
    state.parents.filter(function (p) { return p.gender === gender && p.breedId === breedSelect.value; }).forEach(function (p) {
      var b = el('button', 'ball' + (state[role] && state[role].parentId === p.parentId ? ' active' : ''));
      b.title = p.name;
      b.style.background = 'linear-gradient(135deg,' + safeHex(p.colors.primaryHex, '#CCCCCC') + ' 55%,' + safeHex(p.colors.secondaryHex || p.colors.primaryHex, '#CCCCCC') + ' 55%)';
      b.appendChild(el('span', 'ball-name', p.name));
      b.addEventListener('click', function () { state[role] = p; renderPicker(role); renderParent(role); updatePreview(); });
      balls.appendChild(b);
    });
  }
  function renderParent(role) {
    var out = $(role + '-preview');
    clear(out);
    var p = state[role];
    if (!p) { out.appendChild(el('div', 'placeholder', '請點選毛色球')); return; }
    out.appendChild(renderCat(lookOfParent(p), 170));
    out.appendChild(el('div', 'parent-name', (role === 'father' ? '爸爸 ♂ ' : '媽媽 ♀ ') + p.name + '（' + p.breedDisplayName + '）'));
    out.appendChild(el('div', 'meta', (FAMILY_LABEL[p.coatColorFamily] || p.coatColorFamily) + '・' + (p.coatLength === 'long' ? '長毛' : '短毛')));
    out.appendChild(el('div', 'meta', '🧬 隱性基因線索：'));
    out.appendChild(tagList(p.geneticsSummaryTags));
  }
  function setupBreedSelect(role) {
    var gender = role === 'father' ? 'male' : 'female';
    var select = $(role + '-breed');
    clear(select);
    var seen = {};
    state.parents.forEach(function (p) {
      if (p.gender !== gender || seen[p.breedId]) return;
      seen[p.breedId] = true;
      var opt = el('option', null, p.breedDisplayName);
      opt.value = p.breedId;
      select.appendChild(opt);
    });
    select.addEventListener('change', function () { renderPicker(role); });
    var first = state.parents.filter(function (p) { return p.gender === gender && p.breedId === select.value; })[0];
    state[role] = first || null;
    renderPicker(role);
    renderParent(role);
  }

  function updatePreview() {
    var out = $('pairing-preview');
    if (!state.father || !state.mother) { out.textContent = ''; return; }
    request('POST', '/api/pairing/preview', { fatherParentId: state.father.parentId, motherParentId: state.mother.parentId }).then(function (d) {
      if (!d.ok) { out.textContent = d.code + '：' + d.message; return; }
      var p = d.probability;
      out.textContent = p.sameFamily
        ? '延續爸媽毛色：' + p.likeBothPct + '% ｜ 驚喜新色：' + p.surprisePct + '%'
        : '像爸爸色：' + p.likeFatherPct + '% ｜ 像媽媽色：' + p.likeMotherPct + '% ｜ 驚喜新色：' + p.surprisePct + '%';
    }).catch(function (e) { out.textContent = String(e); });
  }

  // ---------------- 一胎 3～5 隻 ----------------
  function renderSession(d) {
    var s = d.dailyLitter;
    $('litter-quota').textContent = '今日免費繁育：' + s.littersGeneratedToday + ' / ' + s.limit + ' 胎（剩餘 ' + s.remainingLitters + ' 胎）' +
      (s.rollbackDetected ? '　⚠ 偵測到時鐘回撥' : '') + '　｜　帳號名額：已擁有 ' + d.slotPolicy.ownedPetCount + ' / ' + d.slotPolicy.totalAllowedPets;
    state.pending = d.activePendingLitter;
    renderLitter();
  }
  function renderLitter() {
    var out = $('litter-result');
    clear(out);
    state.selected = {};
    var litter = state.pending;
    if (!litter) { out.appendChild(el('div', 'placeholder', '選好爸媽後按「生一胎（3～5 隻）」。')); return; }
    out.appendChild(el('div', 'meta', '本胎種子：' + litter.litterSeed + '　共 ' + litter.litterSize + ' 隻'));
    var grid = el('div', 'kittens');
    litter.kittens.forEach(function (k) {
      var g = k.genetics;
      var card = el('label', 'kitten');
      if (g.easterEggs && g.easterEggs.length > 0) {
        card.appendChild(el('div', 'egg', g.easterEggs.indexOf('rare_male_calico') >= 0 ? '🎉 恭喜！罕見招財公三花（XXY）誕生！' : '🎉 恭喜！罕見公玳瑁（XXY）誕生！'));
      }
      card.appendChild(renderCat(lookOfKitten(k), 140));
      var check = el('input');
      check.type = 'checkbox';
      check.addEventListener('change', function () { state.selected[k.kittenId] = check.checked; });
      var head = el('div', 'kitten-head');
      head.appendChild(check);
      head.appendChild(el('span', null, '#' + (k.kittenIndex + 1) + ' ' + (GENDER_LABEL[g.gender] || g.gender) + '・' + (g.coatLength === 'long' ? '長毛' : '短毛') + '・瞳色 ' + g.appearance.pupilColor));
      card.appendChild(head);
      card.appendChild(featureDot('鼻頭', g.noseColor));
      card.appendChild(featureDot('肉球', g.pawPadColor));
      card.appendChild(tagList(k.geneticsSummaryTags));
      if (k.hasHiddenQuirks) card.appendChild(el('div', 'quirk-hint', '✨ 似乎藏著隱藏小怪癖'));
      grid.appendChild(card);
    });
    out.appendChild(grid);
  }
  function loadSession() {
    return request('GET', '/api/litter/state').then(function (d) { if (d.ok) renderSession(d); else showError(d.code + '：' + d.message); });
  }
  function generate(abandon) {
    showError('');
    if (!state.father || !state.mother) { showError('請先選擇爸爸與媽媽。'); return; }
    var body = { fatherParentId: state.father.parentId, motherParentId: state.mother.parentId, unlimited: $('litter-unlimited').checked };
    if (abandon) body.abandonCurrentLitter = true;
    request('POST', '/api/litter/generate', body).then(function (d) {
      if (d.ok) { renderSession(d); return; }
      if (d.dailyLitter) renderSession(d);
      if (d.code === 'PENDING_LITTER_EXISTS') {
        if (window.confirm('此胎貓咪將由其他玩家領養，確定要尋找下一段緣份嗎？')) generate(true);
        return;
      }
      if (d.code === 'DAILY_LITTER_LIMIT_REACHED') { showError('今日 3 胎免費繁育已用完，第 3 胎小貓仍可直接領養。'); return; }
      showError(d.code + '：' + d.message);
    }).catch(function (e) { showError(String(e)); });
  }
  function adopt() {
    showError('');
    if (!state.pending) { showError('目前沒有可領養的一胎。'); return; }
    var ids = state.pending.kittens.filter(function (k) { return state.selected[k.kittenId]; }).map(function (k) { return k.kittenId; });
    if (ids.length === 0) { showError('請勾選要領養的小貓。'); return; }
    if (ids.length < state.pending.kittens.length && !window.confirm('若此次放棄多領養，其餘兄弟姊妹將被其他玩家領養')) return;
    request('POST', '/api/litter/adopt', { kittenIds: ids }).then(function (d) {
      if (d.dailyLitter) renderSession(d);
      if (!d.ok) { showError(d.code === 'ADOPTION_SLOT_LIMIT_REACHED' ? '帳號免費領養名額已滿。' : d.code + '：' + d.message); return; }
      var out = $('adopt-result');
      clear(out);
      d.adoptedKittens.forEach(function (k) {
        out.appendChild(el('div', 'meta', '已領養：' + k.genetics.seed + '（領養後揭露小怪癖：' + (k.quirks.length ? k.quirks.join('、') : '無') + '）'));
      });
    }).catch(function (e) { showError(String(e)); });
  }

  $('litter-generate-btn').addEventListener('click', function () { generate(false); });
  $('litter-adopt-btn').addEventListener('click', adopt);
  $('litter-reset-btn').addEventListener('click', function () {
    request('POST', '/api/litter/reset', {}).then(function (d) { if (d.ok) { clear($('adopt-result')); renderSession(d); } });
  });
  Array.prototype.forEach.call(document.querySelectorAll('button[data-subtab]'), function (btn) {
    btn.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('button[data-subtab]'), function (b) { b.classList.remove('active'); });
      Array.prototype.forEach.call(document.querySelectorAll('div.subtab'), function (s) { s.classList.remove('active'); });
      btn.classList.add('active');
      $(btn.getAttribute('data-subtab')).classList.add('active');
    });
  });

  request('GET', '/api/preset-parents').then(function (d) {
    if (!d.ok) { showError(d.code + '：' + d.message); return; }
    state.parents = d.parents;
    setupBreedSelect('father');
    setupBreedSelect('mother');
    updatePreview();
    return loadSession();
  }).catch(function (e) { showError(String(e)); });
})();
`;

/** Tab 2 照護模擬器腳本：只發請求與繪製後端回傳結果，零遊戲規則計算。 */
const CARE_SCRIPT = `
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var NEEDS = [['hunger', '飢餓 Hunger'], ['hydration', '水分 Hydration'], ['mood', '心情 Mood']];
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function showError(message) { $('care-error').textContent = message || ''; }
  function request(method, url, body) {
    var init = { method: method };
    if (body !== undefined) { init.headers = { 'content-type': 'application/json' }; init.body = JSON.stringify(body); }
    return fetch(url, init).then(function (r) { return r.json(); });
  }
  function bar(label, value) {
    var row = el('div', 'bar-row');
    row.appendChild(el('span', '', label));
    var track = el('div', 'bar');
    var fill = el('span');
    var width = Math.max(0, Math.min(100, Number(value) || 0));
    fill.style.width = width + '%';
    track.appendChild(fill);
    row.appendChild(track);
    row.appendChild(el('span', '', Number(value).toFixed(4)));
    return row;
  }
  function render(d) {
    if (!d || !d.ok) { showError(d ? d.code + '：' + d.message : '回應錯誤'); return; }
    showError('');
    $('care-sky').className = 'care-sky' + (d.clock.isNight ? ' night' : '');
    $('care-clock').textContent = d.clock.date + ' ' + d.clock.time;
    $('care-period').textContent = (d.clock.isNight ? '夜間' : '日間') + '（periodFactor ' + d.clock.periodFactor + '）・時區偏移 ' + d.timezoneOffsetMinutes + ' 分鐘';
    $('care-last-sim').textContent = '最後結算 lastSimulatedAt：' + d.pet.lastSimulatedLocal.date + ' ' + d.pet.lastSimulatedLocal.time +
      (d.clockBehindLastSimulated ? '（虛擬時鐘落後於最後結算時間：時鐘回撥保護中）' : '');
    var bars = $('care-bars');
    clear(bars);
    NEEDS.forEach(function (n) { bars.appendChild(bar(n[1], d.pet.needs[n[0]])); });
    bars.appendChild(bar('健康 Health', d.pet.health));
    $('care-meta').textContent = d.pet.name + '・ageInDays ' + d.pet.ageInDays + '・recoveryState ' + d.pet.recoveryState +
      '・isCarePaused ' + d.pet.isCarePaused + '・上次子區段數 ' + d.lastSegmentCount;
    renderPanel(d.pet);
    var log = $('care-log');
    clear(log);
    if (d.lastEvents.length === 0) log.appendChild(el('div', 'placeholder', '（無事件）'));
    d.lastEvents.forEach(function (e) { log.appendChild(el('div', '', JSON.stringify(e))); });
    if (d.drill) renderDrill(d.drill);
  }
  function renderPanel(p) {
    var lamp = $('care-lamp');
    lamp.className = 'lamp state-' + p.recoveryState + (p.isCarePaused ? ' paused' : '');
    lamp.textContent = p.recoveryState + (p.isCarePaused ? '（CarePause 凍結中）' : '');
    $('care-pause-toggle').checked = p.isCarePaused === true;
    var boost = $('care-boost');
    clear(boost);
    boost.appendChild(bar('Boost 累計', p.recoveryBoost.percent));
    $('care-boost-text').textContent = 'recoveryBoostAccumulatedHours ' + Number(p.recoveryBoost.accumulatedHours).toFixed(4) +
      ' / ' + p.recoveryBoost.maxHours + ' h';
    $('care-lowmood').textContent = 'lowMoodDuration：below40Hours ' + Number(p.lowMoodDuration.below40Hours).toFixed(4) +
      ' h（門檻 ' + p.lowMoodTriggerHours.below40Hours + ' h）・below20Hours ' + Number(p.lowMoodDuration.below20Hours).toFixed(4) +
      ' h（門檻 ' + p.lowMoodTriggerHours.below20Hours + ' h）';
  }
  function renderDrill(drill) {
    var box = $('care-drill');
    clear(box);
    box.appendChild(el('div', 'meta', (drill.reachedFullRecovery ? '演練完成：滿血復活' : '演練未達滿血') + '・照護輪數 ' + drill.careRounds));
    var table = el('table', 'drill');
    var head = el('tr');
    ['階段', 'clockMs', 'Hunger', 'Hydration', 'Mood', 'Health', 'RecoveryState', 'Boost h', 'below40/below20 h', '狀態轉換'].forEach(function (h) {
      head.appendChild(el('th', '', h));
    });
    table.appendChild(head);
    drill.stages.forEach(function (s) {
      var tr = el('tr');
      var p = s.pet;
      [s.label, String(s.clockMs), Number(p.needs.hunger).toFixed(2), Number(p.needs.hydration).toFixed(2), Number(p.needs.mood).toFixed(2),
        Number(p.health).toFixed(4), p.recoveryState, Number(p.recoveryBoost.accumulatedHours).toFixed(2),
        Number(p.lowMoodDuration.below40Hours).toFixed(2) + ' / ' + Number(p.lowMoodDuration.below20Hours).toFixed(2),
        s.events.map(function (e) { return e.from + '→' + e.to; }).join('、')].forEach(function (v) {
        tr.appendChild(el('td', '', v));
      });
      table.appendChild(tr);
    });
    box.appendChild(table);
  }
  function onError(e) { showError(String(e)); }
  Array.prototype.forEach.call(document.querySelectorAll('button[data-care-minutes]'), function (btn) {
    btn.addEventListener('click', function () {
      request('POST', '/api/care/advance', { minutes: Number(btn.getAttribute('data-care-minutes')) }).then(render).catch(onError);
    });
  });
  $('care-rollback-btn').addEventListener('click', function () {
    request('POST', '/api/care/rollback', { minutes: 60 }).then(render).catch(onError);
  });
  $('care-reset-btn').addEventListener('click', function () {
    clear($('care-drill'));
    request('POST', '/api/care/reset', {}).then(render).catch(onError);
  });
  $('care-fill-btn').addEventListener('click', function () {
    request('POST', '/api/care/fill', {}).then(render).catch(onError);
  });
  $('care-pause-toggle').addEventListener('change', function (ev) {
    request('POST', '/api/care/pause', { enabled: ev.target.checked === true }).then(render).catch(onError);
  });
  $('care-drill-btn').addEventListener('click', function () {
    request('POST', '/api/care/drill', {}).then(render).catch(onError);
  });
  request('GET', '/api/care/state').then(render).catch(onError);
})();
`;

/**
 * Tab 3 原生廣告商店與背包腳本（S3-01）：只發請求與繪製後端回傳結果，零遊戲規則計算。
 * 商品詳情倒數僅為前端 UI 計時（倒數秒數取自後端回傳之 inspectMinDwellMs）；是否給分、上限與防重一律由後端 game-core 判定。
 */
const SHOP_SCRIPT = `
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var NEEDS = [['hunger', '飢餓 Hunger'], ['hydration', '水分 Hydration'], ['mood', '心情 Mood']];
  var state = { minDwellMs: 0, category: '', categoriesReady: false, detail: null, detailStart: 0, timer: null };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function showError(message) { $('shop-error').textContent = message || ''; }
  function request(method, url, body) {
    var init = { method: method };
    if (body !== undefined) { init.headers = { 'content-type': 'application/json' }; init.body = JSON.stringify(body); }
    return fetch(url, init).then(function (r) { return r.json(); });
  }
  function bar(label, value) {
    var row = el('div', 'bar-row');
    row.appendChild(el('span', '', label));
    var track = el('div', 'bar');
    var fill = el('span');
    fill.style.width = Math.max(0, Math.min(100, Number(value) || 0)) + '%';
    track.appendChild(fill);
    row.appendChild(track);
    row.appendChild(el('span', '', Number(value).toFixed(2)));
    return row;
  }
  function signed(v) { return (Number(v) >= 0 ? '+' : '') + v; }
  function effectText(e) { return '飽食 ' + signed(e.hunger) + '／水分 ' + signed(e.hydration) + '／心情 ' + signed(e.mood); }
  function badges(item) {
    var wrap = el('div');
    item.labels.forEach(function (label) {
      var cls = 'badge';
      if (item.productType === 'sponsored' && label === item.labels[0]) cls += ' sponsored';
      else if (item.productType === 'free' && label === item.labels[0]) cls += ' free';
      else if (item.dataType === 'mock') cls += ' mock';
      wrap.appendChild(el('span', cls, label));
    });
    if (item.exploredToday) wrap.appendChild(el('span', 'badge explored', '今日已探索'));
    if (item.status === 'discontinued') wrap.appendChild(el('span', 'badge discontinued', '已軟下架（商店隱藏，背包可用）'));
    return wrap;
  }
  function render(d) {
    if (!d || !d.ok) { showError(d ? d.code + '：' + d.message : '回應錯誤'); return; }
    showError('');
    state.minDwellMs = d.economy.inspectMinDwellMs;
    $('shop-clock').textContent = d.clock.date + ' ' + d.clock.time + '（時區偏移 ' + d.timezoneOffsetMinutes + ' 分鐘）';
    $('shop-last-sim').textContent = '最後結算 lastSimulatedAt：' + d.pet.lastSimulatedLocal.date + ' ' + d.pet.lastSimulatedLocal.time +
      (d.clockBehindLastSimulated ? '（虛擬時鐘落後於最後結算時間：時鐘回撥保護中）' : '');
    $('shop-coins').textContent = '積分 coins：' + d.pet.coins;
    var bars = $('shop-bars');
    clear(bars);
    NEEDS.forEach(function (n) { bars.appendChild(bar(n[1], d.pet.needs[n[0]])); });
    bars.appendChild(bar('健康 Health', d.pet.health));
    var L = d.dailyLimits;
    $('shop-limits').textContent = '本地日期 ' + L.localDate + '・商店已開啟 ' + L.shopOpenedToday +
      '・探索積分 ' + L.explorationCoinsEarned + ' / ' + d.economy.dailyExplorationCoinCap +
      '・互動積分 ' + L.interactionCoinsEarned + ' / ' + d.economy.dailyInteractionCoinCap +
      '・高健康日結已領 ' + L.dailyHighHealthRewardClaimed +
      '・上次簽到 ' + (L.lastClaimedLocalDate === null ? '無' : L.lastClaimedLocalDate) +
      '・今日繁育胎數 ' + (L.littersGeneratedToday === undefined ? 0 : L.littersGeneratedToday);
    var out = $('shop-outcome');
    if (d.lastOutcome) {
      out.className = 'meta' + (d.lastOutcome.status === 'rejected' ? ' outcome-rejected' : '');
      out.textContent = '上次指令 ' + d.lastOutcome.commandType + '：' + (d.lastOutcome.status === 'rejected' ? '已拒絕（' + d.lastOutcome.reason + '）' : '已執行');
    } else { out.className = 'meta'; out.textContent = ''; }
    if (!state.categoriesReady) {
      d.categories.forEach(function (c) { var o = el('option', null, c.label + '（' + c.id + '）'); o.value = c.id; $('shop-category').appendChild(o); });
      state.categoriesReady = true;
    }
    renderItems(d.shopItems);
    renderBackpack(d.backpack);
    var log = $('shop-log');
    clear(log);
    if (d.lastEvents.length === 0) log.appendChild(el('div', 'placeholder', '（無事件）'));
    d.lastEvents.forEach(function (e) { log.appendChild(el('div', '', JSON.stringify(e))); });
  }
  function renderItems(items) {
    var box = $('shop-items');
    clear(box);
    if (items.length === 0) box.appendChild(el('div', 'placeholder', '（此分類目前沒有上架商品）'));
    items.forEach(function (item) {
      var card = el('div', 'shop-item');
      card.appendChild(el('div', 'title', item.name));
      card.appendChild(badges(item));
      card.appendChild(el('div', 'meta', item.categoryLabel + '・' + (item.price === 0 ? '免費' : item.price + ' 積分') + '・' + effectText(item.gameEffect)));
      var row = el('div', 'row');
      var detail = el('button', 'ghost', '查看詳情（營養成分）');
      detail.addEventListener('click', function () { openDetail(item); });
      row.appendChild(detail);
      if (item.productType === 'free') {
        card.appendChild(el('div', 'meta free-hint', '免費無限供應，免購買可直接於商店／背包使用'));
        var useFree = el('button', 'action', item.useAction === 'drink' ? '直接補水（DrinkWater）' : '直接餵食（FeedPet）');
        useFree.addEventListener('click', function () { post(item.useAction === 'drink' ? '/api/shop/drink' : '/api/shop/feed', { itemId: item.itemId }); });
        row.appendChild(useFree);
      } else {
        var buy = el('button', 'action', '購買 1 份');
        buy.addEventListener('click', function () { post('/api/shop/buy', { itemId: item.itemId, quantity: 1 }); });
        row.appendChild(buy);
      }
      card.appendChild(row);
      box.appendChild(card);
    });
  }
  function renderBackpack(bp) {
    var box = $('shop-backpack');
    clear(box);
    bp.freeItems.concat(bp.ownedItems).forEach(function (item) {
      var card = el('div', 'shop-item');
      card.appendChild(el('div', 'title', item.name + (item.count === null ? '（免費無限）' : ' × ' + item.count)));
      card.appendChild(badges(item));
      if (item.gameEffect) card.appendChild(el('div', 'meta', item.categoryLabel + '・' + effectText(item.gameEffect)));
      var use = el('button', 'action', item.useAction === 'drink' ? '補水（DrinkWater）' : '餵食（FeedPet）');
      use.addEventListener('click', function () { post(item.useAction === 'drink' ? '/api/shop/drink' : '/api/shop/feed', { itemId: item.itemId }); });
      card.appendChild(use);
      box.appendChild(card);
    });
  }
  function tick() {
    if (!state.detail) return;
    var elapsed = performance.now() - state.detailStart;
    var remaining = Math.max(0, Math.ceil((state.minDwellMs - elapsed) / 1000));
    $('shop-detail-countdown').textContent = remaining > 0
      ? '詳情停留倒數 ' + remaining + ' 秒（僅前端 UI 計時；是否給分由後端 game-core 判定）'
      : '已達建議停留時間，可關閉詳情送出停留時間（是否給分由後端 game-core 判定）';
  }
  function openDetail(item) {
    if (state.timer) clearInterval(state.timer);
    state.detail = item;
    state.detailStart = performance.now();
    $('shop-detail-card').hidden = false;
    $('shop-detail-title').textContent = '商品詳情：' + item.name;
    var labels = $('shop-detail-labels');
    clear(labels);
    labels.appendChild(badges(item));
    var body = $('shop-detail-body');
    clear(body);
    var n = item.nutrition;
    body.appendChild(el('div', 'meta', '營養分析：粗蛋白 ' + n.crudeProteinPercent + '%・粗脂肪 ' + n.crudeFatPercent + '%・水分 ' + n.moisturePercent + '%'));
    body.appendChild(el('div', 'meta', '成分：' + item.ingredients));
    body.appendChild(el('div', 'meta', '資料來源：' + item.sourceName));
    if (item.disclaimer) body.appendChild(el('div', 'meta', '聲明：' + item.disclaimer));
    tick();
    state.timer = setInterval(tick, 200);
  }
  function closeDetail() {
    if (!state.detail) return;
    if (state.timer) clearInterval(state.timer);
    state.timer = null;
    var item = state.detail;
    var dwellMs = Math.round(performance.now() - state.detailStart);
    state.detail = null;
    $('shop-detail-card').hidden = true;
    post('/api/shop/inspect', { itemId: item.itemId, dwellMs: dwellMs });
  }
  function loadState() {
    var url = '/api/shop/state' + (state.category ? '?category=' + encodeURIComponent(state.category) : '');
    return request('GET', url).then(render).catch(function (e) { showError(String(e)); });
  }
  function post(url, body) {
    return request('POST', url, body).then(function (d) {
      render(d);
      if (d && d.ok && state.category) return loadState();
    }).catch(function (e) { showError(String(e)); });
  }
  $('shop-checkin-btn').addEventListener('click', function () { post('/api/shop/check-in', {}); });
  $('shop-open-btn').addEventListener('click', function () { post('/api/shop/open', {}); });
  Array.prototype.forEach.call(document.querySelectorAll('button[data-shop-interact]'), function (btn) {
    btn.addEventListener('click', function () { post('/api/shop/interact', { kind: btn.getAttribute('data-shop-interact') }); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('button[data-shop-minutes]'), function (btn) {
    btn.addEventListener('click', function () { post('/api/shop/advance', { minutes: Number(btn.getAttribute('data-shop-minutes')) }); });
  });
  $('shop-midnight-btn').addEventListener('click', function () { post('/api/shop/jump-before-midnight', {}); });
  $('shop-rollback-btn').addEventListener('click', function () { post('/api/shop/rollback', { minutes: 60 }); });
  $('shop-reset-btn').addEventListener('click', function () { post('/api/shop/reset', {}); });
  $('shop-detail-close-btn').addEventListener('click', closeDetail);
  $('shop-category').addEventListener('change', function (ev) { state.category = ev.target.value; loadState(); });
  // S3-02 存檔驗證區塊：存檔、讀檔、驗證與回退全部由後端 @shinuan/storage-json 執行，前端只顯示回傳結果
  function renderSaveFiles(d) {
    if (!d || !d.files) { $('save-files').textContent = d && d.available === false ? '存檔區未啟用（未設定存檔資料夾）' : ''; return; }
    $('save-files').textContent = '存檔資料夾 ' + d.directory + '：' + d.files.map(function (f) {
      return f.name + (f.exists ? '（' + f.sizeBytes + ' bytes）' : '（無）');
    }).join('、');
  }
  function renderSaveResult(d) {
    var lines = [];
    if (d.saved) lines.push('已存檔：積分 ' + String(d.saved.coins) + '・低心情計時 ' + d.saved.lowMoodDuration.below40Hours + '／' + d.saved.lowMoodDuration.below20Hours + ' h');
    if (d.corruption) lines.push('已截斷 ' + d.corruption.file + '（剩 ' + d.corruption.truncatedBytes + ' bytes）');
    if (d.diagnostics) {
      lines.push('讀檔來源：' + d.diagnostics.source + (d.diagnostics.recoveredFromBackup ? '（已自 save.bak 自動救援還原）' : ''));
      if (d.diagnostics.migratedFromVersion !== null) lines.push('已自 schemaVersion ' + d.diagnostics.migratedFromVersion + ' 遷移');
      if (d.diagnostics.mainFailure) lines.push('save.json 無法採用：' + d.diagnostics.mainFailure);
    }
    if (d.loaded) lines.push('重載內容：積分 ' + String(d.loaded.coins) + '・低心情計時 ' + d.loaded.lowMoodDuration.below40Hours + '／' + d.loaded.lowMoodDuration.below20Hours + ' h・種子 ' + d.loaded.seed);
    if (d.matchesLastSave !== undefined && d.matchesLastSave !== null) lines.push(d.matchesLastSave ? '與最後一次手動存檔內容一致' : '與最後一次手動存檔內容不同（例如已回退至上一份 save.bak）');
    $('save-result').textContent = lines.join('｜');
  }
  function savePost(url) {
    return request('POST', url, {}).then(function (d) {
      renderSaveFiles(d);
      if (!d || !d.ok) { $('save-error').textContent = d ? d.code + '：' + d.message : '回應錯誤'; return; }
      $('save-error').textContent = '';
      renderSaveResult(d);
      if (d.shop) render(d.shop);
    }).catch(function (e) { $('save-error').textContent = String(e); });
  }
  function loadSaveState() {
    return request('GET', '/api/save/state').then(renderSaveFiles).catch(function (e) { $('save-error').textContent = String(e); });
  }
  $('save-write-btn').addEventListener('click', function () { savePost('/api/save/write'); });
  $('save-reload-btn').addEventListener('click', function () { savePost('/api/save/reload'); });
  $('save-corrupt-btn').addEventListener('click', function () { savePost('/api/save/simulate-corruption'); });
  loadState().then(loadSaveState);
})();
`;

/**
 * Tab 4 行為互動與冷卻驗證腳本（S4-01）：只發請求與繪製後端回傳結果，零遊戲規則計算。
 * 冷卻倒數條長度＝後端回傳之剩餘毫秒 ÷ 後端回傳之總毫秒；「即時跟隨」僅每秒呼叫後端 +1s 推進虛擬時鐘。
 */
const BEHAVIOR_SCRIPT = `
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var NEEDS = [['hunger', '飢餓 Hunger'], ['hydration', '水分 Hydration'], ['mood', '心情 Mood']];
  var DIMS = ['affection', 'laziness', 'tsundere', 'curiosity'];
  var CATEGORY_LABELS = { CRITICAL_NEEDS: '緊急生理求救', NEGATIVE_REACTION: '負面防禦反應', SLEEP_MODE: '生理作息睡眠', MODERATE_NEEDS: '一般需求提醒', PLAYER_INTERACTION: '玩家主動互動', IDLE_AND_PATROL: '性格待機巡邏' };
  var follow = null;
  var busy = false;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function showError(message) { $('bh-error').textContent = message || ''; }
  function request(method, url, body) {
    var init = { method: method };
    if (body !== undefined) { init.headers = { 'content-type': 'application/json' }; init.body = JSON.stringify(body); }
    return fetch(url, init).then(function (r) { return r.json(); });
  }
  function bar(label, value, max, text) {
    var row = el('div', 'bar-row');
    row.appendChild(el('span', '', label));
    var track = el('div', 'bar');
    var fill = el('span');
    var ratio = max > 0 ? Number(value) / max : 0;
    fill.style.width = Math.max(0, Math.min(100, ratio * 100)) + '%';
    track.appendChild(fill);
    row.appendChild(track);
    row.appendChild(el('span', '', text));
    return row;
  }
  function seconds(ms) { return (Number(ms) / 1000).toFixed(1) + ' 秒'; }
  function render(d) {
    if (!d || !d.ok) { showError(d ? d.code + '：' + d.message : '回應錯誤'); return; }
    showError('');
    $('bh-clock').textContent = d.clock.date + ' ' + d.clock.time + '（時區偏移 ' + d.timezoneOffsetMinutes + ' 分鐘）' + (d.isSleepPeriod ? '・夜間 23:00～07:00' : '・日間');
    var vm = d.viewModel;
    $('bh-anim').textContent = vm.behavior.animationId + '（尾巴 ' + vm.behavior.tailState + '）';
    var prio = $('bh-prio');
    prio.className = 'bh-prio p' + d.arbitration.priority;
    prio.textContent = 'Priority ' + d.arbitration.priority + '・' + (CATEGORY_LABELS[d.arbitration.category] || d.arbitration.category) + '・' + d.arbitration.variant;
    $('bh-behavior-meta').textContent = '圖示 [' + vm.behavior.iconIds.join(', ') + ']・音效 ' + (vm.behavior.soundId === null ? '無' : vm.behavior.soundId) +
      '・durationMs ' + vm.behavior.durationMs + '・剩餘 ' + (d.arbitration.remainingMs === null ? '持續至條件解除' : seconds(d.arbitration.remainingMs)) +
      '・isSleeping ' + vm.display.isSleeping + '・isHealthCritical ' + vm.display.isHealthCritical;
    $('bh-vm').textContent = JSON.stringify(vm, null, 2);
    var bars = $('bh-bars');
    clear(bars);
    NEEDS.forEach(function (n) { bars.appendChild(bar(n[1], d.pet.needs[n[0]], 100, Number(d.pet.needs[n[0]]).toFixed(2))); });
    bars.appendChild(bar('健康 Health', d.pet.health, 100, Number(d.pet.health).toFixed(2)));
    $('bh-pet-meta').textContent = '積分 ' + String(d.pet.coins) + '・RecoveryState ' + d.pet.recoveryState +
      '・測試庫存 主食罐 ' + (d.pet.inventory.shop_chicken_can || 0) + '／零食 ' + (d.pet.inventory.shop_freeze_dried || 0);
    var out = $('bh-outcome');
    if (d.lastOutcome) {
      var o = d.lastOutcome;
      out.className = 'meta' + (o.status === 'rejected' ? ' outcome-rejected' : '');
      out.textContent = '上次操作 ' + o.action + '：' + (o.status === 'rejected' ? '已拒絕（' + o.reason + '）' : '已執行') +
        (o.inNegativeCooldown === null ? '' : '・互動無效期 ' + o.inNegativeCooldown) +
        (o.recordedToMemory === null ? '' : '・寫入 30 日記憶 ' + o.recordedToMemory);
    } else { out.className = 'meta'; out.textContent = ''; }
    var cd = $('bh-cooldown');
    clear(cd);
    cd.appendChild(bar('15 秒互動冷卻', d.negativeCooldown.cooldownPhaseRemainingMs, d.negativeCooldown.cooldownMs, seconds(d.negativeCooldown.cooldownPhaseRemainingMs)));
    cd.appendChild(bar('60 秒提醒冷卻', d.reminderCooldown.remainingMs, d.reminderCooldown.totalMs, seconds(d.reminderCooldown.remainingMs)));
    $('bh-cooldown-meta').textContent = '互動無效期（摸頭／玩耍不給心情與積分）：' + (d.negativeCooldown.active ? '是' : '否') +
      '・負面反應＋冷卻總剩餘 ' + seconds(d.negativeCooldown.remainingMs) +
      '・10 秒滑窗內 Poke ' + d.pokes.inWindow + ' 次（第 ' + d.pokes.triggerCount + ' 次觸發）';
    renderPersonality(d);
    var log = $('bh-log');
    clear(log);
    if (d.lastEvents.length === 0) log.appendChild(el('div', 'placeholder', '（無事件）'));
    d.lastEvents.forEach(function (e) { log.appendChild(el('div', '', JSON.stringify(e))); });
  }
  function renderPersonality(d) {
    var P = d.personality;
    var box = $('bh-personality');
    clear(box);
    DIMS.forEach(function (k) {
      var note = '品種基準 ' + P.breedBase[k] + '・記憶分數 ' + Number(P.memoryScores[k]).toFixed(2) + (P.fallbackToBreedBase[k] ? '（30 日無有效互動，回歸品種基準）' : '');
      box.appendChild(bar(P.labels[k] + ' ' + k, P.current[k], 100, String(P.current[k])));
      box.appendChild(el('div', 'meta', note));
    });
    var table = el('table', 'bh-window');
    var head = el('tr');
    ['視窗', '摸頭 pets', '玩耍 plays', '餵食 feeds', '主食罐 wetFoods', '高級罐頭／零食 premiumFoods', '總互動 totalInteractions'].forEach(function (h) { head.appendChild(el('th', '', h)); });
    table.appendChild(head);
    [['最近 7 天（70%）', P.memoryWindow.recent7Days], ['第 8～30 天（30%）', P.memoryWindow.prior23Days], ['30 日合計', P.memoryWindow.last30Days]].forEach(function (row) {
      var tr = el('tr');
      tr.appendChild(el('td', '', row[0]));
      ['pets', 'plays', 'feeds', 'wetFoods', 'premiumFoods', 'totalInteractions'].forEach(function (k) { tr.appendChild(el('td', '', row[1][k])); });
      table.appendChild(tr);
    });
    box.appendChild(table);
    var q = d.pet.discoveredQuirks.map(function (x) { return x.name + '（' + x.id + '）'; });
    box.appendChild(el('div', 'meta', '已揭露小怪癖：' + (q.length === 0 ? '尚無' : q.join('、')) + (d.pet.hasHiddenQuirks ? '・仍有隱藏小怪癖待發現' : '')));
  }
  function post(url, body) {
    return request('POST', url, body).then(render).catch(function (e) { showError(String(e)); });
  }
  function pokeTimes(n) {
    if (busy) return;
    busy = true;
    var chain = Promise.resolve();
    for (var i = 0; i < n; i += 1) chain = chain.then(function () { return post('/api/behavior/poke', {}); });
    chain.then(function () { busy = false; }, function () { busy = false; });
  }
  $('bh-poke-btn').addEventListener('click', function () { pokeTimes(1); });
  $('bh-poke4-btn').addEventListener('click', function () { pokeTimes(4); });
  $('bh-landing-btn').addEventListener('click', function () { post('/api/behavior/landing', { dropHeightRatio: 0.5 }); });
  $('bh-soft-landing-btn').addEventListener('click', function () { post('/api/behavior/landing', { dropHeightRatio: 0.1 }); });
  Array.prototype.forEach.call(document.querySelectorAll('button[data-bh-interact]'), function (btn) {
    btn.addEventListener('click', function () {
      var body = { kind: btn.getAttribute('data-bh-interact') };
      var item = btn.getAttribute('data-bh-item');
      if (item) body.itemId = item;
      post('/api/behavior/interact', body);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('button[data-bh-ms]'), function (btn) {
    btn.addEventListener('click', function () { post('/api/behavior/advance', { ms: Number(btn.getAttribute('data-bh-ms')) }); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('button[data-bh-jump]'), function (btn) {
    btn.addEventListener('click', function () { post('/api/behavior/jump', { to: btn.getAttribute('data-bh-jump') }); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('button[data-bh-needs]'), function (btn) {
    btn.addEventListener('click', function () { post('/api/behavior/needs', { preset: btn.getAttribute('data-bh-needs') }); });
  });
  $('bh-reset-btn').addEventListener('click', function () { post('/api/behavior/reset', {}); });
  $('bh-follow').addEventListener('change', function (ev) {
    if (follow) { clearInterval(follow); follow = null; }
    if (ev.target.checked) follow = setInterval(function () { if (!busy) post('/api/behavior/advance', { ms: 1000 }); }, 1000);
  });
  request('GET', '/api/behavior/state').then(render).catch(function (e) { showError(String(e)); });
})();
`;

/**
 * Tab 4 長時模擬趨勢曲線腳本（S4-03）：只發請求並把後端回傳之取樣點畫成純原生 SVG 折線，零遊戲規則計算、零外部圖表套件。
 */
const LONGSIM_SCRIPT = `
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var SERIES = [
    ['hunger', '飢餓 Hunger', '#d9822b'],
    ['hydration', '水分 Hydration', '#3b82c4'],
    ['mood', '心情 Mood', '#c9a227'],
    ['health', '健康 Health', '#2f9e44']
  ];
  var VIEW_W = 960;
  var VIEW_H = 320;
  var LEFT = 44;
  var RIGHT = 12;
  var TOP = 12;
  var BOTTOM = 28;
  var busy = false;
  function node(tag, attrs, parent, text) {
    var e = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, String(attrs[k])); });
    if (text !== undefined) e.textContent = String(text);
    if (parent) parent.appendChild(e);
    return e;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function showError(message) { $('ls-error').textContent = message || ''; }
  function px(hour, total) { return LEFT + (hour / total) * (VIEW_W - LEFT - RIGHT); }
  function py(value) { return TOP + ((100 - value) / 100) * (VIEW_H - TOP - BOTTOM); }
  function draw(d) {
    var svg = $('ls-chart');
    clear(svg);
    var total = d.totalHours;
    for (var g = 0; g <= 100; g += 20) {
      node('line', { x1: LEFT, x2: VIEW_W - RIGHT, y1: py(g), y2: py(g), stroke: '#e8e1d6', 'stroke-width': 1 }, svg);
      node('text', { x: LEFT - 6, y: py(g) + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#7a736a' }, svg, g);
    }
    var dayStep = d.days >= 120 ? 30 : 10;
    for (var day = 0; day <= d.days; day += dayStep) {
      var x = px(day * 24, total);
      node('line', { x1: x, x2: x, y1: TOP, y2: VIEW_H - BOTTOM, stroke: '#f0ebe3', 'stroke-width': 1 }, svg);
      node('text', { x: x, y: VIEW_H - 8, 'text-anchor': 'middle', 'font-size': 11, fill: '#7a736a' }, svg, 'Day ' + (day + 1));
    }
    SERIES.forEach(function (s) {
      var points = d.samples.map(function (p) { return px(p.hour, total).toFixed(2) + ',' + py(p[s[0]]).toFixed(2); }).join(' ');
      node('polyline', { points: points, fill: 'none', stroke: s[2], 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'data-series': s[0] }, svg);
    });
    var legend = $('ls-legend');
    clear(legend);
    SERIES.forEach(function (s) {
      var item = document.createElement('span');
      item.style.marginRight = '16px';
      item.style.color = s[2];
      item.textContent = '■ ' + s[1];
      legend.appendChild(item);
    });
    $('ls-meta').textContent = d.title + '：' + d.description + '（取樣 ' + d.samples.length + ' 點，間隔 ' + d.sampleIntervalHours + ' 小時並含每次照護前後）';
    var sm = d.summary;
    $('ls-summary').textContent = JSON.stringify({
      '排程事件批次（含照護與 CarePause 切換）': sm.scheduledCareEvents,
      已執行指令: sm.commandsExecuted,
      已拒絕指令: sm.commandsRejected,
      暫停開關次數: sm.carePauseToggles,
      最低健康: sm.minHealth,
      最高健康: sm.maxHealth,
      最低需求: sm.minNeeds,
      '首次取樣觀察滿血小時（依取樣間隔，非精確時間）': sm.firstObservedFullHealthHour,
      全程數值有限: sm.allFinite,
      最終狀態: sm.final
    }, null, 2);
  }
  function run(scenario) {
    if (busy) return;
    busy = true;
    showError('');
    $('ls-meta').textContent = '模擬執行中…';
    fetch('/api/longsim/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scenario: scenario }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) { showError(d ? d.code + '：' + d.message : '回應錯誤'); return; }
        draw(d);
      })
      .catch(function (e) { showError(String(e)); })
      .then(function () { busy = false; });
  }
  Array.prototype.forEach.call(document.querySelectorAll('button[data-ls-scenario]'), function (btn) {
    btn.addEventListener('click', function () { run(btn.getAttribute('data-ls-scenario')); });
  });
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
  <button data-tab="tab-care">Tab 2：即時照護與時間模擬器（完整版）</button>
  <button data-tab="tab-shop">Tab 3：原生廣告商店與背包</button>
  <button data-tab="tab-behavior">Tab 4：行為互動與冷卻驗證</button>
  <button data-tab="tab-status">系統狀態</button>
</nav>
<main>
  <section id="tab-genetics" class="tab active">
    <div class="subnav">
      <button class="active" data-subtab="sub-litter">皮克敏式選爸媽 → 一胎 3～5 隻領養</button>
      <button data-subtab="sub-breed">品種級 1,000 隻分布驗證</button>
    </div>
    <div id="sub-litter" class="subtab active">
    <div class="card">
      <h2>選爸爸 ♂ 與媽媽 ♀（點毛色球即時換色）</h2>
      <div class="parents">
        <div class="parent-card">
          <label>爸爸品種<select id="father-breed"></select></label>
          <div class="balls" id="father-balls"></div>
          <div id="father-preview"></div>
        </div>
        <div class="parent-card">
          <label>媽媽品種<select id="mother-breed"></select></label>
          <div class="balls" id="mother-balls"></div>
          <div id="mother-preview"></div>
        </div>
      </div>
      <div class="pairing" id="pairing-preview"></div>
    </div>
    <div class="card">
      <h2>生一胎（3～5 隻）與領養</h2>
      <div class="meta" id="litter-quota">載入中…</div>
      <div class="row" style="margin-top:8px">
        <button class="action" id="litter-generate-btn">生一胎（3～5 隻）</button>
        <button class="action" id="litter-adopt-btn">領養勾選的小貓</button>
        <label style="flex-direction:row;align-items:center"><input id="litter-unlimited" type="checkbox" style="min-width:auto">測試無上限開關</label>
        <button class="ghost" id="litter-reset-btn">重置 Sandbox 領養工作階段</button>
      </div>
      <div class="error" id="litter-error"></div>
      <div id="litter-result"></div>
      <div id="adopt-result"></div>
    </div>
    </div>
    <div id="sub-breed" class="subtab">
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
    </div>
  </section>
  <section id="tab-care" class="tab">
    <div class="care-sky" id="care-sky">
      <div class="meta">注入時區本地時間（Sandbox 虛擬時鐘）</div>
      <div class="care-clock" id="care-clock">載入中…</div>
      <div id="care-period"></div>
      <div class="meta" id="care-last-sim"></div>
    </div>
    <div class="card">
      <h2>四大狀態條</h2>
      <div class="care-bars" id="care-bars"></div>
      <div class="meta" id="care-meta"></div>
    </div>
    <div class="card">
      <h2>健康救援狀態（RecoveryState 燈號、Boost 進度、低心情計時）</h2>
      <div class="row">
        <span class="lamp" id="care-lamp">載入中…</span>
        <label style="flex-direction:row;align-items:center"><input id="care-pause-toggle" type="checkbox" style="min-width:auto">CarePause 照護暫停（凍結衰退與救援累計）</label>
      </div>
      <div class="care-bars" id="care-boost"></div>
      <div class="meta" id="care-boost-text"></div>
      <div class="meta" id="care-lowmood"></div>
    </div>
    <div class="card">
      <h2>時間快轉與測試工具（全部經後端 API 呼叫 game-core advancePetStateTo）</h2>
      <div class="row">
        <button class="action" data-care-minutes="15">+15m</button>
        <button class="action" data-care-minutes="60">+1h</button>
        <button class="action" data-care-minutes="360">+6h</button>
        <button class="action" data-care-minutes="1440">+24h</button>
        <button class="ghost" id="care-rollback-btn">時鐘回撥測試（-1h）</button>
        <button class="ghost" id="care-reset-btn">重置測試貓</button>
        <button class="action" id="care-fill-btn">照護：需求補滿（即時重評）</button>
      </div>
      <div class="error" id="care-error"></div>
    </div>
    <div class="card">
      <h2>一鍵演練：3 天未登入 → CRITICAL → 2h Boost → 滿血復活</h2>
      <div class="row">
        <button class="action" id="care-drill-btn">開始一鍵演練</button>
      </div>
      <div id="care-drill" class="placeholder"></div>
    </div>
    <div class="card">
      <h2>最近一次事件（GameEvent）</h2>
      <div class="care-log" id="care-log"></div>
    </div>
  </section>
  <section id="tab-shop" class="tab">
    <div class="card">
      <h2>商店測試貓（Tab 3 獨立工作階段：開局積分、虛擬時鐘與每日上限皆與 Tab 1／Tab 2 隔離）</h2>
      <div class="shop-clock" id="shop-clock">載入中…</div>
      <div class="meta" id="shop-last-sim"></div>
      <div class="shop-coins" id="shop-coins"></div>
      <div class="care-bars" id="shop-bars"></div>
      <div class="meta" id="shop-limits"></div>
      <div class="meta" id="shop-outcome"></div>
      <div class="error" id="shop-error"></div>
    </div>
    <div class="card">
      <h2>每日任務與時間工具（全部經後端 API 呼叫 game-core EconomyEngine）</h2>
      <div class="row">
        <button class="action" id="shop-checkin-btn">每日簽到（ClaimDailyCheckIn）</button>
        <button class="action" id="shop-open-btn">開啟商店（OpenShop）</button>
        <button class="action" data-shop-interact="pet">摸頭（PetCat）</button>
        <button class="action" data-shop-interact="play">玩耍（PlayWithPet）</button>
      </div>
      <div class="row" style="margin-top:8px">
        <button class="ghost" data-shop-minutes="2">+2m</button>
        <button class="ghost" data-shop-minutes="15">+15m</button>
        <button class="ghost" data-shop-minutes="60">+1h</button>
        <button class="ghost" data-shop-minutes="360">+6h</button>
        <button class="ghost" data-shop-minutes="1440">+24h</button>
        <button class="ghost" id="shop-midnight-btn">快轉至 23:59（跨午夜測試）</button>
        <button class="ghost" id="shop-rollback-btn">時鐘回撥測試（-1h）</button>
        <button class="ghost" id="shop-reset-btn">重置商店工作階段</button>
      </div>
    </div>
    <div class="card">
      <h2>原生廣告商店</h2>
      <div class="row">
        <label>分類篩選<select id="shop-category"><option value="">全部</option></select></label>
      </div>
      <div class="shop-grid" id="shop-items"></div>
    </div>
    <div class="card" id="shop-detail-card" hidden>
      <h2 id="shop-detail-title">商品詳情</h2>
      <div id="shop-detail-labels"></div>
      <div class="meta" id="shop-detail-countdown"></div>
      <div id="shop-detail-body"></div>
      <div class="row" style="margin-top:8px">
        <button class="action" id="shop-detail-close-btn">關閉詳情（送出停留時間）</button>
      </div>
    </div>
    <div class="card">
      <h2>背包（免費基礎品無限供應；付費品依庫存消耗）</h2>
      <div class="shop-grid" id="shop-backpack"></div>
    </div>
    <div class="card">
      <h2>最近一次事件（GameEvent）</h2>
      <div class="care-log" id="shop-log"></div>
    </div>
    <div class="card" id="save-card">
      <h2>存檔驗證（防損 JSON 存檔：save.tmp → 讀回驗證 → save.bak → 原子替換）</h2>
      <div class="row">
        <button class="action" id="save-write-btn">手動存檔（寫入 save.json）</button>
        <button class="action" id="save-reload-btn">重新載入驗證（全新 Repository 讀檔還原）</button>
        <button class="ghost" id="save-corrupt-btn">模擬 save.json 損毀並自 save.bak 回退</button>
      </div>
      <div class="meta" id="save-files"></div>
      <div class="meta" id="save-result"></div>
      <div class="error" id="save-error"></div>
    </div>
  </section>
  <section id="tab-behavior" class="tab">
    <div class="card">
      <h2>行為測試貓（Tab 4 獨立工作階段：虛擬時鐘、固定種子亂數與仲裁狀態皆與 Tab 1～3 隔離）</h2>
      <div class="bh-clock" id="bh-clock">載入中…</div>
      <div class="care-bars" id="bh-bars"></div>
      <div class="meta" id="bh-pet-meta"></div>
      <div class="meta" id="bh-outcome"></div>
      <div class="error" id="bh-error"></div>
    </div>
    <div class="card">
      <h2>目前行為（唯讀 PetViewModel；不含 interruptible／cooldownMs）</h2>
      <span class="bh-prio" id="bh-prio"></span>
      <div class="bh-anim" id="bh-anim"></div>
      <div class="meta" id="bh-behavior-meta"></div>
      <pre id="bh-vm"></pre>
    </div>
    <div class="card">
      <h2>互動與冷卻（全部經後端 API 呼叫 game-core BehaviorEngine／EconomyEngine）</h2>
      <div class="row">
        <button class="action" id="bh-poke4-btn">連戳 4 下（PokePet × 4）</button>
        <button class="ghost" id="bh-poke-btn">戳一下（PokePet）</button>
        <button class="ghost" id="bh-landing-btn">高空掉落（TriggerLanding 0.5）</button>
        <button class="ghost" id="bh-soft-landing-btn">輕放（TriggerLanding 0.1，不觸發）</button>
      </div>
      <div class="row" style="margin-top:8px">
        <button class="action" data-bh-interact="pet">摸頭（PetCat）</button>
        <button class="action" data-bh-interact="play">玩耍（PlayWithPet）</button>
        <button class="action" data-bh-interact="feed" data-bh-item="free_basic_kibble">餵免費乾糧（FeedPet）</button>
        <button class="action" data-bh-interact="feed" data-bh-item="shop_chicken_can">餵主食罐（測試庫存）</button>
        <button class="action" data-bh-interact="feed" data-bh-item="shop_freeze_dried">餵零食（測試庫存）</button>
        <button class="action" data-bh-interact="drink">補水（DrinkWater）</button>
      </div>
      <div class="care-bars bh-cooldown" id="bh-cooldown" style="margin-top:10px"></div>
      <div class="meta" id="bh-cooldown-meta"></div>
    </div>
    <div class="card">
      <h2>時間與情境工具</h2>
      <div class="row">
        <label><input type="checkbox" id="bh-follow"> 即時跟隨（每秒 +1s）</label>
        <button class="ghost" data-bh-ms="1000">+1s</button>
        <button class="ghost" data-bh-ms="5000">+5s</button>
        <button class="ghost" data-bh-ms="15000">+15s</button>
        <button class="ghost" data-bh-ms="60000">+1m</button>
        <button class="ghost" data-bh-ms="3600000">+1h</button>
        <button class="ghost" data-bh-ms="86400000">+24h</button>
        <button class="ghost" data-bh-jump="day">跳至 08:00</button>
        <button class="ghost" data-bh-jump="before-night">跳至 22:59:58（eat 跨 23:00 驗證）</button>
      </div>
      <div class="row" style="margin-top:8px">
        <button class="ghost" data-bh-needs="full">需求補滿</button>
        <button class="ghost" data-bh-needs="moderate">一般需求偏低（Priority 60）</button>
        <button class="ghost" data-bh-needs="critical">緊急求救（Priority 100）</button>
        <button class="ghost" id="bh-reset-btn">重置行為工作階段</button>
      </div>
    </div>
    <div class="card">
      <h2>四維度人格面板（30 日滾動記憶：最近 7 天 70%／第 8～30 天 30%）</h2>
      <div class="care-bars" id="bh-personality"></div>
    </div>
    <div class="card">
      <h2>最近一次事件（GameEvent）</h2>
      <div class="care-log" id="bh-log"></div>
    </div>
    <div class="card">
      <h2>長時模擬趨勢曲線（TC-08／TC-09：一鍵執行 60 天／365 天，全部經後端 GameEngine；純原生 SVG）</h2>
      <div class="row">
        <button class="action" data-ls-scenario="A">60 天：情境 A（早晚照護）</button>
        <button class="action" data-ls-scenario="B-1">60 天：子情境 B-1（每日一次）</button>
        <button class="action" data-ls-scenario="B-2">60 天：子情境 B-2（低健康救援）</button>
        <button class="action" data-ls-scenario="B-3">60 天：子情境 B-3（只餵不陪伴）</button>
        <button class="action" data-ls-scenario="C">60 天：情境 C（3 日未登入救援）</button>
        <button class="action" data-ls-scenario="RANDOM-365">365 天：固定種子隨機玩家</button>
      </div>
      <div class="meta" id="ls-meta">尚未執行模擬。</div>
      <svg id="ls-chart" viewBox="0 0 960 320" width="100%" role="img" aria-label="四大數值趨勢曲線" style="background:#fff;border:1px solid var(--line);border-radius:6px;margin-top:8px"></svg>
      <div class="meta" id="ls-legend"></div>
      <pre id="ls-summary"></pre>
      <div class="error" id="ls-error"></div>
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
<script>${LITTER_SCRIPT}</script>
<script>${CARE_SCRIPT}</script>
<script>${SHOP_SCRIPT}</script>
<script>${BEHAVIOR_SCRIPT}</script>
<script>${LONGSIM_SCRIPT}</script>
</body>
</html>`;
}
