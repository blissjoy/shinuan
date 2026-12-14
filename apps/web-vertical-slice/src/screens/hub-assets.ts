/**
 * SCR-ADOPT-01 配對中控台用之唯讀圖像資產（Vite `?url`；不複製、不修改 `assets/`，不建立 public/）。
 * 底圖 BG-01 以 `<img>` 絕對定位呈現（不寫 CSS `url(`）。
 */
import bgHubUrl from '../../../../assets/scene/backgrounds/room_bg__breeding_hub.png?url';
import icoMaleUrl from '../../../../assets/scene/adoption-icons/ico_04a_gender_male.png?url';
import icoFemaleUrl from '../../../../assets/scene/adoption-icons/ico_04b_gender_female.png?url';
import icoCheckUrl from '../../../../assets/scene/adoption-icons/ico_05_selected_check.png?url';
import icoPawUrl from '../../../../assets/scene/adoption-icons/ico_06_cat_paw.png?url';
import icoHeartUrl from '../../../../assets/scene/adoption-icons/ico_07_double_heart.png?url';
import icoSparkleUrl from '../../../../assets/scene/adoption-icons/ico_08_sparkle_stars.png?url';
import icoMysteryUrl from '../../../../assets/scene/adoption-icons/ico_09_mystery_question.png?url';

export const HUB_ASSETS = Object.freeze({
  background: bgHubUrl,
  genderMale: icoMaleUrl,
  genderFemale: icoFemaleUrl,
  selectedCheck: icoCheckUrl,
  catPaw: icoPawUrl,
  doubleHeart: icoHeartUrl,
  sparkleStars: icoSparkleUrl,
  mystery: icoMysteryUrl,
});
