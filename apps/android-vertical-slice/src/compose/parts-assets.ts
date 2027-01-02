/**
 * React Native 專屬：以 Metro 靜態 `require` 列出合成母片（`assets/cats/exotic_flat_face/*.png` 、`shared_variants`、`poses`、`limb_masks` / `pattern_masks`，唯讀不複製），
 * 並以 `Image.resolveAssetSource` + `fetch` 取得位元組。Metro 要求 `require` 為字面常數，故以對照表列出。
 * 各目錄圖層名稱不得重複（鍵為檔名）。排除 `ANCHOR_01_master_grayscale_cat.png`（非合成器圖層，避免多打包大圖）與各目錄的 `manifest.json`。
 *
 * 注意：需 `metro.config.js` 加入 assets 之 watchFolders 與 `assetExts`（子任務 C）。
 * 風險：release 包的資產 URI 可能為 drawable 資源名而非 http／file URI，`fetch` 不一定可讀（待實機驗證）。
 *
 * 本檔 import react-native，不可在 Node 單元測試載入；其餘合成程式碼不依賴本檔。
 */
import { AssetRegistry, Image, NativeModules } from 'react-native';
import { clearOwnImages, createRnComposeCodec, createRnComposeNative, readOwnImage, removeOwnImage } from '../native/png-codec-rn';
import { createUxKeyValueStorage } from '../platform/session-store';
import { configureComposeEnv } from './compose-service';
import { sidePartAssets } from './side-part-assets';
import { createStartupSlotCleanup } from './slot-cache-cleanup';
import { StageCacheStore, createAssetTag } from './stage-cache-store';

// tsconfig 為 `types: []`；Hermes 內建全域 atob（D8 release 讀 drawable／raw 位元組用）。
declare const atob: (data: string) => string;

const DIR = '../../../../assets/cats/{exotic_flat_face,shared_variants,poses,limb_masks,pattern_masks}/';

/** 檔名（含 `.png`）→ Metro 資產編號。 */
export const PART_ASSETS: Readonly<Record<string, number>> = Object.freeze({
  'head__flat_face__linework.png': require('../../../../assets/cats/exotic_flat_face/head__flat_face__linework.png'),
  'head__flat_face__mask_colorpoint.png': require('../../../../assets/cats/exotic_flat_face/head__flat_face__mask_colorpoint.png'),
  'head__flat_face__mask_tabby_mackerel.png': require('../../../../assets/cats/exotic_flat_face/head__flat_face__mask_tabby_mackerel.png'),
  'head__flat_face__mask_bicolor_tuxedo.png': require('../../../../assets/cats/exotic_flat_face/head__flat_face__mask_bicolor_tuxedo.png'),
  'head__flat_face__mask_calico_patch_a.png': require('../../../../assets/cats/exotic_flat_face/head__flat_face__mask_calico_patch_a.png'),
  'head__flat_face__mask_calico_patch_b.png': require('../../../../assets/cats/exotic_flat_face/head__flat_face__mask_calico_patch_b.png'),
  'head__flat_face__mask_starry_rare.png': require('../../../../assets/cats/exotic_flat_face/head__flat_face__mask_starry_rare.png'),
  'head__flat_face__fur_base.png': require('../../../../assets/cats/exotic_flat_face/head__flat_face__fur_base.png'),
  'eye_socket_L__big_round__linework.png': require('../../../../assets/cats/exotic_flat_face/eye_socket_L__big_round__linework.png'),
  'eye_socket_R__big_round__linework.png': require('../../../../assets/cats/exotic_flat_face/eye_socket_R__big_round__linework.png'),
  'eye_iris__standard__base.png': require('../../../../assets/cats/exotic_flat_face/eye_iris__standard__base.png'),
  'eye_iris__standard__pupil_highlight.png': require('../../../../assets/cats/exotic_flat_face/eye_iris__standard__pupil_highlight.png'),
  'nose__standard__base.png': require('../../../../assets/cats/exotic_flat_face/nose__standard__base.png'),
  'nose__standard__linework.png': require('../../../../assets/cats/exotic_flat_face/nose__standard__linework.png'),
  'mouth_expr__smile__linework.png': require('../../../../assets/cats/exotic_flat_face/mouth_expr__smile__linework.png'),
  'mouth_expr__blep_tongue__linework.png': require('../../../../assets/cats/exotic_flat_face/mouth_expr__blep_tongue__linework.png'),
  'mouth_expr__eat_open__linework.png': require('../../../../assets/cats/exotic_flat_face/mouth_expr__eat_open__linework.png'),
  'mouth_expr__grumpy_frown__linework.png': require('../../../../assets/cats/exotic_flat_face/mouth_expr__grumpy_frown__linework.png'),
  'whiskers__standard__linework.png': require('../../../../assets/cats/exotic_flat_face/whiskers__standard__linework.png'),
  'paw_pad__standard__base.png': require('../../../../assets/cats/exotic_flat_face/paw_pad__standard__base.png'),
  'paw_pad__standard__mottle_mask.png': require('../../../../assets/cats/exotic_flat_face/paw_pad__standard__mottle_mask.png'),
  'ear_L__small_round__linework.png': require('../../../../assets/cats/exotic_flat_face/ear_L__small_round__linework.png'),
  'ear_R__small_round__linework.png': require('../../../../assets/cats/exotic_flat_face/ear_R__small_round__linework.png'),
  'ear_L__small_round__fur_base.png': require('../../../../assets/cats/exotic_flat_face/ear_L__small_round__fur_base.png'),
  'ear_R__small_round__fur_base.png': require('../../../../assets/cats/exotic_flat_face/ear_R__small_round__fur_base.png'),
  'eyelid_expr__neutral__linework.png': require('../../../../assets/cats/exotic_flat_face/eyelid_expr__neutral__linework.png'),
  'eyelid_expr__happy_squint__linework.png': require('../../../../assets/cats/exotic_flat_face/eyelid_expr__happy_squint__linework.png'),
  'eyelid_expr__sleep_closed__linework.png': require('../../../../assets/cats/exotic_flat_face/eyelid_expr__sleep_closed__linework.png'),
  'eyelid_expr__angry_brow__linework.png': require('../../../../assets/cats/exotic_flat_face/eyelid_expr__angry_brow__linework.png'),
  'eyelid_expr__sad_droopy__linework.png': require('../../../../assets/cats/exotic_flat_face/eyelid_expr__sad_droopy__linework.png'),
  'body_torso__chubby__linework.png': require('../../../../assets/cats/exotic_flat_face/body_torso__chubby__linework.png'),
  'body_torso__chubby__fur_base.png': require('../../../../assets/cats/exotic_flat_face/body_torso__chubby__fur_base.png'),
  'body_torso__chubby__mask_tabby_mackerel.png': require('../../../../assets/cats/exotic_flat_face/body_torso__chubby__mask_tabby_mackerel.png'),
  'body_torso__chubby__mask_bicolor_tuxedo.png': require('../../../../assets/cats/exotic_flat_face/body_torso__chubby__mask_bicolor_tuxedo.png'),
  'body_torso__chubby__mask_calico_patch_a.png': require('../../../../assets/cats/exotic_flat_face/body_torso__chubby__mask_calico_patch_a.png'),
  'body_torso__chubby__mask_calico_patch_b.png': require('../../../../assets/cats/exotic_flat_face/body_torso__chubby__mask_calico_patch_b.png'),
  'body_torso__chubby__mask_starry_rare.png': require('../../../../assets/cats/exotic_flat_face/body_torso__chubby__mask_starry_rare.png'),
  'arm_L__standard__linework.png': require('../../../../assets/cats/exotic_flat_face/arm_L__standard__linework.png'),
  'arm_R__standard__linework.png': require('../../../../assets/cats/exotic_flat_face/arm_R__standard__linework.png'),
  'arm_L__standard__fur_base.png': require('../../../../assets/cats/exotic_flat_face/arm_L__standard__fur_base.png'),
  'arm_R__standard__fur_base.png': require('../../../../assets/cats/exotic_flat_face/arm_R__standard__fur_base.png'),
  'tail__short_bobtail__linework.png': require('../../../../assets/cats/exotic_flat_face/tail__short_bobtail__linework.png'),
  'tail__short_bobtail__fur_base.png': require('../../../../assets/cats/exotic_flat_face/tail__short_bobtail__fur_base.png'),
  'chest_ruff__fluffy__linework.png': require('../../../../assets/cats/exotic_flat_face/chest_ruff__fluffy__linework.png'),
  'chest_ruff__fluffy__fur_base.png': require('../../../../assets/cats/exotic_flat_face/chest_ruff__fluffy__fur_base.png'),
  'leg_L__standard__linework.png': require('../../../../assets/cats/exotic_flat_face/leg_L__standard__linework.png'),
  'leg_L__standard__fur_base.png': require('../../../../assets/cats/exotic_flat_face/leg_L__standard__fur_base.png'),
  'leg_R__standard__linework.png': require('../../../../assets/cats/exotic_flat_face/leg_R__standard__linework.png'),
  'leg_R__standard__fur_base.png': require('../../../../assets/cats/exotic_flat_face/leg_R__standard__fur_base.png'),
  // B 組 shared_variants（47 張非遮罩零件；#209，Metro 要求 require 為字面常數）
  'arm_L__short_legs__fur_base.png': require('../../../../assets/cats/shared_variants/arm_L__short_legs__fur_base.png'),
  'arm_L__short_legs__linework.png': require('../../../../assets/cats/shared_variants/arm_L__short_legs__linework.png'),
  'arm_R__short_legs__fur_base.png': require('../../../../assets/cats/shared_variants/arm_R__short_legs__fur_base.png'),
  'arm_R__short_legs__linework.png': require('../../../../assets/cats/shared_variants/arm_R__short_legs__linework.png'),
  'body_torso__giant_fluffy__fur_base.png': require('../../../../assets/cats/shared_variants/body_torso__giant_fluffy__fur_base.png'),
  'body_torso__giant_fluffy__linework.png': require('../../../../assets/cats/shared_variants/body_torso__giant_fluffy__linework.png'),
  'body_torso__large_fluffy__fur_base.png': require('../../../../assets/cats/shared_variants/body_torso__large_fluffy__fur_base.png'),
  'body_torso__large_fluffy__linework.png': require('../../../../assets/cats/shared_variants/body_torso__large_fluffy__linework.png'),
  'body_torso__normal__fur_base.png': require('../../../../assets/cats/shared_variants/body_torso__normal__fur_base.png'),
  'body_torso__normal__linework.png': require('../../../../assets/cats/shared_variants/body_torso__normal__linework.png'),
  'body_torso__short_legs__fur_base.png': require('../../../../assets/cats/shared_variants/body_torso__short_legs__fur_base.png'),
  'body_torso__short_legs__linework.png': require('../../../../assets/cats/shared_variants/body_torso__short_legs__linework.png'),
  'ear_L__folded_tip__fur_base.png': require('../../../../assets/cats/shared_variants/ear_L__folded_tip__fur_base.png'),
  'ear_L__folded_tip__linework.png': require('../../../../assets/cats/shared_variants/ear_L__folded_tip__linework.png'),
  'ear_L__pointed_medium__fur_base.png': require('../../../../assets/cats/shared_variants/ear_L__pointed_medium__fur_base.png'),
  'ear_L__pointed_medium__linework.png': require('../../../../assets/cats/shared_variants/ear_L__pointed_medium__linework.png'),
  'ear_L__tufted_large__fur_base.png': require('../../../../assets/cats/shared_variants/ear_L__tufted_large__fur_base.png'),
  'ear_L__tufted_large__linework.png': require('../../../../assets/cats/shared_variants/ear_L__tufted_large__linework.png'),
  'ear_R__folded_tip__fur_base.png': require('../../../../assets/cats/shared_variants/ear_R__folded_tip__fur_base.png'),
  'ear_R__folded_tip__linework.png': require('../../../../assets/cats/shared_variants/ear_R__folded_tip__linework.png'),
  'ear_R__pointed_medium__fur_base.png': require('../../../../assets/cats/shared_variants/ear_R__pointed_medium__fur_base.png'),
  'ear_R__pointed_medium__linework.png': require('../../../../assets/cats/shared_variants/ear_R__pointed_medium__linework.png'),
  'ear_R__tufted_large__fur_base.png': require('../../../../assets/cats/shared_variants/ear_R__tufted_large__fur_base.png'),
  'ear_R__tufted_large__linework.png': require('../../../../assets/cats/shared_variants/ear_R__tufted_large__linework.png'),
  'eye_socket_L__almond__linework.png': require('../../../../assets/cats/shared_variants/eye_socket_L__almond__linework.png'),
  'eye_socket_L__droopy_cute__linework.png': require('../../../../assets/cats/shared_variants/eye_socket_L__droopy_cute__linework.png'),
  'eye_socket_R__almond__linework.png': require('../../../../assets/cats/shared_variants/eye_socket_R__almond__linework.png'),
  'eye_socket_R__droopy_cute__linework.png': require('../../../../assets/cats/shared_variants/eye_socket_R__droopy_cute__linework.png'),
  'eyelid_expr__sleepy_half__linework.png': require('../../../../assets/cats/shared_variants/eyelid_expr__sleepy_half__linework.png'),
  'head__chubby_round__fur_base.png': require('../../../../assets/cats/shared_variants/head__chubby_round__fur_base.png'),
  'head__chubby_round__linework.png': require('../../../../assets/cats/shared_variants/head__chubby_round__linework.png'),
  'head__square_muzzle__fur_base.png': require('../../../../assets/cats/shared_variants/head__square_muzzle__fur_base.png'),
  'head__square_muzzle__linework.png': require('../../../../assets/cats/shared_variants/head__square_muzzle__linework.png'),
  'head__standard_round__fur_base.png': require('../../../../assets/cats/shared_variants/head__standard_round__fur_base.png'),
  'head__standard_round__linework.png': require('../../../../assets/cats/shared_variants/head__standard_round__linework.png'),
  'leg_L__short_legs__fur_base.png': require('../../../../assets/cats/shared_variants/leg_L__short_legs__fur_base.png'),
  'leg_L__short_legs__linework.png': require('../../../../assets/cats/shared_variants/leg_L__short_legs__linework.png'),
  'leg_R__short_legs__fur_base.png': require('../../../../assets/cats/shared_variants/leg_R__short_legs__fur_base.png'),
  'leg_R__short_legs__linework.png': require('../../../../assets/cats/shared_variants/leg_R__short_legs__linework.png'),
  'mouth_expr__hiss_angry__linework.png': require('../../../../assets/cats/shared_variants/mouth_expr__hiss_angry__linework.png'),
  'mouth_expr__yawn__linework.png': require('../../../../assets/cats/shared_variants/mouth_expr__yawn__linework.png'),
  'tail__fluffy_plume__fur_base.png': require('../../../../assets/cats/shared_variants/tail__fluffy_plume__fur_base.png'),
  'tail__fluffy_plume__linework.png': require('../../../../assets/cats/shared_variants/tail__fluffy_plume__linework.png'),
  'tail__kinked_kirin__fur_base.png': require('../../../../assets/cats/shared_variants/tail__kinked_kirin__fur_base.png'),
  'tail__kinked_kirin__linework.png': require('../../../../assets/cats/shared_variants/tail__kinked_kirin__linework.png'),
  'tail__long_straight__fur_base.png': require('../../../../assets/cats/shared_variants/tail__long_straight__fur_base.png'),
  'tail__long_straight__linework.png': require('../../../../assets/cats/shared_variants/tail__long_straight__linework.png'),
  // batch-06 花色遮罩（38 張；#213，頭型 18 ＋ 體型 20）
  'head__standard_round__mask_colorpoint.png': require('../../../../assets/cats/shared_variants/head__standard_round__mask_colorpoint.png'),
  'head__standard_round__mask_tabby_mackerel.png': require('../../../../assets/cats/shared_variants/head__standard_round__mask_tabby_mackerel.png'),
  'head__standard_round__mask_bicolor_tuxedo.png': require('../../../../assets/cats/shared_variants/head__standard_round__mask_bicolor_tuxedo.png'),
  'head__standard_round__mask_calico_patch_a.png': require('../../../../assets/cats/shared_variants/head__standard_round__mask_calico_patch_a.png'),
  'head__standard_round__mask_calico_patch_b.png': require('../../../../assets/cats/shared_variants/head__standard_round__mask_calico_patch_b.png'),
  'head__standard_round__mask_starry_rare.png': require('../../../../assets/cats/shared_variants/head__standard_round__mask_starry_rare.png'),
  'head__chubby_round__mask_colorpoint.png': require('../../../../assets/cats/shared_variants/head__chubby_round__mask_colorpoint.png'),
  'head__chubby_round__mask_tabby_mackerel.png': require('../../../../assets/cats/shared_variants/head__chubby_round__mask_tabby_mackerel.png'),
  'head__chubby_round__mask_bicolor_tuxedo.png': require('../../../../assets/cats/shared_variants/head__chubby_round__mask_bicolor_tuxedo.png'),
  'head__chubby_round__mask_calico_patch_a.png': require('../../../../assets/cats/shared_variants/head__chubby_round__mask_calico_patch_a.png'),
  'head__chubby_round__mask_calico_patch_b.png': require('../../../../assets/cats/shared_variants/head__chubby_round__mask_calico_patch_b.png'),
  'head__chubby_round__mask_starry_rare.png': require('../../../../assets/cats/shared_variants/head__chubby_round__mask_starry_rare.png'),
  'head__square_muzzle__mask_colorpoint.png': require('../../../../assets/cats/shared_variants/head__square_muzzle__mask_colorpoint.png'),
  'head__square_muzzle__mask_tabby_mackerel.png': require('../../../../assets/cats/shared_variants/head__square_muzzle__mask_tabby_mackerel.png'),
  'head__square_muzzle__mask_bicolor_tuxedo.png': require('../../../../assets/cats/shared_variants/head__square_muzzle__mask_bicolor_tuxedo.png'),
  'head__square_muzzle__mask_calico_patch_a.png': require('../../../../assets/cats/shared_variants/head__square_muzzle__mask_calico_patch_a.png'),
  'head__square_muzzle__mask_calico_patch_b.png': require('../../../../assets/cats/shared_variants/head__square_muzzle__mask_calico_patch_b.png'),
  'head__square_muzzle__mask_starry_rare.png': require('../../../../assets/cats/shared_variants/head__square_muzzle__mask_starry_rare.png'),
  'body_torso__normal__mask_tabby_mackerel.png': require('../../../../assets/cats/shared_variants/body_torso__normal__mask_tabby_mackerel.png'),
  'body_torso__normal__mask_bicolor_tuxedo.png': require('../../../../assets/cats/shared_variants/body_torso__normal__mask_bicolor_tuxedo.png'),
  'body_torso__normal__mask_calico_patch_a.png': require('../../../../assets/cats/shared_variants/body_torso__normal__mask_calico_patch_a.png'),
  'body_torso__normal__mask_calico_patch_b.png': require('../../../../assets/cats/shared_variants/body_torso__normal__mask_calico_patch_b.png'),
  'body_torso__normal__mask_starry_rare.png': require('../../../../assets/cats/shared_variants/body_torso__normal__mask_starry_rare.png'),
  'body_torso__short_legs__mask_tabby_mackerel.png': require('../../../../assets/cats/shared_variants/body_torso__short_legs__mask_tabby_mackerel.png'),
  'body_torso__short_legs__mask_bicolor_tuxedo.png': require('../../../../assets/cats/shared_variants/body_torso__short_legs__mask_bicolor_tuxedo.png'),
  'body_torso__short_legs__mask_calico_patch_a.png': require('../../../../assets/cats/shared_variants/body_torso__short_legs__mask_calico_patch_a.png'),
  'body_torso__short_legs__mask_calico_patch_b.png': require('../../../../assets/cats/shared_variants/body_torso__short_legs__mask_calico_patch_b.png'),
  'body_torso__short_legs__mask_starry_rare.png': require('../../../../assets/cats/shared_variants/body_torso__short_legs__mask_starry_rare.png'),
  'body_torso__large_fluffy__mask_tabby_mackerel.png': require('../../../../assets/cats/shared_variants/body_torso__large_fluffy__mask_tabby_mackerel.png'),
  'body_torso__large_fluffy__mask_bicolor_tuxedo.png': require('../../../../assets/cats/shared_variants/body_torso__large_fluffy__mask_bicolor_tuxedo.png'),
  'body_torso__large_fluffy__mask_calico_patch_a.png': require('../../../../assets/cats/shared_variants/body_torso__large_fluffy__mask_calico_patch_a.png'),
  'body_torso__large_fluffy__mask_calico_patch_b.png': require('../../../../assets/cats/shared_variants/body_torso__large_fluffy__mask_calico_patch_b.png'),
  'body_torso__large_fluffy__mask_starry_rare.png': require('../../../../assets/cats/shared_variants/body_torso__large_fluffy__mask_starry_rare.png'),
  'body_torso__giant_fluffy__mask_tabby_mackerel.png': require('../../../../assets/cats/shared_variants/body_torso__giant_fluffy__mask_tabby_mackerel.png'),
  'body_torso__giant_fluffy__mask_bicolor_tuxedo.png': require('../../../../assets/cats/shared_variants/body_torso__giant_fluffy__mask_bicolor_tuxedo.png'),
  'body_torso__giant_fluffy__mask_calico_patch_a.png': require('../../../../assets/cats/shared_variants/body_torso__giant_fluffy__mask_calico_patch_a.png'),
  'body_torso__giant_fluffy__mask_calico_patch_b.png': require('../../../../assets/cats/shared_variants/body_torso__giant_fluffy__mask_calico_patch_b.png'),
  'body_torso__giant_fluffy__mask_starry_rare.png': require('../../../../assets/cats/shared_variants/body_torso__giant_fluffy__mask_starry_rare.png'),
  // 專用姿勢母片（70 張；SHINUAN-C-POSE-01／#252＋#262，assets/cats/poses：7 姿勢＋3 理毛 × fur_base＋linework＋5 花色遮罩）
  'body_torso__pose_sleep_curl__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_sleep_curl__fur_base.png'),
  'body_torso__pose_sleep_curl__linework.png': require('../../../../assets/cats/poses/body_torso__pose_sleep_curl__linework.png'),
  'body_torso__pose_sleep_curl__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_sleep_curl__mask_tabby_mackerel.png'),
  'body_torso__pose_sleep_curl__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_sleep_curl__mask_bicolor_tuxedo.png'),
  'body_torso__pose_sleep_curl__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_sleep_curl__mask_calico_patch_a.png'),
  'body_torso__pose_sleep_curl__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_sleep_curl__mask_calico_patch_b.png'),
  'body_torso__pose_sleep_curl__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_sleep_curl__mask_starry_rare.png'),
  'body_torso__pose_jump_leap__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_jump_leap__fur_base.png'),
  'body_torso__pose_jump_leap__linework.png': require('../../../../assets/cats/poses/body_torso__pose_jump_leap__linework.png'),
  'body_torso__pose_jump_leap__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_jump_leap__mask_tabby_mackerel.png'),
  'body_torso__pose_jump_leap__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_jump_leap__mask_bicolor_tuxedo.png'),
  'body_torso__pose_jump_leap__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_jump_leap__mask_calico_patch_a.png'),
  'body_torso__pose_jump_leap__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_jump_leap__mask_calico_patch_b.png'),
  'body_torso__pose_jump_leap__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_jump_leap__mask_starry_rare.png'),
  'body_torso__pose_belly_roll__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_belly_roll__fur_base.png'),
  'body_torso__pose_belly_roll__linework.png': require('../../../../assets/cats/poses/body_torso__pose_belly_roll__linework.png'),
  'body_torso__pose_belly_roll__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_belly_roll__mask_tabby_mackerel.png'),
  'body_torso__pose_belly_roll__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_belly_roll__mask_bicolor_tuxedo.png'),
  'body_torso__pose_belly_roll__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_belly_roll__mask_calico_patch_a.png'),
  'body_torso__pose_belly_roll__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_belly_roll__mask_calico_patch_b.png'),
  'body_torso__pose_belly_roll__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_belly_roll__mask_starry_rare.png'),
  'body_torso__pose_loaf__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_loaf__fur_base.png'),
  'body_torso__pose_loaf__linework.png': require('../../../../assets/cats/poses/body_torso__pose_loaf__linework.png'),
  'body_torso__pose_loaf__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_loaf__mask_tabby_mackerel.png'),
  'body_torso__pose_loaf__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_loaf__mask_bicolor_tuxedo.png'),
  'body_torso__pose_loaf__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_loaf__mask_calico_patch_a.png'),
  'body_torso__pose_loaf__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_loaf__mask_calico_patch_b.png'),
  'body_torso__pose_loaf__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_loaf__mask_starry_rare.png'),
  'body_torso__pose_play__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_play__fur_base.png'),
  'body_torso__pose_play__linework.png': require('../../../../assets/cats/poses/body_torso__pose_play__linework.png'),
  'body_torso__pose_play__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_play__mask_tabby_mackerel.png'),
  'body_torso__pose_play__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_play__mask_bicolor_tuxedo.png'),
  'body_torso__pose_play__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_play__mask_calico_patch_a.png'),
  'body_torso__pose_play__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_play__mask_calico_patch_b.png'),
  'body_torso__pose_play__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_play__mask_starry_rare.png'),
  'body_torso__pose_side_sleep__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_side_sleep__fur_base.png'),
  'body_torso__pose_side_sleep__linework.png': require('../../../../assets/cats/poses/body_torso__pose_side_sleep__linework.png'),
  'body_torso__pose_side_sleep__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_side_sleep__mask_tabby_mackerel.png'),
  'body_torso__pose_side_sleep__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_side_sleep__mask_bicolor_tuxedo.png'),
  'body_torso__pose_side_sleep__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_side_sleep__mask_calico_patch_a.png'),
  'body_torso__pose_side_sleep__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_side_sleep__mask_calico_patch_b.png'),
  'body_torso__pose_side_sleep__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_side_sleep__mask_starry_rare.png'),
  // #316 側面走路 8 張（side_crouch／turn_15／turn_34／turn_profile × fur_base＋linework）
  'body_torso__pose_side_crouch__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_side_crouch__fur_base.png'),
  'body_torso__pose_side_crouch__linework.png': require('../../../../assets/cats/poses/body_torso__pose_side_crouch__linework.png'),
  'body_torso__pose_turn_15__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_turn_15__fur_base.png'),
  'body_torso__pose_turn_15__linework.png': require('../../../../assets/cats/poses/body_torso__pose_turn_15__linework.png'),
  'body_torso__pose_turn_34__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_turn_34__fur_base.png'),
  'body_torso__pose_turn_34__linework.png': require('../../../../assets/cats/poses/body_torso__pose_turn_34__linework.png'),
  'body_torso__pose_turn_profile__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_turn_profile__fur_base.png'),
  'body_torso__pose_turn_profile__linework.png': require('../../../../assets/cats/poses/body_torso__pose_turn_profile__linework.png'),
  // #314 側面走路階段 2 花色遮罩 20 張（turn_34／turn_profile／side_crouch／turn_15 × 5 花色）
  'body_torso__pose_turn_34__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_turn_34__mask_tabby_mackerel.png'),
  'body_torso__pose_turn_34__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_turn_34__mask_bicolor_tuxedo.png'),
  'body_torso__pose_turn_34__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_turn_34__mask_calico_patch_a.png'),
  'body_torso__pose_turn_34__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_turn_34__mask_calico_patch_b.png'),
  'body_torso__pose_turn_34__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_turn_34__mask_starry_rare.png'),
  'body_torso__pose_turn_profile__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_turn_profile__mask_tabby_mackerel.png'),
  'body_torso__pose_turn_profile__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_turn_profile__mask_bicolor_tuxedo.png'),
  'body_torso__pose_turn_profile__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_turn_profile__mask_calico_patch_a.png'),
  'body_torso__pose_turn_profile__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_turn_profile__mask_calico_patch_b.png'),
  'body_torso__pose_turn_profile__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_turn_profile__mask_starry_rare.png'),
  'body_torso__pose_side_crouch__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_side_crouch__mask_tabby_mackerel.png'),
  'body_torso__pose_side_crouch__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_side_crouch__mask_bicolor_tuxedo.png'),
  'body_torso__pose_side_crouch__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_side_crouch__mask_calico_patch_a.png'),
  'body_torso__pose_side_crouch__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_side_crouch__mask_calico_patch_b.png'),
  'body_torso__pose_side_crouch__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_side_crouch__mask_starry_rare.png'),
  'body_torso__pose_turn_15__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_turn_15__mask_tabby_mackerel.png'),
  'body_torso__pose_turn_15__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_turn_15__mask_bicolor_tuxedo.png'),
  'body_torso__pose_turn_15__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_turn_15__mask_calico_patch_a.png'),
  'body_torso__pose_turn_15__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_turn_15__mask_calico_patch_b.png'),
  'body_torso__pose_turn_15__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_turn_15__mask_starry_rare.png'),
  'body_torso__pose_stretch__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_stretch__fur_base.png'),
  'body_torso__pose_stretch__linework.png': require('../../../../assets/cats/poses/body_torso__pose_stretch__linework.png'),
  'body_torso__pose_stretch__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_stretch__mask_tabby_mackerel.png'),
  'body_torso__pose_stretch__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_stretch__mask_bicolor_tuxedo.png'),
  'body_torso__pose_stretch__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_stretch__mask_calico_patch_a.png'),
  'body_torso__pose_stretch__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_stretch__mask_calico_patch_b.png'),
  'body_torso__pose_stretch__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_stretch__mask_starry_rare.png'),
  'body_torso__pose_groom_face__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_groom_face__fur_base.png'),
  'body_torso__pose_groom_face__linework.png': require('../../../../assets/cats/poses/body_torso__pose_groom_face__linework.png'),
  'body_torso__pose_groom_face__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_groom_face__mask_tabby_mackerel.png'),
  'body_torso__pose_groom_face__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_groom_face__mask_bicolor_tuxedo.png'),
  'body_torso__pose_groom_face__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_groom_face__mask_calico_patch_a.png'),
  'body_torso__pose_groom_face__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_groom_face__mask_calico_patch_b.png'),
  'body_torso__pose_groom_face__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_groom_face__mask_starry_rare.png'),
  'body_torso__pose_groom_chest__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_groom_chest__fur_base.png'),
  'body_torso__pose_groom_chest__linework.png': require('../../../../assets/cats/poses/body_torso__pose_groom_chest__linework.png'),
  'body_torso__pose_groom_chest__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_groom_chest__mask_tabby_mackerel.png'),
  'body_torso__pose_groom_chest__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_groom_chest__mask_bicolor_tuxedo.png'),
  'body_torso__pose_groom_chest__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_groom_chest__mask_calico_patch_a.png'),
  'body_torso__pose_groom_chest__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_groom_chest__mask_calico_patch_b.png'),
  'body_torso__pose_groom_chest__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_groom_chest__mask_starry_rare.png'),
  'body_torso__pose_groom_leg__fur_base.png': require('../../../../assets/cats/poses/body_torso__pose_groom_leg__fur_base.png'),
  'body_torso__pose_groom_leg__linework.png': require('../../../../assets/cats/poses/body_torso__pose_groom_leg__linework.png'),
  'body_torso__pose_groom_leg__mask_tabby_mackerel.png': require('../../../../assets/cats/poses/body_torso__pose_groom_leg__mask_tabby_mackerel.png'),
  'body_torso__pose_groom_leg__mask_bicolor_tuxedo.png': require('../../../../assets/cats/poses/body_torso__pose_groom_leg__mask_bicolor_tuxedo.png'),
  'body_torso__pose_groom_leg__mask_calico_patch_a.png': require('../../../../assets/cats/poses/body_torso__pose_groom_leg__mask_calico_patch_a.png'),
  'body_torso__pose_groom_leg__mask_calico_patch_b.png': require('../../../../assets/cats/poses/body_torso__pose_groom_leg__mask_calico_patch_b.png'),
  'body_torso__pose_groom_leg__mask_starry_rare.png': require('../../../../assets/cats/poses/body_torso__pose_groom_leg__mask_starry_rare.png'),
  // #259 batch-10：四肢三花 A/B，兩種腿型。
  'arm_L__short_legs__mask_calico_patch_a.png': require('../../../../assets/cats/limb_masks/arm_L__short_legs__mask_calico_patch_a.png'),
  'arm_L__short_legs__mask_calico_patch_b.png': require('../../../../assets/cats/limb_masks/arm_L__short_legs__mask_calico_patch_b.png'),
  'arm_L__standard__mask_calico_patch_a.png': require('../../../../assets/cats/limb_masks/arm_L__standard__mask_calico_patch_a.png'),
  'arm_L__standard__mask_calico_patch_b.png': require('../../../../assets/cats/limb_masks/arm_L__standard__mask_calico_patch_b.png'),
  'arm_R__short_legs__mask_calico_patch_a.png': require('../../../../assets/cats/limb_masks/arm_R__short_legs__mask_calico_patch_a.png'),
  'arm_R__short_legs__mask_calico_patch_b.png': require('../../../../assets/cats/limb_masks/arm_R__short_legs__mask_calico_patch_b.png'),
  'arm_R__standard__mask_calico_patch_a.png': require('../../../../assets/cats/limb_masks/arm_R__standard__mask_calico_patch_a.png'),
  'arm_R__standard__mask_calico_patch_b.png': require('../../../../assets/cats/limb_masks/arm_R__standard__mask_calico_patch_b.png'),
  'leg_L__short_legs__mask_calico_patch_a.png': require('../../../../assets/cats/limb_masks/leg_L__short_legs__mask_calico_patch_a.png'),
  'leg_L__short_legs__mask_calico_patch_b.png': require('../../../../assets/cats/limb_masks/leg_L__short_legs__mask_calico_patch_b.png'),
  'leg_L__standard__mask_calico_patch_a.png': require('../../../../assets/cats/limb_masks/leg_L__standard__mask_calico_patch_a.png'),
  'leg_L__standard__mask_calico_patch_b.png': require('../../../../assets/cats/limb_masks/leg_L__standard__mask_calico_patch_b.png'),
  'leg_R__short_legs__mask_calico_patch_a.png': require('../../../../assets/cats/limb_masks/leg_R__short_legs__mask_calico_patch_a.png'),
  'leg_R__short_legs__mask_calico_patch_b.png': require('../../../../assets/cats/limb_masks/leg_R__short_legs__mask_calico_patch_b.png'),
  'leg_R__standard__mask_calico_patch_a.png': require('../../../../assets/cats/limb_masks/leg_R__standard__mask_calico_patch_a.png'),
  'leg_R__standard__mask_calico_patch_b.png': require('../../../../assets/cats/limb_masks/leg_R__standard__mask_calico_patch_b.png'),
  // #259 batch-11 through batch-14
  'arm_L__short_legs__mask_bicolor_tuxedo.png': require('../../../../assets/cats/pattern_masks/arm_L__short_legs__mask_bicolor_tuxedo.png'),
  'arm_L__short_legs__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/arm_L__short_legs__mask_colorpoint.png'),
  'arm_L__short_legs__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/arm_L__short_legs__mask_tabby_mackerel.png'),
  'arm_L__standard__mask_bicolor_tuxedo.png': require('../../../../assets/cats/pattern_masks/arm_L__standard__mask_bicolor_tuxedo.png'),
  'arm_L__standard__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/arm_L__standard__mask_colorpoint.png'),
  'arm_L__standard__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/arm_L__standard__mask_tabby_mackerel.png'),
  'arm_R__short_legs__mask_bicolor_tuxedo.png': require('../../../../assets/cats/pattern_masks/arm_R__short_legs__mask_bicolor_tuxedo.png'),
  'arm_R__short_legs__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/arm_R__short_legs__mask_colorpoint.png'),
  'arm_R__short_legs__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/arm_R__short_legs__mask_tabby_mackerel.png'),
  'arm_R__standard__mask_bicolor_tuxedo.png': require('../../../../assets/cats/pattern_masks/arm_R__standard__mask_bicolor_tuxedo.png'),
  'arm_R__standard__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/arm_R__standard__mask_colorpoint.png'),
  'arm_R__standard__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/arm_R__standard__mask_tabby_mackerel.png'),
  'ear_L__folded_tip__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/ear_L__folded_tip__mask_calico_patch_a.png'),
  'ear_L__folded_tip__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/ear_L__folded_tip__mask_calico_patch_b.png'),
  'ear_L__folded_tip__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/ear_L__folded_tip__mask_colorpoint.png'),
  'ear_L__pointed_medium__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/ear_L__pointed_medium__mask_calico_patch_a.png'),
  'ear_L__pointed_medium__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/ear_L__pointed_medium__mask_calico_patch_b.png'),
  'ear_L__pointed_medium__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/ear_L__pointed_medium__mask_colorpoint.png'),
  'ear_L__small_round__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/ear_L__small_round__mask_calico_patch_a.png'),
  'ear_L__small_round__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/ear_L__small_round__mask_calico_patch_b.png'),
  'ear_L__small_round__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/ear_L__small_round__mask_colorpoint.png'),
  'ear_L__tufted_large__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/ear_L__tufted_large__mask_calico_patch_a.png'),
  'ear_L__tufted_large__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/ear_L__tufted_large__mask_calico_patch_b.png'),
  'ear_L__tufted_large__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/ear_L__tufted_large__mask_colorpoint.png'),
  'ear_R__folded_tip__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/ear_R__folded_tip__mask_calico_patch_a.png'),
  'ear_R__folded_tip__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/ear_R__folded_tip__mask_calico_patch_b.png'),
  'ear_R__folded_tip__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/ear_R__folded_tip__mask_colorpoint.png'),
  'ear_R__pointed_medium__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/ear_R__pointed_medium__mask_calico_patch_a.png'),
  'ear_R__pointed_medium__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/ear_R__pointed_medium__mask_calico_patch_b.png'),
  'ear_R__pointed_medium__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/ear_R__pointed_medium__mask_colorpoint.png'),
  'ear_R__small_round__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/ear_R__small_round__mask_calico_patch_a.png'),
  'ear_R__small_round__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/ear_R__small_round__mask_calico_patch_b.png'),
  'ear_R__small_round__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/ear_R__small_round__mask_colorpoint.png'),
  'ear_R__tufted_large__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/ear_R__tufted_large__mask_calico_patch_a.png'),
  'ear_R__tufted_large__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/ear_R__tufted_large__mask_calico_patch_b.png'),
  'ear_R__tufted_large__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/ear_R__tufted_large__mask_colorpoint.png'),
  'leg_L__short_legs__mask_bicolor_tuxedo.png': require('../../../../assets/cats/pattern_masks/leg_L__short_legs__mask_bicolor_tuxedo.png'),
  'leg_L__short_legs__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/leg_L__short_legs__mask_colorpoint.png'),
  'leg_L__short_legs__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/leg_L__short_legs__mask_tabby_mackerel.png'),
  'leg_L__standard__mask_bicolor_tuxedo.png': require('../../../../assets/cats/pattern_masks/leg_L__standard__mask_bicolor_tuxedo.png'),
  'leg_L__standard__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/leg_L__standard__mask_colorpoint.png'),
  'leg_L__standard__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/leg_L__standard__mask_tabby_mackerel.png'),
  'leg_R__short_legs__mask_bicolor_tuxedo.png': require('../../../../assets/cats/pattern_masks/leg_R__short_legs__mask_bicolor_tuxedo.png'),
  'leg_R__short_legs__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/leg_R__short_legs__mask_colorpoint.png'),
  'leg_R__short_legs__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/leg_R__short_legs__mask_tabby_mackerel.png'),
  'leg_R__standard__mask_bicolor_tuxedo.png': require('../../../../assets/cats/pattern_masks/leg_R__standard__mask_bicolor_tuxedo.png'),
  'leg_R__standard__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/leg_R__standard__mask_colorpoint.png'),
  'leg_R__standard__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/leg_R__standard__mask_tabby_mackerel.png'),
  'tail__fluffy_plume__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/tail__fluffy_plume__mask_calico_patch_a.png'),
  'tail__fluffy_plume__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/tail__fluffy_plume__mask_calico_patch_b.png'),
  'tail__fluffy_plume__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/tail__fluffy_plume__mask_colorpoint.png'),
  'tail__fluffy_plume__mask_starry_rare.png': require('../../../../assets/cats/pattern_masks/tail__fluffy_plume__mask_starry_rare.png'),
  'tail__fluffy_plume__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/tail__fluffy_plume__mask_tabby_mackerel.png'),
  'tail__kinked_kirin__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/tail__kinked_kirin__mask_calico_patch_a.png'),
  'tail__kinked_kirin__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/tail__kinked_kirin__mask_calico_patch_b.png'),
  'tail__kinked_kirin__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/tail__kinked_kirin__mask_colorpoint.png'),
  'tail__kinked_kirin__mask_starry_rare.png': require('../../../../assets/cats/pattern_masks/tail__kinked_kirin__mask_starry_rare.png'),
  'tail__kinked_kirin__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/tail__kinked_kirin__mask_tabby_mackerel.png'),
  'tail__long_straight__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/tail__long_straight__mask_calico_patch_a.png'),
  'tail__long_straight__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/tail__long_straight__mask_calico_patch_b.png'),
  'tail__long_straight__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/tail__long_straight__mask_colorpoint.png'),
  'tail__long_straight__mask_starry_rare.png': require('../../../../assets/cats/pattern_masks/tail__long_straight__mask_starry_rare.png'),
  'tail__long_straight__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/tail__long_straight__mask_tabby_mackerel.png'),
  'tail__short_bobtail__mask_calico_patch_a.png': require('../../../../assets/cats/pattern_masks/tail__short_bobtail__mask_calico_patch_a.png'),
  'tail__short_bobtail__mask_calico_patch_b.png': require('../../../../assets/cats/pattern_masks/tail__short_bobtail__mask_calico_patch_b.png'),
  'tail__short_bobtail__mask_colorpoint.png': require('../../../../assets/cats/pattern_masks/tail__short_bobtail__mask_colorpoint.png'),
  'tail__short_bobtail__mask_starry_rare.png': require('../../../../assets/cats/pattern_masks/tail__short_bobtail__mask_starry_rare.png'),
  'tail__short_bobtail__mask_tabby_mackerel.png': require('../../../../assets/cats/pattern_masks/tail__short_bobtail__mask_tabby_mackerel.png'),
});

function resolveUris(assets: Readonly<Record<string, number>>, dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [file, id] of Object.entries(assets)) {
    const src = Image.resolveAssetSource(id);
    if (!src || typeof src.uri !== 'string') throw new Error(`無法解析母片資產：${dir}${file}`);
    out[file] = src.uri;
  }
  return out;
}

/** 檔名 → Metro 解析後之 URI（debug 為 Metro http URI）。 */
export function resolvePartUris(): Record<string, string> {
  return resolveUris(PART_ASSETS, DIR);
}

/** 側面圖檔名 → URI；只在側面啟用時由合成服務呼叫。 */
export function resolveSideUris(): Record<string, string> {
  return resolveUris(sidePartAssets(), '../../../../assets/cats/side_rig/');
}

/** 以 `fetch` 讀取資產位元組（RN 可讀 Metro／打包資產）。 */
export async function rnFetchBytes(uri: string): Promise<Uint8Array> {
  // D8：release 包的資產 URI 為 drawable 資源名（無 scheme、非 http／file），fetch 會 Network request failed，
  // 改由原生輔助 readDrawableBase64 讀出打包 PNG 原始位元組（不改解碼演算法）。
  if (/^[a-z0-9_]+$/.test(uri)) {
    const m = (NativeModules as Record<string, unknown>).ShinuanSlotFiles as
      | { readDrawableBase64(resName: string): Promise<string> }
      | undefined;
    if (!m) throw new Error('原生模組 ShinuanSlotFiles 不存在（APK 需重新建置）');
    const bin = atob(await m.readDrawableBase64(uri));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  const res = await fetch(uri);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

const stageCacheStore = new StageCacheStore({
  storage: createUxKeyValueStorage(),
  readFile: readOwnImage,
  removeFile: removeOwnImage,
  warn: (message, error) => console.warn(`[stage-cache] ${message}`, error),
});

/** Metro 打包時為每個素材算出內容雜湊；素材改圖、增減都會改變指紋。 */
const assetTag = createAssetTag(
  () => ({ ...PART_ASSETS, ...sidePartAssets() }),
  (id) => AssetRegistry.getAssetByID(id)?.hash,
);

/** #395：清掉上次程序留下的槽位暫存圖，只留目前這隻貓可重用的一組；須在寫入第一個槽位檔之前 await，只清一次（見 slot-cache-cleanup.ts）。 */
export const clearStaleSlotFiles = createStartupSlotCleanup(
  () =>
    stageCacheStore.start(async () => {
      const m = (NativeModules as Record<string, unknown>).ShinuanSlotFiles as { clear(): Promise<null> } | undefined;
      if (!m) throw new Error('原生模組 ShinuanSlotFiles 不存在（APK 需重新建置）');
      await m.clear();
      await clearOwnImages('card');
    }),
  (message) => console.warn(message),
);

/** App 啟動時呼叫一次：把 Metro 母片與 fetch 注入合成服務。 */
export function installRnComposeEnv(): void {
  configureComposeEnv({
    files: resolvePartUris(),
    sideFiles: resolveSideUris,
    fetchBytes: rnFetchBytes,
    codec: createRnComposeCodec(),
    native: createRnComposeNative(),
    persist: { store: stageCacheStore, assetTag },
  });
}
