/**
 * Game Core engine 層：確定性 PRNG、毛色微調、相容性修正與 GeneticsEngine（S1-03）。
 * Game Core 必須平台無關，時間與隨機數一律經由注入的 Clock / RandomGenerator 取得。
 */
export * from './prng';
export * from './color-params';
export * from './appearance-compatibility';
export * from './genetics-engine';
// S1-04 個體父母模式真實遺傳、配對毛色預覽、一胎 3～5 隻與 R1／帳號名額
export * from './coat-phenotype';
export * from './pairing-preview';
export * from './individual-genetics';
export * from './adoption-session';
// S2-01 TimeEngine 基礎推進、日夜邊界切割與需求衰退
export * from './time/index';
// S3-01 EconomyEngine（每日簽到、商店探索、互動積分、購買／背包消耗與高健康日結）
export * from './economy/index';
// Issue #350 貓碗與食性（PRD v2.1.35 §3.2、§8.C.4）
export * from './bowl/index';
// Issue #416 貓砂盆（PRD v2.1.41 §8.C.5）
export * from './litter/index';
// Issue #421 體型（SHINUAN-HOME-LIFE-01 §2）
export * from './body/index';
// Issue #421 特徵發掘（PRD v2.1.42 §3.3）
export * from './traits/index';
export * from './care-streak';
// Issue #370 家門、自己出門（PRD v2.1.37 §8.B.4）
export * from './home-door';
export * from './toy-interest';
// S4-01 30 日人格記憶、QuirkModifiers、BehaviorEngine 與 PetViewModel 投影
export * from './personality/index';
export * from './behavior/index';
// S4-02 GameEngine 純同步總組裝（Time → Economy → Memory/Personality → RecoveryState → Behavior → PetViewModel）
export * from './game-engine';
