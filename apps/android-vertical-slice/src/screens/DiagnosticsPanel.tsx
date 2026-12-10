/** 診斷面板（預設收合）：資料來源、seed 切換、舞台讀回、Rive 實例計數、compositor 耗時、舞台座標。 */
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { COMPOSE_LOG, POOL_TIMINGS } from '../compose/compose-service';
import { formatStageTimingLine } from '../perf/stage-timing';
import { STAGE_TIMING } from '../perf/stage-timing-runtime';
import type { StageRect } from '../rive-stage/CatStage';
import { STAGE_STATS, liveStageCount } from '../rive-stage/stage-controller';
import { COLORS } from './ui';

export interface DiagnosticsProps {
  dataSource: string;
  seeds: readonly string[];
  /** 空字串代表「預設（該配對第一筆）」。 */
  selectedSeed: string;
  onSeedChange: (seed: string) => void;
  readback: { coreAnimIndex: number | null; isSleeping: boolean | null } | null;
  stageStatus: string;
  stageRect: StageRect | null;
}

export function DiagnosticsPanel(props: DiagnosticsProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [, setTick] = useState(0);
  const last = COMPOSE_LOG.length > 0 ? COMPOSE_LOG[COMPOSE_LOG.length - 1] : undefined;
  const { readback, stageRect } = props;
  return (
    <View style={styles.root} testID="diagnostics">
      <Pressable onPress={() => setOpen(!open)} style={styles.header} testID="diag-toggle" accessibilityRole="button">
        <Text style={styles.headerText}>{open ? '▼ 診斷面板' : '▶ 診斷面板'}</Text>
      </Pressable>
      {open ? (
        <View>
          <Text style={styles.line}>資料來源（dataSource）：{props.dataSource}</Text>
          <Text style={styles.line}>目前 seed：{props.selectedSeed === '' ? '（預設）' : props.selectedSeed}</Text>
          <ScrollView horizontal style={styles.seeds}>
            {props.seeds.map((s) => (
              <Pressable key={s} onPress={() => props.onSeedChange(s)} style={[styles.seedChip, s === props.selectedSeed ? styles.seedOn : null]} testID={`seed-${s}`}>
                <Text style={styles.seedText}>{s}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Text style={styles.line}>舞台狀態：{props.stageStatus}</Text>
          <Text style={styles.line}>
            讀回 coreAnimIndex：{readback?.coreAnimIndex ?? '—'}　isSleeping：{readback?.isSleeping === null || readback === null ? '—' : String(readback?.isSleeping)}
          </Text>
          <Text style={styles.line}>
            Rive 實例：created {STAGE_STATS.created}／disposed {STAGE_STATS.disposed}／failed {STAGE_STATS.failed}／live {liveStageCount()}
          </Text>
          <Text style={styles.line}>
            compositor 最近一筆：{last ? `${last.purpose} ${last.kittenId} compose ${last.composeMs.toFixed(1)}ms／編碼 ${last.snapshotOrEncodeMs.toFixed(1)}ms` : '—'}
          </Text>
          <Text style={styles.line}>POOL_TIMINGS：{POOL_TIMINGS ? JSON.stringify(POOL_TIMINGS) : '—'}</Text>
          <Text style={styles.line}>舞台分段計時（#182）：{formatStageTimingLine(STAGE_TIMING.snapshot().last)}</Text>
          <Text style={styles.line}>
            舞台座標：{stageRect ? `x ${stageRect.x.toFixed(0)}, y ${stageRect.y.toFixed(0)}, ${stageRect.width.toFixed(0)}×${stageRect.height.toFixed(0)}` : '—'}
          </Text>
          <Pressable onPress={() => setTick((t) => t + 1)} style={styles.refresh} accessibilityRole="button">
            <Text style={styles.headerText}>更新數值</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: COLORS.sheet, borderRadius: 12, padding: 10, marginVertical: 8 },
  header: { paddingVertical: 4 },
  headerText: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  line: { fontSize: 13, color: COLORS.text, marginTop: 4 },
  seeds: { marginTop: 6, flexGrow: 0 },
  seedChip: { paddingHorizontal: 10, paddingVertical: 6, marginRight: 6, borderRadius: 12, backgroundColor: COLORS.card },
  seedOn: { backgroundColor: COLORS.butter },
  seedText: { fontSize: 12, color: COLORS.text },
  refresh: { marginTop: 8, paddingVertical: 4 },
});
