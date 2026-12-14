/**
 * SCR-ADOPT-02A／02B 貓屋用之唯讀圖像資產（Vite `?url`；不複製、不修改 `assets/`，不寫 CSS `url(`）。
 * 路徑須與 `assets/scene/manifest.json` 及 `view-model/cat-room.ts` 的 `CAT_ROOM_ASSET_PATHS` 一致。
 */
import bgFatherUrl from '../../../../assets/scene/backgrounds/room_bg__father_room.png?url';
import bgMotherUrl from '../../../../assets/scene/backgrounds/room_bg__mother_room.png?url';
import icoBackUrl from '../../../../assets/scene/adoption-icons/ico_01_back_arrow.png?url';
import icoChevronUrl from '../../../../assets/scene/adoption-icons/ico_02_room_chevron_left.png?url';
import icoDropdownUrl from '../../../../assets/scene/adoption-icons/ico_03_breed_dropdown.png?url';
import icoMaleUrl from '../../../../assets/scene/adoption-icons/ico_04a_gender_male.png?url';
import icoFemaleUrl from '../../../../assets/scene/adoption-icons/ico_04b_gender_female.png?url';
import icoPawUrl from '../../../../assets/scene/adoption-icons/ico_06_cat_paw.png?url';
import icoHeartUrl from '../../../../assets/scene/adoption-icons/ico_07_double_heart.png?url';
import vfxZzzUrl from '../../../../assets/scene/adoption-icons/vfx_02_sleep_zzz.png?url';

export const CAT_ROOM_ASSETS = Object.freeze({
  backgroundFather: bgFatherUrl,
  backgroundMother: bgMotherUrl,
  back: icoBackUrl,
  chevron: icoChevronUrl,
  breedDropdown: icoDropdownUrl,
  genderMale: icoMaleUrl,
  genderFemale: icoFemaleUrl,
  paw: icoPawUrl,
  doubleHeart: icoHeartUrl,
  sleepZzz: vfxZzzUrl,
});
