/**
 * 進入點：注入 UI token 樣式（ui-tokens.v1.json 唯一正本）→ 載入並驗證 FIXTURE-CORE → 渲染 App。
 * 不使用 React StrictMode：其開發期雙重掛載會同時建立 2 個 Rive 實例，違反 E6「同一時間最多 1 個 Rive 舞台」。
 */
import { createRoot } from 'react-dom/client';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import { App } from './App';
import { exposeDebugApi } from './debug/expose';
import './styles/fonts.css';
import './styles/app.css';
import { loadFixture } from './view-model/flow';
import { buildTokenStylesheet, pairClass } from './view-model/ui-tokens';

const style = document.createElement('style');
style.id = 'ui-tokens';
style.textContent = buildTokenStylesheet();
document.head.append(style);

exposeDebugApi();

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('#root 不存在');
const root = createRoot(rootEl);

try {
  const loaded = loadFixture(fixtureJson);
  root.render(<App loaded={loaded} />);
} catch (e) {
  root.render(
    <div className="app-column" data-testid="fatal-error">
      <p className={`error-banner ${pairClass('chip.pinkStrong')}`} role="alert">
        資料載入失敗：{e instanceof Error ? e.message : String(e)}
      </p>
    </div>,
  );
}
