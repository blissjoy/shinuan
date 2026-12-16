/**
 * #201：SCR-ADOPT-02A／02B 爸爸／媽媽貓屋（Web）。對應 SPEC-ADOPT-01 AC-01、AC-02。
 * 多房間（> 5 隻）以測試專用查詢參數 `?vsCatRoomMock=<breedId>:<每性別總隻數>` 注入 mock，
 * 僅開發版／測試工具建置有效（src/debug/cat-room-mock.ts），不汙染正式 42 隻資料。
 */
import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, openParents } from './helpers';

const BREED_IDS = ['domestic', 'munchkin', 'ragdoll', 'british_shorthair', 'exotic', 'maine_coon'] as const;

async function roomCatIds(page: Page): Promise<string[]> {
  return page.locator('[data-testid^="catroom-cat-"]').evaluateAll((els) => els.map((e) => (e.getAttribute('data-testid') ?? '').replace('catroom-cat-', '')));
}

async function openBreed(page: Page, breedId: string): Promise<void> {
  await page.getByTestId('catroom-breed-capsule').click();
  await page.getByTestId(`catroom-breed-option-${breedId}`).click();
  await expect(page.getByTestId('catroom-breed-capsule')).toHaveAttribute('data-breed-id', breedId);
  await expect(page.getByTestId('catroom-breed-menu')).toHaveCount(0);
}

async function breedCounts(page: Page): Promise<Record<string, number>> {
  await page.getByTestId('catroom-breed-capsule').click();
  const entries = await page
    .locator('[data-testid^="catroom-breed-option-"]')
    .evaluateAll((els) => els.map((e) => [(e.getAttribute('data-testid') ?? '').replace('catroom-breed-option-', ''), Number(e.getAttribute('data-count'))] as const));
  await page.getByTestId('catroom-breed-capsule').click();
  return Object.fromEntries(entries);
}

test('爸爸貓屋：預設聚焦原選爸爸之品種；6 大品種；單品種 <= 5 隻顯示「房間 1/1」且無箭頭', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  const fatherId = (await page.getByTestId('hub-father-card').getAttribute('data-parent-id')) ?? '';
  await page.getByTestId('hub-father-card').click();
  await expect(page.getByTestId('screen-catroom')).toHaveAttribute('data-screen-id', 'SCR-ADOPT-02A');
  await expect(page.getByTestId('catroom-title')).toHaveCount(0);
  await expect(page.getByTestId('screen-catroom')).not.toContainText('貓屋');
  await expect(page.getByTestId('catroom-role-badge')).toHaveAttribute('data-role-badge', 'male');
  await expect(page.getByTestId('catroom-bg')).toBeVisible();
  // D1～D12：不再有常駐資訊卡與常駐確認鈕；進房時沒有 catroom-info，單擊房內貓才開中央檢視卡。
  await expect(page.getByTestId('catroom-info')).toHaveCount(0);
  await expect(page.getByTestId('catroom-confirm')).toHaveCount(0);
  await page.getByTestId(`catroom-avatar-${fatherId}`).click();
  // 進房預設聚焦原選爸爸（頭像與房內貓皆為選中態）
  await expect(page.getByTestId(`catroom-avatar-${fatherId}`)).toHaveAttribute('data-selected', 'true');
  await expect(page.getByTestId(`catroom-cat-${fatherId}`)).toHaveAttribute('data-selected', 'true');
  // 單擊房內貓：開中央檢視卡（資訊卡為該貓；「♡ 選這隻」與「取消選擇」）
  await page.getByTestId(`catroom-cat-${fatherId}`).click();
  await expect(page.getByTestId('catroom-info')).toHaveAttribute('data-parent-id', fatherId);
  await expect(page.getByTestId('catroom-info-role')).toContainText('♂ 爸爸候選');
  await expect(page.getByTestId('btn-focus-pick')).toBeVisible();
  await page.getByTestId('btn-focus-cancel').click();
  await expect(page.getByTestId('catroom-info')).toHaveCount(0);
  // 雙擊（以 dblclick 事件確定性派發）：選定並出現「就選牠當爸爸 →」
  await page.getByTestId(`catroom-cat-${fatherId}`).dispatchEvent('dblclick');
  await expect(page.getByTestId(`catroom-pick-check-${fatherId}`)).toBeVisible();
  await expect(page.getByTestId('catroom-confirm')).toHaveText('就選牠當爸爸 →');

  const counts = await breedCounts(page);
  expect(Object.keys(counts).sort()).toEqual([...BREED_IDS].sort());
  // 性別隔離：公貓總數＝品種隻數加總；正式資料每品種 <= 5 隻 → 房間 1/1、無箭頭
  for (const breedId of BREED_IDS) {
    expect(counts[breedId]).toBeLessThanOrEqual(5);
    await openBreed(page, breedId);
    await expect(page.getByTestId('catroom-page')).toHaveCount(0);
    await expect(page.getByTestId('catroom-dots')).toHaveCount(0);
    await expect(page.getByTestId('catroom-breed-label')).not.toContainText('隻');
    await expect(page.getByTestId('catroom-arrow-prev')).toHaveCount(0);
    await expect(page.getByTestId('catroom-arrow-next')).toHaveCount(0);
    expect(await roomCatIds(page)).toHaveLength(counts[breedId]!);
  }
  watch.assertClean();
});

test('爸爸貓屋：切換 2 個品種、房內與頭像雙向選取、光圈／愛心／Zzz、確認後 300ms 內更新中控台', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  const fatherBefore = (await page.getByTestId('hub-father-card').getAttribute('data-parent-id')) ?? '';
  const slotsBefore = await page.locator('[data-testid^="hub-slot-"][data-slot-kind="coat"]').count();
  await page.getByTestId('hub-father-card').click();
  const counts = await breedCounts(page);
  const current = await page.getByTestId('catroom-breed-capsule').getAttribute('data-breed-id');
  const others = BREED_IDS.filter((b) => b !== current && (counts[b] ?? 0) > 0);
  expect(others.length).toBeGreaterThanOrEqual(2);

  // 品種 A：切換後自動聚焦該房第 1 隻；點房內貓咪 → 頭像、光圈、愛心、資訊卡同步
  await openBreed(page, others[0]!);
  const roomA = await roomCatIds(page);
  await expect(page.getByTestId(`catroom-avatar-${roomA[0]}`)).toHaveAttribute('data-selected', 'true');
  // 光圈只在單擊開檢視卡（聚焦）時出現；進房或切品種時尚未聚焦
  await expect(page.getByTestId(`catroom-ring-${roomA[0]}`)).toHaveCount(0);
  // 窗邊軟墊（第 1 錨點）有貓 → 睡眠 Zzz
  await expect(page.getByTestId(`catroom-zzz-${roomA[0]}`)).toBeVisible();
  if (roomA.length > 1) {
    await page.getByTestId(`catroom-cat-${roomA[1]}`).click();
    await expect(page.getByTestId(`catroom-avatar-${roomA[1]}`)).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId(`catroom-avatar-${roomA[0]}`)).toHaveAttribute('data-selected', 'false');
    await expect(page.getByTestId(`catroom-ring-${roomA[1]}`)).toBeVisible();
    await expect(page.getByTestId(`catroom-ring-${roomA[0]}`)).toHaveCount(0);
    await expect(page.getByTestId('catroom-info')).toHaveAttribute('data-parent-id', roomA[1]!);
    await page.getByTestId('btn-focus-cancel').click();
    await expect(page.getByTestId('catroom-info')).toHaveCount(0);
  }

  // 品種 B：點底部頭像 → 房內貓咪、資訊卡同步
  await openBreed(page, others[1]!);
  const roomB = await roomCatIds(page);
  const targetB = roomB[roomB.length - 1]!;
  await page.getByTestId(`catroom-avatar-${targetB}`).click();
  await expect(page.getByTestId(`catroom-cat-${targetB}`)).toHaveAttribute('data-selected', 'true');
  // 單擊房內貓開中央檢視卡：光圈與資訊卡同步
  await page.getByTestId(`catroom-cat-${targetB}`).click();
  await expect(page.getByTestId(`catroom-ring-${targetB}`)).toBeVisible();
  await expect(page.getByTestId('catroom-info')).toHaveAttribute('data-parent-id', targetB);
  const nameB = await page.getByTestId(`catroom-cat-${targetB}`).getAttribute('aria-label');
  await expect(page.getByTestId('catroom-info-name')).toHaveText(nameB ?? '');

  // 「♡ 選這隻」→ 返回中控台，300ms 內爸爸卡、機率條與 5 格預覽同步更新
  await page.getByTestId('btn-focus-pick').click();
  await expect(page.getByTestId('hub-father-card')).toHaveAttribute('data-parent-id', targetB, { timeout: 300 });
  await expect(page.getByTestId('hub-father-card')).not.toHaveAttribute('data-parent-id', fatherBefore);
  await expect(page.getByTestId('prob-bar')).toBeVisible({ timeout: 300 });
  await expect(page.locator('[data-testid^="hub-slot-"][data-slot-kind="coat"]')).toHaveCount(slotsBefore, { timeout: 300 });
  await expect(page.getByTestId('hub-slot-0')).toBeVisible({ timeout: 300 });
  watch.assertClean();
});

test('媽媽貓屋：標題、媽媽候選；點返回鍵不變更原選媽媽', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  const motherBefore = (await page.getByTestId('hub-mother-card').getAttribute('data-parent-id')) ?? '';
  await page.getByTestId('hub-mother-card').click();
  await expect(page.getByTestId('screen-catroom')).toHaveAttribute('data-screen-id', 'SCR-ADOPT-02B');
  await expect(page.getByTestId('catroom-title')).toHaveCount(0);
  await expect(page.getByTestId('catroom-role-badge')).toHaveAttribute('data-role-badge', 'female');
  await expect(page.getByTestId('screen-catroom')).not.toContainText('媽媽貓屋');
  await expect(page.getByTestId(`catroom-avatar-${motherBefore}`)).toHaveAttribute('data-selected', 'true');
  await page.getByTestId(`catroom-cat-${motherBefore}`).click();
  await expect(page.getByTestId('catroom-info-role')).toContainText('♀ 媽媽候選');
  await page.getByTestId('btn-focus-cancel').click();
  await page.getByTestId(`catroom-cat-${motherBefore}`).dispatchEvent('dblclick');
  await expect(page.getByTestId('catroom-confirm')).toHaveText('就選牠當媽媽 →');
  // 先改選另一品種與另一隻貓，再返回：原選媽媽不變
  const current = await page.getByTestId('catroom-breed-capsule').getAttribute('data-breed-id');
  const counts = await breedCounts(page);
  const other = BREED_IDS.find((b) => b !== current && (counts[b] ?? 0) > 0)!;
  await openBreed(page, other);
  await page.getByTestId('catroom-back').click();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(page.getByTestId('hub-mother-card')).toHaveAttribute('data-parent-id', motherBefore);
  watch.assertClean();
});

test('多房間（mock 7 隻）：房間 1/2 ⇄ 2/2 箭頭切換與第 2 間房選貓同步（AC-02）', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page, '?vsCatRoomMock=ragdoll:7');
  await page.getByTestId('hub-father-card').click();
  await openBreed(page, 'ragdoll');
  await expect(page.getByTestId('catroom-breed-label')).not.toContainText('隻');
  await expect(page.getByTestId('catroom-dots').locator('[data-testid^="catroom-dot-"]')).toHaveCount(2);
  await expect(page.getByTestId('catroom-dot-0')).toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('catroom-dot-1')).toHaveAttribute('data-active', 'false');
  await expect(page.getByTestId('catroom-arrow-prev')).toHaveCount(1);
  await expect(page.getByTestId('catroom-arrow-prev')).toBeDisabled();
  await expect(page.getByTestId('catroom-arrow-next')).toBeEnabled();
  const room1 = await roomCatIds(page);
  expect(room1).toHaveLength(5);
  await expect(page.getByTestId(`catroom-avatar-${room1[0]}`)).toHaveAttribute('data-selected', 'true');

  await page.getByTestId('catroom-arrow-next').click();
  await expect(page.getByTestId('catroom-dot-1')).toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('catroom-arrow-next')).toBeDisabled();
  await expect(page.getByTestId('catroom-arrow-prev')).toBeEnabled();
  const room2 = await roomCatIds(page);
  expect(room2).toHaveLength(2);
  expect(room2.some((id) => room1.includes(id))).toBe(false);
  await expect(page.getByTestId(`catroom-avatar-${room2[0]}`)).toHaveAttribute('data-selected', 'true');
  // 第 2 間房：點房內第 2 隻 → 頭像與資訊卡同步
  await page.getByTestId(`catroom-cat-${room2[1]}`).click();
  await expect(page.getByTestId(`catroom-avatar-${room2[1]}`)).toHaveAttribute('data-selected', 'true');
  await expect(page.getByTestId('catroom-info')).toHaveAttribute('data-parent-id', room2[1]!);
  // mock 不是正式配對 →「♡ 選這隻」停用（不會把 mock 帶回中控台）；雙擊也不出現確認鈕
  await expect(page.getByTestId('btn-focus-pick')).toBeDisabled();
  await page.getByTestId('btn-focus-cancel').click();

  await page.getByTestId('catroom-arrow-prev').click();
  await expect(page.getByTestId('catroom-dot-0')).toHaveAttribute('data-active', 'true');
  expect(await roomCatIds(page)).toEqual(room1);
  await expect(page.getByTestId(`catroom-avatar-${room1[0]}`)).toHaveAttribute('data-selected', 'true');

  // 選中貓：光束、較高層級；未選中降透明度
  const sel = room1[0]!;
  const other = room1[1]!;
  await page.getByTestId(`catroom-cat-${sel}`).click();
  await expect(page.getByTestId(`catroom-beam-${sel}`)).toBeVisible();
  await expect(page.getByTestId(`catroom-beam-${other}`)).toHaveCount(0);
  const z = async (id: string) => Number(await page.getByTestId(`catroom-slot-${id}`).evaluate((e) => getComputedStyle(e).zIndex));
  expect(await z(sel)).toBeGreaterThan(await z(other));
  await expect(page.getByTestId(`catroom-slot-${other}`)).toHaveCSS('opacity', '1');
  await expect(page.getByTestId(`catroom-slot-${sel}`)).toHaveCSS('opacity', '1');
  await page.getByTestId('btn-focus-cancel').click();

  // 切換品種回到單房：無頁碼、無箭頭、無點點
  await openBreed(page, 'exotic');
  await expect(page.getByTestId('catroom-dots')).toHaveCount(0);
  await expect(page.getByTestId('catroom-arrow-next')).toHaveCount(0);
  await expect(page.getByTestId('catroom-arrow-prev')).toHaveCount(0);
  await expect(page.getByText(/房間 \d+\/\d+/)).toHaveCount(0);
  watch.assertClean();
});
