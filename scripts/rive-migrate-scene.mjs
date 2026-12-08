#!/usr/bin/env node
// SHINUAN-RIVE-DATABIND-MIGRATE-2A（#169）｜scene.rml 由 State Machine Inputs 全量遷移至 CatMainVM（ADR-004）。
// 可重現轉換腳本：讀取舊式 scene.rml（StateMachineNumber/Bool/Trigger、Transition*Condition、BlendState1DInput），
// 就地改寫為 ViewModel 資料繫結（TransitionViewModelCondition、BlendState1DViewModel、CatMainVM）。
// 用法：node scripts/rive-migrate-scene.mjs [--check]
//   --check：只輸出轉換統計，不寫檔。已遷移之檔案（無舊式 Input）會報錯並以退出碼 1 結束（避免重複轉換）。

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const SCENE = resolve(REPO_ROOT, 'assets', 'rive', 'shinuan-cat-rml', 'scene.rml');

const VM_ID = '0:900';
const VM_INSTANCE_ID = '0:901';
/** propertyKey：Number 636、Boolean 634、Trigger 686（已由 databind-probe 實測）。 */
const KEY = { Number: '636', Boolean: '634', Trigger: '686' };

const src = readFileSync(SCENE, 'utf8');
const eol = src.includes('\r\n') ? '\r\n' : '\n';
let text = src.replace(/\r\n/g, '\n');

// 1. 解析並移除 12 個 State Machine Input 宣告
const declRe = /^[ \t]*<StateMachine(Number|Bool|Trigger) name="([^"]+)"(?: value="([^"]*)")? id="([^"]+)"\/>\n/gm;
/** @type {Map<string, { name: string, type: 'Number'|'Boolean'|'Trigger', value: string|null, propId: string }>} */
const props = new Map();
let n = 0;
for (const m of text.matchAll(declRe)) {
  const type = m[1] === 'Bool' ? 'Boolean' : /** @type {'Number'|'Trigger'} */ (m[1]);
  props.set(m[4], { name: m[2], type, value: m[3] ?? null, propId: `0:${902 + n}` });
  n++;
}
if (props.size !== 12) {
  console.error(`✗ 找不到 12 個舊式 Input 宣告（實得 ${props.size}）；scene.rml 可能已遷移`);
  process.exit(1);
}
text = text.replace(declRe, '');

const ref = (/** @type {string} */ inputId) => {
  const p = props.get(inputId);
  if (!p) throw new Error(`未知 inputId ${inputId}`);
  return p;
};
const bindable = (/** @type {{type: string, propId: string}} */ p, /** @type {string} */ indent) =>
  [
    `${indent}<BindablePropertyNumber>`.replace('Number', p.type),
    `${indent}    <DataBindContext sourcePathIds="${VM_ID}-${p.propId}" propertyKey="${KEY[/** @type {'Number'} */ (p.type)]}"/>`,
    `${indent}</BindablePropertyNumber>`.replace('Number', p.type),
  ].join('\n');
const cond = (/** @type {string} */ indent, /** @type {string} */ op, /** @type {any} */ p, /** @type {string} */ cmp) =>
  [
    `${indent}<TransitionViewModelCondition opValue="${op}">`,
    `${indent}    <TransitionPropertyViewModelComparator>`,
    bindable(p, `${indent}        `),
    `${indent}    </TransitionPropertyViewModelComparator>`,
    `${indent}    ${cmp}`,
    `${indent}</TransitionViewModelCondition>`,
  ].join('\n');

const stats = { number: 0, bool: 0, trigger: 0, blend: 0 };

// 2. Transition*Condition → TransitionViewModelCondition
text = text.replace(/^([ \t]*)<TransitionNumberCondition inputId="([^"]+)" opValue="([A-Za-z]+)" value="([^"]*)"\/>$/gm, (_m, indent, id, op, value) => {
  stats.number++;
  return cond(indent, op, ref(id), `<TransitionValueNumberComparator value="${value}"/>`);
});
// 舊 Bool 條件無 value：equal＝true、notEqual＝false
text = text.replace(/^([ \t]*)<TransitionBoolCondition inputId="([^"]+)" opValue="(equal|notEqual)"\/>$/gm, (_m, indent, id, op) => {
  stats.bool++;
  return cond(indent, 'equal', ref(id), `<TransitionValueBooleanComparator value="${op === 'equal' ? 'true' : 'false'}"/>`);
});
text = text.replace(/^([ \t]*)<TransitionTriggerCondition inputId="([^"]+)"\/>$/gm, (_m, indent, id) => {
  stats.trigger++;
  return cond(indent, 'equal', ref(id), '<TransitionValueTriggerComparator/>');
});

// 3. BlendState1DInput → BlendState1DViewModel
text = text.replace(/^([ \t]*)<BlendState1DInput x="([^"]+)" y="([^"]+)" inputId="([^"]+)" id="([^"]+)">\n([\s\S]*?)^\1<\/BlendState1DInput>$/gm, (_m, indent, x, y, id, sid, body) => {
  stats.blend++;
  return [`${indent}<BlendState1DViewModel x="${x}" y="${y}" id="${sid}">`, bindable(ref(id), `${indent}    `), body.replace(/\n$/, ''), `${indent}</BlendState1DViewModel>`].join('\n');
});

// 4. Artboard 綁定 ViewModel
if (!/<Artboard defaultStateMachineId="0:300" styleId="0:3"/.test(text)) throw new Error('找不到預期之 Artboard 開頭');
text = text.replace('<Artboard defaultStateMachineId="0:300" styleId="0:3"', `<Artboard defaultStateMachineId="0:300" viewModelId="${VM_ID}" viewModelInstanceId="${VM_INSTANCE_ID}" styleId="0:3"`);
text = text.replace('CatMainSM（12 Inputs、11 Layers）', 'CatMainSM（資料繫結 CatMainVM 12 屬性、11 Layers）').replace('BlendState1DInput(turnDir)', 'BlendState1DViewModel(turnDir)');
text = text.replace('<StateMachine name="CatMainSM"', '<StateMachine name="CatMainSM"');

// 5. 附加 CatMainVM（置於 </Artboard> 之後）
const instRows = [...props.values()].map((p) =>
  p.type === 'Trigger'
    ? `        <ViewModelInstanceTrigger viewModelPropertyId="${p.propId}"/>`
    : `        <ViewModelInstance${p.type} propertyValue="${p.value}" viewModelPropertyId="${p.propId}"/>`,
);
const vm = [
  '',
  `    <ViewModel defaultInstanceId="${VM_INSTANCE_ID}" name="CatMainVM" id="${VM_ID}">`,
  ...[...props.values()].map((p) => `        <ViewModelProperty${p.type} name="${p.name}" id="${p.propId}"/>`),
  `        <ViewModelInstance exports="true" name="Default" id="${VM_INSTANCE_ID}">`,
  ...instRows.map((r) => `    ${r}`),
  '        </ViewModelInstance>',
  '    </ViewModel>',
].join('\n');
if (!text.includes('    </Artboard>\n')) throw new Error('找不到 </Artboard>');
text = text.replace('    </Artboard>\n', `    </Artboard>\n${vm}\n`);

const total = stats.number + stats.bool + stats.trigger;
console.log(`轉換：Number ${stats.number}、Bool ${stats.bool}、Trigger ${stats.trigger}（共 ${total} 條件）、BlendState1D ${stats.blend}`);
if (total !== 216 || stats.blend !== 4) {
  console.error('✗ 轉換數量與預期（216 條件、4 blend）不符，不寫檔');
  process.exit(1);
}
if (/inputId=/.test(text)) {
  console.error('✗ 仍殘留 inputId，不寫檔');
  process.exit(1);
}
if (process.argv.includes('--check')) process.exit(0);
writeFileSync(SCENE, text.replace(/\n/g, eol));
console.log(`✓ 已寫入 ${SCENE}`);
