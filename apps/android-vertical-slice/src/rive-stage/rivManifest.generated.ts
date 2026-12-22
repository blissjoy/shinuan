/**
 * 最小複製自 apps/android-rive-spike/src/rivManifest.generated.ts（SHINUAN-VS-ANDROID-01 Stage 2 C1）。
 * 原檔為 assets/rive/shinuan_cat_core.manifest.json 的機器產生副本；本 App 不 import spike，故逐字複製常數。
 * 內容必須與 manifest 一致：rive-assets.ts 於執行期另以 Metro require 載入 manifest.json 交叉核對（不一致即 fail-closed）。
 * 請勿手改；manifest 變更時由 Manager 重新同步。
 */

export const RIV_MANIFEST_SHA256 = "1eb1bc9fce00e85a2f226f7b170e3ec40da3fe6fb4e12821ed986315069de8fa";
export const RIV_MANIFEST_SIZE = 1105382;
export const MANIFEST_VIEW_MODEL = "CatMainVM";

export const MANIFEST_SLOT_NAMES = [
  "slot_head",
  "slot_ear_L",
  "slot_ear_R",
  "slot_eye_socket_L",
  "slot_eye_socket_R",
  "slot_eye_iris_L",
  "slot_eye_iris_R",
  "slot_nose",
  "slot_body_torso",
  "slot_chest_ruff",
  "slot_arm_L",
  "slot_arm_R",
  "slot_paw_pad_L",
  "slot_paw_pad_R",
  "slot_leg_L",
  "slot_leg_R",
  "slot_tail",
  "slot_pose_sleep_curl",
  "slot_pose_jump_leap",
  "slot_pose_belly_roll",
  "slot_pose_loaf",
  "slot_pose_play",
  "slot_pose_side_sleep",
  "slot_pose_stretch",
] as const;

export const MANIFEST_SLOT_UNIQUE_NAMES: Readonly<Record<(typeof MANIFEST_SLOT_NAMES)[number], string>> = {
  "slot_head": "slot_head-1",
  "slot_ear_L": "slot_ear_L-2",
  "slot_ear_R": "slot_ear_R-3",
  "slot_eye_socket_L": "slot_eye_socket_L-4",
  "slot_eye_socket_R": "slot_eye_socket_R-5",
  "slot_eye_iris_L": "slot_eye_iris_L-6",
  "slot_eye_iris_R": "slot_eye_iris_R-7",
  "slot_nose": "slot_nose-8",
  "slot_body_torso": "slot_body_torso-9",
  "slot_chest_ruff": "slot_chest_ruff-10",
  "slot_arm_L": "slot_arm_L-11",
  "slot_arm_R": "slot_arm_R-12",
  "slot_paw_pad_L": "slot_paw_pad_L-13",
  "slot_paw_pad_R": "slot_paw_pad_R-14",
  "slot_leg_L": "slot_leg_L-15",
  "slot_leg_R": "slot_leg_R-16",
  "slot_tail": "slot_tail-17",
  "slot_pose_sleep_curl": "slot_pose_sleep_curl-18",
  "slot_pose_jump_leap": "slot_pose_jump_leap-19",
  "slot_pose_belly_roll": "slot_pose_belly_roll-20",
  "slot_pose_loaf": "slot_pose_loaf-21",
  "slot_pose_play": "slot_pose_play-22",
  "slot_pose_side_sleep": "slot_pose_side_sleep-23",
  "slot_pose_stretch": "slot_pose_stretch-24",
};

export const MANIFEST_VM_PROPERTIES = [
  { name: "coreAnimIndex", type: "Number" },
  { name: "isSleeping", type: "Boolean" },
  { name: "isHealthCritical", type: "Boolean" },
  { name: "tailStateIndex", type: "Number" },
  { name: "eyelidExprIndex", type: "Number" },
  { name: "mouthExprIndex", type: "Number" },
  { name: "blinkTrigger", type: "Trigger" },
  { name: "lookX", type: "Number" },
  { name: "lookY", type: "Number" },
  { name: "turnDir", type: "Number" },
  { name: "petTilt", type: "Number" },
  { name: "localMotionIndex", type: "Number" },
] as const;
