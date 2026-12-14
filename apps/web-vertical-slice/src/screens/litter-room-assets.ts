/**
 * SCR-ADOPT-03 暖暖育兒房與 MOD-ADOPT-04 命名彈窗用之唯讀圖像資產（Vite `?url`；不複製、不修改 `assets/`，不寫 CSS `url(`）。
 * 路徑須與 `assets/scene/manifest.json` 及 `view-model/litter-room.ts` 的 `LITTER_ROOM_ASSET_PATHS` 一致。
 */
import bgLitterUrl from '../../../../assets/scene/backgrounds/room_bg__litter_room.png?url';
import icoBackUrl from '../../../../assets/scene/adoption-icons/ico_01_back_arrow.png?url';
import icoMaleUrl from '../../../../assets/scene/adoption-icons/ico_04a_gender_male.png?url';
import icoFemaleUrl from '../../../../assets/scene/adoption-icons/ico_04b_gender_female.png?url';
import icoPawUrl from '../../../../assets/scene/adoption-icons/ico_06_cat_paw.png?url';
import icoHeartUrl from '../../../../assets/scene/adoption-icons/ico_07_double_heart.png?url';
import icoSparkleUrl from '../../../../assets/scene/adoption-icons/ico_08_sparkle_stars.png?url';
import icoCrownUrl from '../../../../assets/scene/adoption-icons/ico_10_easter_egg_crown.png?url';
import icoDiceUrl from '../../../../assets/scene/adoption-icons/ico_11_random_dice.png?url';
import vfxZzzUrl from '../../../../assets/scene/adoption-icons/vfx_02_sleep_zzz.png?url';

export const LITTER_ROOM_ASSETS = Object.freeze({
  background: bgLitterUrl,
  back: icoBackUrl,
  genderMale: icoMaleUrl,
  genderFemale: icoFemaleUrl,
  paw: icoPawUrl,
  doubleHeart: icoHeartUrl,
  sparkleStars: icoSparkleUrl,
  easterEggCrown: icoCrownUrl,
  randomDice: icoDiceUrl,
  sleepZzz: vfxZzzUrl,
});
