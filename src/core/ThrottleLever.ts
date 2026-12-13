/** Top of the WEP zone on the throttle lever (110%). */
export const WEP_LEVER_MAX = 1.1;

/**
 * The player's throttle lever, War Thunder style:
 * 0..1 is normal power. If the aircraft has WEP, the lever can go on to 110%,
 * but it stops at 100% first: release the throttle-up key and press it again to enter WEP.
 */
export class ThrottleLever {
  /** Lever position: 0..1 normal, above 1 = WEP zone. */
  value = 0.8;
  private atDetent = false;

  constructor(
    public hasWep: boolean,
    /** Lever travel per second while the key is held. */
    private readonly rate = 1,
  ) {}

  /** @param axis +1 throttle up held, -1 throttle down held, 0 neither. */
  update(dt: number, axis: number): void {
    if (axis > 0) {
      if (this.value < 1) {
        this.value = Math.min(1, this.value + this.rate * dt);
        if (this.value >= 1) this.atDetent = true;
      } else if (this.hasWep && !this.atDetent) {
        this.value = Math.min(WEP_LEVER_MAX, this.value + this.rate * dt);
      }
    } else {
      this.atDetent = false;
      if (axis < 0) this.value = Math.max(0, this.value - this.rate * dt);
    }
    if (!this.hasWep) this.value = Math.min(this.value, 1);
  }

  /** Engine throttle, 0..1. */
  get throttle(): number {
    return Math.min(1, this.value);
  }

  /** The lever is in the WEP zone. */
  get wep(): boolean {
    return this.hasWep && this.value > 1 + 1e-6;
  }

  set(value: number): void {
    this.value = value;
    this.atDetent = false;
  }
}
