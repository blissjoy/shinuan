/**
 * 貓屋多房間 E2E 專用注入點（#201 AC-02）：僅在測試工具允許（開發版或 VITE_SHINUAN_TEST_TOOLS=1）時，
 * 依查詢參數 `vsCatRoomMock=<breedId>:<每性別總隻數>`（例 `ragdoll:7`）複製該品種既有父母為額外 mock，
 * 補足至指定隻數（公、母各自補足）。正式建置不啟用；不修改正式 42 隻資料來源，也不影響遺傳資料。
 * mock 的 parentId 以 `mock-` 開頭，且不在 pairs 清單內（貓屋確認鈕停用），僅供瀏覽與選取驗證。
 */
import type { ParentView } from '@shinuan/adoption-flow';

export const CAT_ROOM_MOCK_PARAM = 'vsCatRoomMock';

export function parseCatRoomMock(search: string): { breedId: string; total: number } | null {
  const raw = new URLSearchParams(search).get(CAT_ROOM_MOCK_PARAM);
  if (raw === null) return null;
  const [breedId, n] = raw.split(':');
  const total = Number(n);
  if (breedId === undefined || breedId === '' || !Number.isInteger(total) || total < 1 || total > 30) return null;
  return { breedId, total };
}

export function withCatRoomMock(views: readonly ParentView[] | undefined, search: string, allowed: boolean): readonly ParentView[] | undefined {
  if (!allowed || views === undefined) return views;
  const spec = parseCatRoomMock(search);
  if (spec === null) return views;
  const extra: ParentView[] = [];
  for (const gender of ['male', 'female'] as const) {
    const real = views.filter((v) => v.parent.breedId === spec.breedId && v.parent.gender === gender);
    const template = real[0];
    if (template === undefined) continue;
    for (let i = real.length + 1; i <= spec.total; i += 1) {
      extra.push({ ...template, parent: { ...template.parent, parentId: `mock-${gender}-${spec.breedId}-${i}`, name: `測試${gender === 'male' ? '公' : '母'}貓${i}` } });
    }
  }
  return [...views, ...extra];
}
