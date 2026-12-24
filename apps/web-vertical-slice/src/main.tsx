/**
 * 進入點：注入 UI token 樣式（ui-tokens.v1.json 唯一正本）→ 驗證 content 設定並組裝 live（CORE-SIM）資料來源 →
 * 讀取 R1 育種紀錄 → 渲染 App（#212 PR-3）。App 執行期不載入 FIXTURE-CORE。
 * 不使用 React StrictMode：其開發期雙重掛載會同時建立 2 個 Rive 實例，違反 E6「同一時間最多 1 個 Rive 舞台」。
 */
import {
  commitFlowResult,
  createInitialFlowState,
  parseSessionRecord,
  serializeSessionRecord,
  type AdoptionSessionRecordV1,
  type FlowState,
} from '@shinuan/adoption-flow';
import { loadAdoptedSave } from '@shinuan/pet-session';
import { createRoot } from 'react-dom/client';
import appearanceCompatibility from '../../../content/genetics/appearance-compatibility.v1.json';
import breeds from '../../../content/genetics/breeds.v1.json';
import presetParents from '../../../content/genetics/preset-parents.v1.json';
import traits from '../../../content/traits/traits.v1.json';
import foodCatalog from '../../../content/products/food-catalog.v1.json';
import { App } from './App';
import { buildLiveSource, layerKeysFromFileNames } from './boot/live-source';
import { PART_FILE_URLS } from './compositing/asset-urls';
import { LOAD_FAILED_TEXT } from './components/r1-ui';
import { VS_DEBUG, logGameSession, type BootDebugInfo } from './debug/vs-debug';
import { exposeDebugApi } from './debug/expose';
import { sampleClock } from './platform/clock';
import { createBrowserKeyValueStorage, createLocalStorageSessionStore, toAsyncStorage } from './platform/session-store';
import { testToolsAllowed } from './platform/test-tools';
import './styles/fonts.css';
import './styles/app.css';
import { hasPendingLitter, loadPersistedUx } from './view-model/adoption-ux';
import { flowErrorText } from './view-model/flow';
import { createSeedProvider } from './view-model/r1';
import { buildTokenStylesheet, pairClass } from './view-model/ui-tokens';

const style = document.createElement('style');
style.id = 'ui-tokens';
style.textContent = buildTokenStylesheet();
document.head.append(style);

exposeDebugApi();

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('#root 不存在');
const root = createRoot(rootEl);

function renderFatal(message: string, testId: string): void {
  root.render(
    <div className="app-column" data-testid={testId}>
      <p className={`error-banner ${pairClass('chip.pinkStrong')}`} role="alert">
        {message}
      </p>
    </div>,
  );
}

async function start(): Promise<void> {
  const allowed = testToolsAllowed();
  const seedProvider = createSeedProvider();
  const built = buildLiveSource(
    { breeds, traits, appearanceCompatibility, foodCatalog, presetParents },
    layerKeysFromFileNames(Object.keys(PART_FILE_URLS)),
    seedProvider,
  );
  if (!built.ok) {
    renderFatal(`資料載入失敗：${built.message}`, 'fatal-error');
    return;
  }
  const source = built.source;
  const store = createLocalStorageSessionStore();

  let text: string | null;
  try {
    text = await store.load();
  } catch {
    VS_DEBUG.boot = { sessionLoad: 'load-failed', corruptReason: null, testToolsAllowed: allowed };
    root.render(
      <div className="app-column" data-testid="boot-load-failed">
        <p className={`error-banner ${pairClass('chip.pinkStrong')}`} role="alert">
          {LOAD_FAILED_TEXT}
        </p>
        <button type="button" className={`btn btn-secondary ${pairClass('button.secondary')}`} data-testid="btn-boot-reload" onClick={() => window.location.reload()}>
          重新載入
        </button>
      </div>,
    );
    return;
  }

  let record: AdoptionSessionRecordV1 | null = null;
  let corruptReason: string | null = null;
  if (text !== null) {
    const parsed = parseSessionRecord(text, { testToolsAllowed: allowed });
    if (parsed.ok) record = parsed.record;
    else corruptReason = parsed.reason;
  }

  const clock = sampleClock();
  let flow: FlowState = createInitialFlowState(source, { record, clock, testToolsAllowed: allowed });
  let initialError: string | null = null;

  // 開發版遇到損壞紀錄：先不覆寫，讓玩家（開發者）看到錯誤並自行「清除並重新開始」；其餘情況啟動即寫入有效紀錄。
  const holdWrite = corruptReason !== null && allowed;
  const session = flow.session;
  const needsWrite = !holdWrite && session !== undefined && (text === null || serializeSessionRecord(session.record) !== text);
  if (needsWrite) {
    const committed = await commitFlowResult({ ok: true, state: flow }, store, null);
    flow = committed.state;
    if (!committed.ok) initialError = flowErrorText(committed.error);
  }

  const boot: BootDebugInfo = {
    sessionLoad: corruptReason !== null ? 'corrupt' : text === null ? 'new-player' : 'restored',
    corruptReason,
    testToolsAllowed: allowed,
  };
  VS_DEBUG.boot = boot;

  // 已領養且沒有待領養胎：直接進貓咪首頁（領養的貓存在獨立 localStorage key）。
  const kv = createBrowserKeyValueStorage();
  const raw = loadPersistedUx(kv);
  // 讀取已領養存檔（舊格式於此遷移並單次寫回）；損毀或無法遷移視同沒有貓，較新版本保留外觀以顯示提示（D-263-39，與手機相同）。
  const save = await loadAdoptedSave(toAsyncStorage(kv), source.r1.config, clock, logGameSession);
  const persisted = { ...raw, adopted: save.kind === 'ok' ? save.adopted : save.kind === 'future' ? raw.adopted : null };
  if (!hasPendingLitter(flow) && persisted.adopted !== null) {
    flow = { ...flow, step: 'ADOPTED', adopted: persisted.adopted };
  }

  root.render(
    <App
      kv={kv}
      persisted={persisted}
      save={save}
      bootClock={clock}
      source={source}
      initialFlow={flow}
      store={store}
      seedProvider={seedProvider}
      sampleClock={sampleClock}
      testToolsAllowed={allowed}
      corruptReason={holdWrite ? corruptReason : null}
      initialError={initialError}
    />,
  );
}

start().catch((e: unknown) => {
  renderFatal(`資料載入失敗：${e instanceof Error ? e.message : String(e)}`, 'fatal-error');
});
