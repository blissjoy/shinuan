/** ART-05. The Rive idle/sit timelines own breathing. Turn25D moves both ears
 * with the head. Never write core, expression or local physics from a timer. */
export interface MotionFrame {
  lookX: number;
  lookY: number;
  turnDir: number;
  tailStateIndex: number;
}

const rest = { lookX: 0, lookY: 0, turnDir: 0, tailStateIndex: 0 };
const ease = (t: number) => t * t * (3 - 2 * t);

export class LifeMotion {
  private elapsed = 0;
  private untilBlink = 0;

  // Reserve one full scheduler step for crossing a non-aligned deadline.
  private blinkDelay() {
    return Math.min(5750, 3000 + Math.floor(this.sample() * 3000));
  }
  private glanceAt = 0;
  private x = 0;
  private y = 0;
  private active = false;
  private reduced = false;
  private stalls = 0;

  constructor(
    private readonly write: (frame: MotionFrame) => void,
    private readonly blink: () => void,
    private readonly random: () => number,
  ) {}

  private sample() {
    const n = this.random();
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.5;
  }

  // The caller writes the interaction/sleep pose immediately after suspension.
  reset(active: boolean, reduced: boolean) {
    this.active = active;
    this.reduced = reduced;
    this.stalls = 0;
    this.elapsed = 0;
    this.x = this.y = 0;
    if (!active) return;
    this.write(rest);
    this.untilBlink = this.blinkDelay();
    this.glanceAt = 1500 + this.sample() * 2000;
  }

  tick(ms: number) {
    if (!this.active || !Number.isFinite(ms) || ms <= 0) return;
    // Three consecutive missed frame budgets: keep only blinking until reset.
    if (!this.reduced) {
      this.stalls = ms >= 150 ? this.stalls + 1 : 0;
      if (this.stalls >= 3) {
        this.reduced = true;
        this.write(rest);
      }
    }
    // Drop stale frames after a stall. Never replay missed blinks.
    this.elapsed += Math.min(ms, 250);
    // Count actual foreground time independently of the pose easing cap.
    // A blocked JS thread can only deliver one overdue blink on resumption.
    this.untilBlink -= ms;
    if (this.untilBlink <= 0) {
      this.blink();
      this.untilBlink = this.blinkDelay();
    }
    const age = this.elapsed - this.glanceAt;
    if (this.reduced || age < 0) return;
    if (age >= 2500) {
      this.write(rest);
      this.x = 0;
      this.glanceAt = this.elapsed + 3500 + this.sample() * 4500;
      return;
    }
    if (!this.x) {
      const direction = this.sample();
      this.x = (direction < 0.5 ? -1 : 1) * (0.35 + Math.abs(direction - 0.5) * 0.6);
      this.y = (this.sample() - 0.5) * 0.6;
    }
    const weight = ease(Math.min(1, age / 450, (2500 - age) / 650));
    this.write({
      lookX: this.x * weight,
      lookY: this.y * weight,
      turnDir: this.x * weight * 0.45,
      tailStateIndex: 3,
    });
  }
}
