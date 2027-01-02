/**
 * 首頁蓬鬆長尾露在原輪廓外的範圍（#292）：這種尾巴比其他尾型大，原輪廓沒有包含。
 * 數值由舞台畫面量得，單位同 `cat-silhouette.ts`（每列 16px）；每列記尾巴的左、右邊界，可與身體重疊。
 * 只收首頁會出現的組合；尾巴收在身後（狀態 1、2 的站、走、跑、吃、摸頭）與沒有量測的組合不列，只用原輪廓。
 */
import { CORE_ANIM_INDEX_MAP as CORE, GROOM_CORE_ANIM_INDEX as GROOM, LOCAL_MOTION_INDEX_MAP as LOCAL, type TouchBodyPose } from '@shinuan/cat-rive-bridge';

interface TailRange {
  readonly firstRow: number;
  readonly rows: readonly (readonly [left: number, right: number])[];
}

/** 站、吃、落地。 */
const UPRIGHT_NEUTRAL: TailRange = {
  firstRow: 35,
  rows: [
    [834, 897], [812, 954], [799, 961], [805, 956], [809, 953], [816, 945], [822, 866],
  ],
};
/** 站、吃、摸頭。 */
const UPRIGHT_SWAY: TailRange = {
  firstRow: 31,
  rows: [
    [811, 883], [781, 926], [773, 930], [777, 932], [787, 932], [794, 931], [799, 930], [805, 929], [809, 926], [816, 922], [822, 866],
  ],
};
const UPRIGHT_WHIP: TailRange = {
  firstRow: 30,
  rows: [
    [837, 859], [789, 904], [771, 946], [774, 947], [778, 944], [788, 940], [795, 937], [799, 933], [805, 927], [809, 921], [816, 915],
    [823, 866],
  ],
};
const UPRIGHT_DROOPED: TailRange = {
  firstRow: 39,
  rows: [
    [835, 890], [814, 939], [798, 938],
  ],
};
const UPRIGHT_CURLED: TailRange = {
  firstRow: 39,
  rows: [
    [854, 934], [822, 971], [823, 981], [940, 1012], [944, 1005], [944, 993], [943, 976],
  ],
};
const SIT_NEUTRAL: TailRange = {
  firstRow: 38,
  rows: [
    [832, 940], [808, 952], [801, 957], [783, 956], [773, 951], [786, 946], [801, 936], [810, 924], [818, 906], [823, 872], [824, 847],
  ],
};
const SIT_SWAY: TailRange = {
  firstRow: 35,
  rows: [
    [817, 880], [782, 928], [761, 933], [766, 936], [778, 935], [770, 932], [761, 931], [766, 927], [786, 921], [801, 915], [810, 903],
    [818, 890], [823, 870], [824, 852],
  ],
};
const SIT_CURLED: TailRange = {
  firstRow: 41,
  rows: [
    [908, 924], [826, 969], [820, 983], [801, 1011], [810, 1012], [818, 1012], [823, 996], [824, 982], [939, 956],
  ],
};
const LOAF_NEUTRAL: TailRange = {
  firstRow: 41,
  rows: [
    [823, 942], [808, 956], [788, 954], [778, 950], [766, 946], [764, 936], [760, 863], [750, 852], [748, 847], [750, 843], [759, 832],
  ],
};
const LOAF_CURLED: TailRange = {
  firstRow: 45,
  rows: [
    [837, 938], [816, 975], [799, 985], [781, 1012], [766, 1002], [750, 990], [759, 967],
  ],
};
const SLEEP_CURLED: TailRange = {
  firstRow: 42,
  rows: [
    [868, 950], [834, 987], [816, 996], [799, 1024], [782, 1020], [760, 1008], [751, 991], [775, 888], [792, 873],
  ],
};
const SIDE_SLEEP_NEUTRAL: TailRange = {
  firstRow: 35,
  rows: [
    [903, 945], [855, 1008], [841, 1021], [821, 1019], [809, 1014], [803, 1012], [792, 1004], [788, 995], [786, 933], [773, 914],
    [776, 900], [791, 897], [814, 890], [827, 878],
  ],
};
const PLAY_NEUTRAL: TailRange = {
  firstRow: 28,
  rows: [
    [803, 830], [755, 888], [742, 896], [723, 893], [713, 889], [702, 883], [699, 808], [688, 792], [685, 786], [666, 783], [682, 776],
    [710, 758],
  ],
};
const PLAY_QUESTION: TailRange = {
  firstRow: 25,
  rows: [
    [639, 668], [612, 682], [598, 689], [601, 698], [592, 702], [604, 705], [612, 706], [624, 705], [635, 706], [643, 705], [651, 707],
    [655, 709], [661, 722], [682, 726], [710, 733],
  ],
};
/** 伸懶腰與三種理毛（#431），取自放養視窗量測的姿勢畫面。 */
const STRETCH_NEUTRAL: TailRange = {
  firstRow: 17,
  rows: [
    [784, 796], [736, 804], [720, 812], [700, 812], [692, 816], [684, 816], [676, 812], [676, 808], [676, 800], [672, 792], [676, 788],
    [676, 784], [680, 780], [676, 780], [664, 780], [648, 776], [640, 772], [640, 768], [640, 760], [640, 744], [640, 724],
  ],
};
const GROOM_FACE_NEUTRAL: TailRange = {
  firstRow: 42,
  rows: [
    [872, 972], [848, 972], [832, 968], [816, 968], [812, 960], [800, 956], [796, 944], [788, 932], [772, 912], [712, 888], [688, 880],
    [688, 864], [688, 856], [688, 844], [700, 824], [728, 808],
  ],
};
const GROOM_CHEST_NEUTRAL: TailRange = {
  firstRow: 41,
  rows: [
    [852, 916], [828, 960], [804, 956], [792, 952], [780, 948], [776, 940], [760, 932], [756, 916], [740, 892], [668, 876], [656, 852],
    [656, 836], [656, 828], [660, 812], [672, 796], [700, 752],
  ],
};
const GROOM_LEG_NEUTRAL: TailRange = {
  firstRow: 40,
  rows: [
    [840, 924], [816, 960], [796, 952], [788, 952], [776, 944], [768, 936], [756, 920], [740, 908], [672, 876], [656, 856], [656, 836],
    [656, 828], [656, 812], [664, 796], [692, 772],
  ],
};
const BELLY_ROLL_QUESTION: TailRange = {
  firstRow: 38,
  rows: [
    [792, 821], [738, 832], [715, 843], [724, 848], [744, 847], [802, 847], [808, 842], [805, 839], [794, 829], [785, 817], [777, 798],
    [763, 785], [750, 775], [741, 774], [751, 767],
  ],
};
const JUMP_PREP_NEUTRAL: TailRange = {
  firstRow: 41,
  rows: [
    [849, 990], [940, 1000], [944, 994], [944, 985], [943, 971],
  ],
};
const JUMP_AIR_NEUTRAL: TailRange = {
  firstRow: 42,
  rows: [
    [283, 330], [262, 330], [252, 330], [243, 330], [233, 330], [229, 330], [219, 330], [200, 330], [189, 330], [174, 330], [165, 330],
    [157, 330], [154, 330], [149, 327], [149, 321], [149, 314], [157, 305], [172, 280], [189, 228],
  ],
};

/** 動作 → `tailStateIndex` → 範圍。 */
type TailRanges = Readonly<Record<number, Readonly<Record<number, TailRange>>>>;
const BY_CORE: TailRanges = {
  [CORE.idle]: { 0: UPRIGHT_NEUTRAL, 3: UPRIGHT_SWAY, 4: UPRIGHT_WHIP, 5: UPRIGHT_DROOPED, 6: UPRIGHT_CURLED },
  [CORE.sit]: { 0: SIT_NEUTRAL, 3: SIT_SWAY, 6: SIT_CURLED },
  [CORE.sleep]: { 6: SLEEP_CURLED },
  [CORE.eat]: { 0: UPRIGHT_NEUTRAL, 3: UPRIGHT_SWAY },
  [CORE.pet]: { 3: UPRIGHT_SWAY },
  [CORE.cat_loaf]: { 0: LOAF_NEUTRAL, 6: LOAF_CURLED },
  [CORE.play]: { 0: PLAY_NEUTRAL, 1: PLAY_QUESTION },
  [CORE.side_sleep]: { 0: SIDE_SLEEP_NEUTRAL },
  [CORE.nap]: { 6: SLEEP_CURLED },
  [CORE.stretch]: { 0: STRETCH_NEUTRAL },
  [GROOM.face]: { 0: GROOM_FACE_NEUTRAL },
  [GROOM.chest]: { 0: GROOM_CHEST_NEUTRAL },
  [GROOM.leg]: { 0: GROOM_LEG_NEUTRAL },
};
const BY_LOCAL: TailRanges = {
  [LOCAL.jump_prep]: { 0: JUMP_PREP_NEUTRAL },
  [LOCAL.jump_air]: { 0: JUMP_AIR_NEUTRAL },
  [LOCAL.land_squash]: { 0: UPRIGHT_NEUTRAL },
  [LOCAL.belly_roll]: { 1: BELLY_ROLL_QUESTION },
};
/** 整隻姿勢圖不隨體型下移；坐姿的尾巴跟著上身，其餘跟著頭（與 `touchRegion` 相同）。 */
const WHOLE: ReadonlySet<TailRange> = new Set([
  SLEEP_CURLED, LOAF_NEUTRAL, LOAF_CURLED, PLAY_NEUTRAL, PLAY_QUESTION, SIDE_SLEEP_NEUTRAL, JUMP_AIR_NEUTRAL, BELLY_ROLL_QUESTION,
  STRETCH_NEUTRAL, GROOM_FACE_NEUTRAL, GROOM_CHEST_NEUTRAL, GROOM_LEG_NEUTRAL,
]);
const SEATED: ReadonlySet<TailRange> = new Set([SIT_NEUTRAL, SIT_SWAY, SIT_CURLED]);

/**
 * 側面短腿蓬鬆長尾上移（#395）後露在側面輪廓外的部分，由 SideRig 各影格的尾圖量得；存朝右（尾巴在左）、整段動作的聯集。
 * 整隻側面圖的座標已含短腿版面，不另加位移；側面尾巴是單一張圖，與 `tailStateIndex` 無關。
 */
const SIDE_STAND_SHORT_TAIL: readonly TailRange[] = [{
  firstRow: 12,
  rows: [
    [124, 161], [96, 177], [80, 217], [76, 233], [204, 241], [224, 261], [240, 265], [248, 269], [252, 273], [256, 277], [260, 277],
    [256, 281], [252, 281], [252, 277], [252, 277], [248, 277], [244, 265], [244, 257], [236, 261],
  ],
}];
const BY_SIDE_SHORT: Readonly<Partial<Record<number, readonly TailRange[]>>> = {
  [LOCAL.turn_to_side]: [
    { firstRow: 18, rows: [[240, 245], [240, 249], [240, 257], [240, 257], [240, 265], [240, 265], [240, 261], [240, 269]] },
    { firstRow: 43, rows: [[28, 65], [32, 53]] },
  ],
  [LOCAL.side_crouch]: [{
    firstRow: 41,
    rows: [[60, 165], [52, 185], [36, 201], [24, 213], [28, 213], [32, 53], [36, 57], [48, 65], [60, 73], [80, 89]],
  }],
  [LOCAL.side_stand]: SIDE_STAND_SHORT_TAIL,
  [LOCAL.side_walk]: SIDE_STAND_SHORT_TAIL,
  [LOCAL.turn_to_front]: [
    {
      firstRow: 7,
      rows: [
        [128, 133], [120, 149], [108, 193], [104, 209], [100, 221], [156, 241], [196, 245], [216, 249], [224, 257], [232, 261],
        [236, 265], [240, 265], [60, 265], [236, 261], [240, 269], [240, 269], [236, 261], [236, 261], [236, 265], [240, 261],
      ],
    },
    { firstRow: 43, rows: [[12, 69], [12, 53], [16, 29], [20, 33], [32, 37], [40, 45]] },
  ],
};

const inRange = (range: TailRange, x: number, y: number): boolean => {
  const row = range.rows[Math.floor(y / 16) - range.firstRow];
  return row !== undefined && row[0] <= x && x < row[1];
};

/** 貓圖上的一點（左上角為 0、邊長為 1）是否在目前顯示的蓬鬆長尾上；其他尾型與沒有資料的組合一律為否。 */
export function isOnFluffyTail(u: number, v: number, pose: TouchBodyPose): boolean {
  if (pose.tail !== 'fluffy_plume') return false;
  const local = pose.localMotionIndex ?? LOCAL.none;
  const side = BY_SIDE_SHORT[local];
  if (side) {
    const x = (pose.facing === -1 ? 1 - u : u) * 1024;
    return pose.offsets.otherDy !== 0 && side.some((range) => inRange(range, x, v * 1024));
  }
  if (pose.tailStateIndex === undefined) return false;
  const range = (local === LOCAL.none ? BY_CORE[pose.coreAnimIndex ?? CORE.idle] : BY_LOCAL[local])?.[pose.tailStateIndex];
  if (range === undefined) return false;
  const dy = WHOLE.has(range) ? 0 : SEATED.has(range) ? pose.offsets.torsoDy : pose.offsets.otherDy;
  return inRange(range, u * 1024, v * 1024 - dy);
}
