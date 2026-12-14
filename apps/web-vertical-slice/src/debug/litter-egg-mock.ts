/**
 * E1 彩蛋 E2E 專用注入點（#202 AC-05）：僅在測試工具允許（開發版或 VITE_SHINUAN_TEST_TOOLS=1）時，
 * 依查詢參數 `vsEasterEgg=<calico|tortoiseshell>[:<小貓序號>]`（例 `calico:1`；序號預設 0）
 * 僅於「育兒房顯示用」的 KittenView 副本上標記 `genetics.easterEggs`；不修改流程狀態、不影響遺傳資料與正式遊戲規則。
 */
import type { KittenView } from '@shinuan/adoption-flow';

export const EASTER_EGG_MOCK_PARAM = 'vsEasterEgg';

export function parseEasterEggMock(search: string): { egg: 'rare_male_calico' | 'rare_male_tortoiseshell'; index: number } | null {
  const raw = new URLSearchParams(search).get(EASTER_EGG_MOCK_PARAM);
  if (raw === null) return null;
  const [kind, idx] = raw.split(':');
  const index = idx === undefined ? 0 : Number(idx);
  if (!Number.isInteger(index) || index < 0 || index > 4) return null;
  if (kind === 'calico') return { egg: 'rare_male_calico', index };
  if (kind === 'tortoiseshell') return { egg: 'rare_male_tortoiseshell', index };
  return null;
}

export function withEasterEggMock(kittens: readonly KittenView[], search: string, allowed: boolean): readonly KittenView[] {
  if (!allowed) return kittens;
  const spec = parseEasterEggMock(search);
  if (spec === null) return kittens;
  return kittens.map((v, i) => (i === spec.index ? { ...v, kitten: { ...v.kitten, genetics: { ...v.kitten.genetics, easterEggs: [spec.egg] } } } : v));
}
