import type { PetCatCommand, PokePetCommand } from '@shinuan/contracts';

/**
 * 觸控區域（結構上等同 `packages/cat-rive-bridge/src/touch.ts` 的 `TouchRegion`；
 * L3 套件不得 import，故本地宣告，由測試以型別斷言對照）。
 */
export type TouchRegionId = 'head' | 'back' | 'tail';

/**
 * `TouchRegion → 指令` 純映射（契約 §5.3）：head→PetCat；back／tail→PokePet。
 * `nowMs` 由呼叫端傳入（契約 §7.3 第 2 點）。
 */
export function mapTouchToStimulus(region: TouchRegionId, nowMs: number): PetCatCommand | PokePetCommand {
  switch (region) {
    case 'head':
      return { type: 'PetCat', timestamp: nowMs };
    case 'back':
    case 'tail':
      return { type: 'PokePet', timestamp: nowMs };
  }
}
