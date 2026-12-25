// #292 A-1｜側面組裝座標表。舞台＝1024×1024、腳底基準線 y=926、貓朝右；數值出自
// ai-bridge/shinuan/tasks/SHINUAN-ART-SIDEWALK-03/dev/evidence（A1～A5 試拼，PO D-SW03-19～23 目視通過）。

export const FOOT_BASELINE_Y = 926;

/**
 * 每個槽的貼圖座標系：舞台座標 = (x, y) + 貼圖座標 × scale。
 * 同一槽的所有變體共用同一座標系，播放端只需一組固定節點座標。
 */
export const FRAMES = Object.freeze({
  // 頭、耳、眼共用：母片頭部中心 (512,512) 落在舞台 (718,404)、縮放 .58。
  head: { x: 718 - 512 * 0.58, y: 404 - 512 * 0.58, scale: 0.58 },
  body: { x: 0, y: 0, scale: 1 },
  tail: { x: -60, y: -50, scale: 0.75 },
  side_leg_far: { x: 415 - 512 * 0.42, y: 728 - 512 * 0.42, scale: 0.42 },
  side_arm_far: { x: 714 - 512 * 0.45, y: 732 - 512 * 0.45, scale: 0.45 },
  side_leg_near: { x: 288 - 512 * 0.46, y: 735 - 512 * 0.46, scale: 0.46 },
  side_arm_near: { x: 616 - 512 * 0.48, y: 745 - 512 * 0.48, scale: 0.48 },
});

/** 槽的旋轉中心（舞台座標）與疊放順序（小在下）。 */
export const SLOTS = Object.freeze([
  { part: 'side_tail', frame: 'tail', zOrder: 10, pivot: { x: 265, y: 485 } },
  { part: 'side_leg_far', frame: 'side_leg_far', zOrder: 20, pivot: { x: 405, y: 620 } },
  { part: 'side_arm_far', frame: 'side_arm_far', zOrder: 25, pivot: { x: 706, y: 615 } },
  { part: 'side_torso', frame: 'body', zOrder: 30, pivot: { x: 502, y: 585 } },
  { part: 'side_leg_near', frame: 'side_leg_near', zOrder: 40, pivot: { x: 295, y: 615 } },
  { part: 'side_arm_near', frame: 'side_arm_near', zOrder: 45, pivot: { x: 608, y: 610 } },
  { part: 'side_chest_ruff', frame: 'body', zOrder: 50, pivot: { x: 735, y: 530 } },
  { part: 'side_ear_far', frame: 'head', zOrder: 55, pivot: { x: 782, y: 292 } },
  { part: 'side_head', frame: 'head', zOrder: 60, pivot: { x: 645, y: 512 } },
  { part: 'side_ear_near', frame: 'head', zOrder: 62, pivot: { x: 639, y: 317 } },
  { part: 'side_eye_open', frame: 'head', zOrder: 66, pivot: { x: 722, y: 410 } },
  { part: 'side_eye_closed', frame: 'head', zOrder: 66, pivot: { x: 722, y: 410 } },
]);

/**
 * 頭型（座標為母片頭部座標）。`dx`／`dy` 把各頭型的耳根位置對齊，耳朵素材才能不分頭型共用。
 * `noseDx`：重點色與賓士的臉部遮罩出自標準圓頭（鼻尖 x=660），依各頭型鼻尖平移。
 * `cheek`：近側半臉色塊範圍 [後緣 x, 嘴前緣 x, 上緣 y, 下緣 y]，對應正面圖 x 68～512、y 490～887。
 */
export const HEADS = Object.freeze({
  standard_round: { source: 'side_head__normal_earless', dx: 13, dy: -10, nose: [660, 566], noseScale: 0.082, noseRot: 0, noseDx: 0, whiskers: [[735, 615], [590, 615]], cheek: [285, 690, 470, 818] },
  chubby_round: { source: 'side_head__chubby_round', dx: 0, dy: 0, nose: [797, 546], noseScale: 0.055, noseRot: 10, noseDx: 137, whiskers: [[770, 610], [735, 615]], cheek: [370, 790, 470, 819], eye: [682, 448], eyeScale: 0.165 },
  flat_face: { source: 'side_head__flat_face', dx: 0, dy: 0, nose: [798, 540], noseScale: 0.062, noseRot: 10, noseDx: 138, whiskers: [[775, 612], [740, 618]], cheek: [370, 780, 470, 820], eye: [678, 445], eyeScale: 0.17 },
  square_muzzle: { source: 'side_head__square_muzzle', dx: 0, dy: 0, nose: [815, 576], noseScale: 0.06, noseRot: 10, noseDx: 155, whiskers: [[765, 632], [735, 640]], cheek: [370, 770, 480, 800], eye: [668, 478], eyeScale: 0.14 },
});

/** 方吻頭下緣沒有線稿的毛糙邊：此範圍漸淡。 */
export const SQUARE_MUZZLE_FADE = [[60, 640], [200, 690], [330, 800], [470, 860], [610, 850], [640, 960], [60, 960]];
/** 標準圓頭兩眼、閉嘴的舞台位置（中心對中心）。 */
export const STANDARD_EYES = { near: { x: 722, y: 410, sx: 0.148 }, far: { x: 856, y: 406, sx: 0.128 } };
export const STANDARD_CLOSED_EYES = { near: { x: 722, y: 412, sx: 0.148 }, far: { x: 856, y: 408, sx: 0.128 } };
export const STANDARD_MOUTH = { x: 815, y: 466, sx: 0.25 };
export const EYES = Object.freeze({ almond: 'almond', big_round: 'normal', droopy_cute: 'droopy_cute' });

const FAR_KEEP = [[380, 380], [600, 280], [720, 280], [720, 760], [620, 760], [380, 520]];
const NEAR_KEEP = [[643, 430], [423, 280], [303, 280], [303, 640], [368, 640], [463, 560], [553, 488]];
const FAR_INNER = [[470, 480], [560, 390], [625, 360], [645, 420], [640, 560], [590, 590], [520, 540]];
const PINK = { inner: '#E3A79F', innerAlpha: 1 };
const RED = { inner: '#AA2828', innerAlpha: 0.5 };
/**
 * 耳型。`source`／`mirror`：母片與是否鏡射；`keep`：耳朵本體（鏡射後座標）與下緣羽化；
 * `innerArea`：耳內上色範圍。`x`、`y` 為頭部座標，`ax`、`ay` 為耳根。
 */
export const EARS = Object.freeze({
  near: {
    pointed_medium: { source: 'side_ear_far__normal', mirror: true, keep: NEAR_KEEP, soft: 9, innerArea: FAR_INNER, ...PINK, x: 375, y: 362, sx: 0.42, sy: 0.42, rot: 10, ax: 483, ay: 600 },
    small_round: { source: 'side_ear_far__small_round', mirror: true, keep: NEAR_KEEP, soft: 9, innerArea: FAR_INNER, ...RED, x: 375, y: 362, sx: 0.4, sy: 0.33, rot: 10, ax: 483, ay: 600 },
    tufted_large: { source: 'side_ear_near__tufted_large', keep: [[425, 455], [470, 330], [600, 130], [700, 130], [730, 480], [660, 560], [560, 585], [480, 540]], soft: 12, innerArea: [[520, 400], [610, 250], [640, 270], [655, 400], [640, 500], [580, 500], [545, 460]], ...PINK, x: 405, y: 345, sx: 0.5, sy: 0.5, rot: -6, ax: 590, ay: 520 },
    folded_tip: { source: 'side_ear_near__folded_tip', keep: [[360, 520], [520, 300], [720, 290], [840, 560], [700, 580], [660, 630], [560, 640], [450, 600]], soft: 14, innerArea: [[570, 470], [610, 500], [670, 545], [665, 610], [610, 625], [580, 570]], ...PINK, x: 420, y: 345, sx: 0.42, sy: 0.42, rot: -4, ax: 580, ay: 540 },
  },
  far: {
    pointed_medium: { source: 'side_ear_far__normal', keep: FAR_KEEP, soft: 2, innerArea: FAR_INNER, ...PINK, x: 622, y: 318, sx: 0.38, sy: 0.4, rot: 6, ax: 545, ay: 560 },
    small_round: { source: 'side_ear_far__small_round', keep: FAR_KEEP, soft: 2, innerArea: FAR_INNER, ...RED, x: 622, y: 318, sx: 0.36, sy: 0.31, rot: 6, ax: 545, ay: 560 },
    tufted_large: { source: 'side_ear_far__tufted_large', keep: [[430, 400], [560, 290], [640, 200], [720, 200], [720, 720], [620, 720], [430, 520]], soft: 2, innerArea: [[470, 450], [560, 370], [625, 340], [630, 440], [615, 520], [560, 530], [515, 500]], ...PINK, x: 610, y: 305, sx: 0.48, sy: 0.48, rot: 12, ax: 545, ay: 540 },
    folded_tip: { source: 'side_ear_far__folded_tip', keep: [[395, 400], [560, 340], [740, 380], [740, 760], [620, 760], [395, 520]], soft: 2, innerArea: [[480, 490], [540, 440], [620, 500], [630, 590], [560, 580], [500, 540]], ...PINK, x: 610, y: 290, sx: 0.42, sy: 0.42, rot: 14, ax: 545, ay: 540 },
  },
});
/** 側面耳朵花紋取自正面耳朵遮罩；朝左時近側是牠的另一隻耳朵。 */
export const EAR_MASK_SOURCE = { near: 'ear_L', far: 'ear_R' };

export const TORSOS = Object.freeze({
  normal: { source: 'side_torso__normal', sx: 0.96, sy: 0.96 },
  chubby: { source: 'side_torso__normal', sx: 0.9984, sy: 1.056 },
  large_fluffy: { source: 'side_torso__large_fluffy', sx: 0.96, sy: 0.96 },
  giant_fluffy: { source: 'side_torso__giant_fluffy', sx: 0.96, sy: 0.96 },
});
export const TORSO_AT = { x: 502, y: 530 };
export const RUFF_AT = { x: 755, y: 585, sx: 0.4, rot: 6 };

export const LIMBS = Object.freeze({
  side_leg_far: { x: 415, y: 728, scale: 0.42, rot: -6, front: 'leg_R' },
  side_arm_far: { x: 714, y: 732, scale: 0.45, rot: 0, front: 'arm_R' },
  side_leg_near: { x: 288, y: 735, scale: 0.46, rot: 0, front: 'leg_L' },
  side_arm_near: { x: 616, y: 745, scale: 0.48, rot: 0, front: 'arm_L' },
});
export const LIMB_VARIANTS = Object.freeze({
  normal: { source: 'normal', wide: 1, front: 'standard', torso: 'normal' },
  chubby: { source: 'normal', wide: 1.12, front: 'standard', torso: 'chubby' },
  short_legs: { source: 'short_legs', wide: 1, front: 'short_legs', torso: 'normal' },
});

/** 尾巴：除直尾外，皆為正面尾巴鏡射。(x, y) 為舞台上的尾根。 */
export const TAILS = Object.freeze({
  long_straight: { source: 'side_tail__normal', front: 'tail__long_straight', x: 228, y: 385, sx: 0.54, sy: 0.54, rot: -6, ax: 512, ay: 512 },
  fluffy_plume: { source: 'tail__fluffy_plume', mirror: true, x: 250, y: 640, sx: 0.47, sy: 0.47, rot: 28, ax: 852, ay: 790 },
  short_bobtail: { source: 'tail__short_bobtail', mirror: true, x: 252, y: 500, sx: 0.23, sy: 0.32, rot: 50, ax: 840, ay: 540 },
  kinked_kirin: { source: 'tail__kinked_kirin', mirror: true, x: 262, y: 492, sx: 0.38, sy: 0.38, rot: -8, ax: 720, ay: 830 },
});

/** 轉身／蹲伏：去頭、去尾、清掉舊鬍鬚後的身體。座標為舞台座標。 */
export const POSES = Object.freeze({
  pose_turn_15: {
    head: [[330, 60], [330, 430], [366, 470], [440, 512], [540, 530], [640, 535], [740, 520], [786, 490], [800, 620], [1023, 640], [1023, 0]],
    tail: [[0, 760], [90, 725], [176, 742], [300, 785], [318, 850], [300, 960], [0, 960]], tailSoft: 7,
    whiskers: [[455, 495], [640, 520], [600, 560], [470, 605]], paws: [[370, 888], [540, 908], [690, 892]],
    headAt: { x: 596, y: 362, width: 472 }, tailAt: { x: 236, y: 806, scale: 0.64, rot: -40 },
  },
  pose_turn_34: {
    head: [[380, 60], [385, 400], [410, 440], [480, 500], [580, 532], [720, 538], [812, 518], [834, 506], [842, 560], [838, 640], [1023, 660], [1023, 0]],
    tail: [[0, 200], [300, 200], [254, 508], [226, 560], [200, 622], [196, 660], [0, 700]], tailSoft: 1,
    whiskers: [[490, 495], [690, 520], [640, 560], [510, 605]], paws: [[366, 884], [490, 868], [650, 896], [780, 838]],
    headAt: { x: 643, y: 372, width: 474 }, tailAt: { x: 255, y: 580, scale: 1.05, rot: 0 },
  },
  pose_turn_profile: {
    head: [[520, 150], [525, 360], [545, 415], [600, 485], [700, 540], [800, 548], [836, 540], [850, 620], [1023, 660], [1023, 0]],
    tail: [[0, 150], [250, 150], [286, 432], [242, 478], [208, 545], [190, 570], [0, 600]], tailSoft: 1,
    whiskers: [[590, 480], [760, 530], [740, 575], [590, 570]], paws: [[296, 856], [400, 826], [680, 826], [780, 804]],
    headAt: { x: 725, y: 405, width: 378 }, tailAt: { x: 262, y: 490, scale: 0.95, rot: 0 },
  },
  pose_side_crouch: {
    head: [[500, 150], [512, 400], [530, 445], [600, 505], [700, 545], [800, 550], [842, 540], [858, 640], [1023, 660], [1023, 0]],
    tail: [[0, 690], [150, 690], [226, 716], [238, 770], [254, 825], [236, 880], [0, 920]], tailSoft: 1,
    whiskers: [[590, 500], [760, 535], [740, 580], [590, 585]], paws: [[398, 892], [530, 872], [640, 898], [740, 884]],
    headAt: { x: 720, y: 415, width: 398 }, tailAt: { x: 264, y: 794, scale: 0.66, rot: -40 },
  },
});
/** 轉身 1 被尾巴蓋住的臀部：取蹲伏圖同部位平移補上。 */
export const TURN_15_PATCH = { dx: -40, dy: 4, area: [[100, 690], [330, 690], [400, 790], [400, 846], [345, 960], [100, 960]] };
/** 側面頭的舞台中心與寬度；轉身時以此換算頭與胸毛的大小。 */
export const SIDE_HEAD_AT = { x: 718, y: 404, width: 405 };
