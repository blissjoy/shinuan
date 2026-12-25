/**
 * 貓在各姿勢下的實際輪廓（手機與網頁共用，#333）：判斷一點是點到貓，還是點到貓旁邊露出的物品。
 * 數值由舞台畫面量得：貓圖 1024×1024 切成 32 列，每列記貓的左、右邊界；五種體型差異極小，短腿坐姿類另下移。
 */
import { CORE_ANIM_INDEX_MAP as CORE, LOCAL_MOTION_INDEX_MAP as LOCAL, type TouchBodyPose } from '@shinuan/cat-rive-bridge';

const CANVAS = 1024;
const ROW = 32;

interface Silhouette {
  readonly firstRow: number;
  readonly rows: readonly (readonly [left: number, right: number])[];
}

const UPRIGHT: Silhouette = {
  firstRow: 4,
  rows: [
    [287, 737], [276, 748], [280, 745], [285, 740], [282, 742], [279, 748], [264, 760], [250, 773],
    [242, 781], [239, 785], [238, 786], [243, 781], [257, 768], [242, 783], [228, 796], [219, 806],
    [206, 917], [195, 941], [198, 945], [201, 939], [219, 922], [240, 879], [242, 782], [372, 652],
  ],
};
const SIT: Silhouette = {
  firstRow: 8,
  rows: [
    [274, 746], [277, 743], [283, 737], [286, 731], [276, 746], [257, 767], [248, 777], [239, 785],
    [239, 786], [244, 781], [258, 766], [243, 781], [218, 809], [203, 822], [201, 937], [198, 944],
    [196, 942], [314, 920], [339, 878], [336, 686], [345, 680],
  ],
};
const SLEEP: Silhouette = {
  firstRow: 9,
  rows: [
    [449, 510], [404, 518], [293, 519], [59, 528], [57, 537], [70, 564], [84, 587], [95, 602],
    [87, 613], [80, 616], [75, 617], [74, 658], [80, 701], [93, 725], [109, 744], [135, 962],
    [198, 972], [278, 965], [270, 946], [296, 890],
  ],
};
const LOAF: Silhouette = {
  firstRow: 9,
  rows: [
    [538, 547], [464, 567], [97, 567], [101, 565], [110, 569], [115, 572], [115, 589], [99, 607],
    [90, 618], [86, 626], [80, 629], [81, 629], [89, 683], [101, 715], [119, 924], [156, 942],
    [234, 944], [285, 936], [297, 917], [321, 876],
  ],
};
const PLAY: Silhouette = {
  firstRow: 10,
  rows: [
    [542, 585], [485, 597], [129, 596], [129, 595], [138, 601], [146, 615], [158, 629], [145, 867],
    [134, 881], [122, 882], [121, 870], [121, 850], [128, 800], [136, 755], [156, 746], [185, 747],
    [243, 747], [252, 736], [257, 718],
  ],
};
const SIDE_SLEEP: Silhouette = {
  firstRow: 20,
  rows: [
    [304, 463], [307, 524], [316, 544], [301, 638], [290, 842], [290, 853], [257, 850], [243, 830],
    [313, 777], [376, 470],
  ],
};
const BELLY_ROLL: Silhouette = {
  firstRow: 5,
  rows: [
    [373, 447], [353, 461], [344, 483], [267, 525], [222, 570], [118, 600], [73, 617], [90, 629],
    [120, 633], [147, 629], [150, 614], [155, 590], [166, 585], [181, 636], [208, 647], [249, 694],
    [389, 751], [397, 809], [424, 790], [436, 772], [458, 742], [491, 896], [550, 897], [714, 877],
    [792, 798],
  ],
};
const JUMP_AIR: Silhouette = {
  firstRow: 5,
  rows: [
    [458, 539], [454, 568], [454, 897], [445, 895], [437, 884], [414, 872], [394, 869], [381, 878],
    [374, 886], [373, 888], [376, 890], [384, 886], [402, 875], [436, 858], [493, 827], [412, 772],
    [232, 713], [174, 755], [153, 694], [140, 682], [135, 515], [147, 455], [173, 398], [281, 384],
  ],
};

const BY_CORE: ReadonlyMap<number, Silhouette> = new Map([
  [CORE.sit, SIT],
  [CORE.sleep, SLEEP],
  [CORE.cat_loaf, LOAF],
  [CORE.play, PLAY],
  [CORE.side_sleep, SIDE_SLEEP],
]);
const BY_LOCAL: ReadonlyMap<number, Silhouette> = new Map<number, Silhouette>([
  [LOCAL.jump_air, JUMP_AIR],
  [LOCAL.belly_roll, BELLY_ROLL],
]);

/** 貓圖上的一點（左上角為 0、邊長為 1）是否在貓身上。 */
export function isOnCat(u: number, v: number, pose: TouchBodyPose): boolean {
  const local = pose.localMotionIndex ?? LOCAL.none;
  const shape = (local === LOCAL.none ? BY_CORE.get(pose.coreAnimIndex ?? CORE.idle) : BY_LOCAL.get(local)) ?? UPRIGHT;
  // 坐著、站著是零件拼成，會依體型下移；其他是整隻姿勢圖，不移動。
  const dy = shape === UPRIGHT || shape === SIT ? pose.offsets.otherDy : 0;
  const row = shape.rows[Math.floor((v * CANVAS - dy) / ROW) - shape.firstRow];
  return row !== undefined && u * CANVAS >= row[0] && u * CANVAS < row[1];
}
