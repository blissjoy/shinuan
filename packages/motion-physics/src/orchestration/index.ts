// `@shinuan/motion-physics/orchestration` 子路徑入口（D-263-15、D-263-19）：只 re-export 純映射。
export { mapBehaviorToIntent, type BehaviorIntentInput, type LocomotionKind } from './intent-map';
export { mapLandedToCommand, type LandedEvent } from './landing-map';
export { mapTouchToStimulus, type TouchRegionId } from './stimulus-map';
export { displayAnimationOverride, type DisplayOverrideId } from './display-override';
