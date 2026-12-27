/**
 * #292 D5：側面合成 512／1024 量測的 JS 入口（deep link `side-bench`，只限測試版）。
 *
 * 量測本身在原生 `SideComposeBenchmark`；本檔只準備固定的短毛／長毛樣本貓、呼叫原生模組並取中位數。
 * 頂層不 import react-native（Node 可測）；原生模組與母片 URI 由 {@link rnSideBenchDeps} 延遲取得。
 *
 * 參數：`coat=short|long`（必填）、`runs`（1～10，預設 3）。
 */
import { planSideLoad } from '@shinuan/cat-compositor';
import { toNativeAppearance, type ComposeAppearance } from '../compose/compose-service';
import { compositorLayerFiles } from '../compose/kitten-compositor';
import type { ActionOutcome } from './deeplink-handler';

export const SIDE_BENCH_DEFAULT_RUNS = 3;
export const SIDE_BENCH_MAX_RUNS = 10;
export const SIDE_BENCH_MODULE_NAME = 'ShinuanSideBench';

export type SideBenchCoat = 'short' | 'long';

/** 固定樣本貓（取自側面黃金基準案例），讓每次量測的輸入相同。 */
export const SIDE_BENCH_CATS: Readonly<Record<SideBenchCoat, { readonly appearance: ComposeAppearance }>> = {
  short: {
    appearance: {
      head: 'chubby_round',
      ears: 'small_round',
      eyes: 'big_round',
      body: 'chubby',
      tail: 'short_bobtail',
      coatPattern: 'tabby_mackerel',
      pupilColor: 'emerald',
      colorParams: { primaryHex: '#E89246', secondaryHex: '#A8572A', lightnessDelta: 0, saturationDelta: 0 },
    },
  },
  long: {
    appearance: {
      head: 'standard_round',
      ears: 'pointed_medium',
      eyes: 'droopy_cute',
      body: 'large_fluffy',
      tail: 'fluffy_plume',
      coatPattern: 'calico',
      pupilColor: 'heterochromia_blue_gold',
      colorParams: { primaryHex: '#E89246', secondaryHex: '#2E2E2E', lightnessDelta: 0, saturationDelta: 0 },
    },
  },
};

/** 一次量測中單一尺寸的結果；欄位與原生 `SideComposeMeasurement` 對應。 */
export interface SideBenchRow {
  readonly resolution: number;
  readonly frontMs: number;
  readonly sideMs: number;
  readonly sideWriteMs: number;
  readonly sideFileBytes: number;
  readonly beforeJavaHeapBytes: number;
  readonly beforeNativeHeapBytes: number;
  readonly peakJavaHeapBytes: number;
  readonly peakNativeHeapBytes: number;
}

export interface NativeSideBench {
  run(
    layerFiles: string[],
    sources: string[],
    appearance: ReturnType<typeof toNativeAppearance>,
    side: { layerFiles: string[]; sources: string[] },
  ): Promise<SideBenchRow[]>;
}

export interface SideBenchDeps {
  /** 非測試版或未建入原生模組時為 `null`。 */
  readonly native: NativeSideBench | null;
  readonly partFiles: () => Readonly<Record<string, string>>;
  readonly sideFiles: () => Readonly<Record<string, string>>;
}

export function rnSideBenchDeps(): SideBenchDeps {
  const rn = require('react-native') as { NativeModules: Record<string, unknown> };
  const assets = require('../compose/parts-assets') as typeof import('../compose/parts-assets');
  return {
    native: (rn.NativeModules[SIDE_BENCH_MODULE_NAME] as NativeSideBench | undefined) ?? null,
    partFiles: assets.resolvePartUris,
    sideFiles: assets.resolveSideUris,
  };
}

const stripPng = (file: string): string => file.replace(/\.png$/i, '');

/** 樣本數為偶數時取中間兩個的平均。 */
function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** 依尺寸分組，每個欄位各自取中位數。 */
function medianRows(samples: readonly (readonly SideBenchRow[])[]): SideBenchRow[] {
  return samples[0]!.map((first) => {
    const same = samples.flatMap((rows) => rows.filter((r) => r.resolution === first.resolution));
    const keys = Object.keys(first) as (keyof SideBenchRow)[];
    return Object.fromEntries(keys.map((k) => [k, median(same.map((r) => r[k]))])) as unknown as SideBenchRow;
  });
}

export async function runSideBench(
  params: Readonly<Record<string, string>>,
  deps: () => SideBenchDeps = rnSideBenchDeps,
): Promise<ActionOutcome> {
  const coat = params.coat;
  if (coat !== 'short' && coat !== 'long') return { ok: false, error: '參數 coat 必須為 short 或 long' };
  const raw = params.runs ?? String(SIDE_BENCH_DEFAULT_RUNS);
  const runs = Number(raw);
  if (!/^\d+$/.test(raw) || runs < 1 || runs > SIDE_BENCH_MAX_RUNS) {
    return { ok: false, error: `參數 runs 必須為 1～${SIDE_BENCH_MAX_RUNS} 的整數` };
  }
  const { native, partFiles, sideFiles } = deps();
  if (!native) return { ok: false, error: '沒有側面量測原生模組（只限測試版）' };

  const parts = partFiles();
  const layers = compositorLayerFiles(parts);
  const sides = sideFiles();
  const { appearance } = SIDE_BENCH_CATS[coat];
  const plan = planSideLoad({
    options: { enabled: true, resolution: 512 }, // 尺寸由原生端固定量 512 與 1024
    availableNames: Object.keys(sides).map(stripPng),
    appearance,
    mainLayerKeys: new Set(layers.map(([f]) => stripPng(f))),
    visualOptions: { coatLength: coat },
  });
  if (plan.layers === null) return { ok: false, error: '找不到側面素材' };
  const sideLayerFiles = plan.layers.map((n) => `${n}.png`);

  const samples: SideBenchRow[][] = [];
  for (let i = 0; i < runs; i++) {
    samples.push(
      await native.run(
        layers.map(([f]) => f),
        layers.map(([, s]) => s),
        { ...toNativeAppearance(appearance), coatLength: coat },
        { layerFiles: sideLayerFiles, sources: sideLayerFiles.map((f) => sides[f]!) },
      ),
    );
  }
  return { ok: true, data: { coat, runs, median: medianRows(samples), samples } };
}
