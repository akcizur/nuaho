export type MotionBlurQuality = 'Full' | 'HalfRes' | 'Off';

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface CameraTransitionConfig {
  duration: number;       // seconds (0.05..1.0), default 0.25
  blurScale: number;      // 1..30, default 6.0
  blurMax: number;        // 0..1, default 0.35
  blurResponse: number;   // 1..30, default 12.0
  blurEnabled: boolean;   // master toggle, default true
  frameBudgetMs: number;  // > this -> HalfRes, default 16.6
  lowEndFrameMs: number;  // > this -> Off, default 33.0
}

export const DEFAULT_TRANSITION_CONFIG: CameraTransitionConfig = {
  duration: 0.25,
  blurScale: 6.0,
  blurMax: 0.35,
  blurResponse: 12.0,
  blurEnabled: true,
  frameBudgetMs: 16.6,
  lowEndFrameMs: 33.0,
};

export function smoothstep01(u: number): number {
  const c = u < 0 ? 0 : u > 1 ? 1 : u;
  return c * c * (3 - 2 * c);
}

export function quatFromYawRad(yawRad: number, out: Quat = { x: 0, y: 0, z: 0, w: 1 }): Quat {
  const half = yawRad * 0.5;
  out.x = 0;
  out.y = Math.sin(half);
  out.z = 0;
  out.w = Math.cos(half);
  return out;
}

export function yawRadFromQuat(q: Quat): number {
  return 2 * Math.atan2(q.y, q.w);
}

export function quatAngleDeg(a: Quat, b: Quat): number {
  const dot = Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w);
  const clamped = dot > 1 ? 1 : dot;
  return ((2 * Math.acos(clamped)) * 180) / Math.PI;
}

/**
 * Shortest-path quaternion spherical linear interpolation (zero allocations).
 */
export function slerpQuat(a: Quat, b: Quat, t: number, out: Quat): Quat {
  let bx = b.x;
  let by = b.y;
  let bz = b.z;
  let bw = b.w;

  let cosHalfTheta = a.x * bx + a.y * by + a.z * bz + a.w * bw;
  if (cosHalfTheta < 0) {
    cosHalfTheta = -cosHalfTheta;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }

  if (cosHalfTheta >= 0.9999) {
    out.x = a.x + (bx - a.x) * t;
    out.y = a.y + (by - a.y) * t;
    out.z = a.z + (bz - a.z) * t;
    out.w = a.w + (bw - a.w) * t;
  } else {
    const halfTheta = Math.acos(Math.min(1, cosHalfTheta));
    const sinHalfTheta = Math.sqrt(1 - cosHalfTheta * cosHalfTheta);
    const ratioA = Math.sin((1 - t) * halfTheta) / sinHalfTheta;
    const ratioB = Math.sin(t * halfTheta) / sinHalfTheta;
    out.x = a.x * ratioA + bx * ratioB;
    out.y = a.y * ratioA + by * ratioB;
    out.z = a.z * ratioA + bz * ratioB;
    out.w = a.w * ratioA + bw * ratioB;
  }

  const len = Math.hypot(out.x, out.y, out.z, out.w) || 1;
  out.x /= len;
  out.y /= len;
  out.z /= len;
  out.w /= len;
  return out;
}

export function resolveBlurTier(
  avgFrameMs: number,
  frameBudgetMs = 16.6,
  lowEndFrameMs = 33.0
): MotionBlurQuality {
  if (avgFrameMs > lowEndFrameMs) return 'Off';
  if (avgFrameMs > frameBudgetMs) return 'HalfRes';
  return 'Full';
}

export function computeBlurTarget(
  angularVelDegPerSec: number,
  blurScale: number,
  blurMax: number
): number {
  const raw = angularVelDegPerSec * blurScale * 0.001;
  return raw < 0 ? 0 : raw > blurMax ? blurMax : raw;
}

/**
 * Hor+ vertical FOV helper for ultra-wide (21:9, 32:9) perspective verification.
 */
export function verticalFovForAspect(horizFovDeg: number, aspect: number): number {
  const h = (horizFovDeg * Math.PI) / 180;
  return ((2 * Math.atan(Math.tan(h * 0.5) / Math.max(0.1, aspect))) * 180) / Math.PI;
}

/**
 * Allocation-free Slerp transition + angular-velocity motion blur + EMA budget monitor.
 */
export class CameraTransitionEngine {
  readonly startQuat: Quat;
  readonly targetQuat: Quat;
  readonly currentQuat: Quat;
  readonly prevQuat: Quat;

  elapsed = 0;
  transitioning = false;
  blurCurrent = 0;
  avgFrameMs = 16.6;
  tier: MotionBlurQuality = 'Full';
  snapCount = 0;

  constructor(initialYawRad: number) {
    this.startQuat = quatFromYawRad(initialYawRad);
    this.targetQuat = { ...this.startQuat };
    this.currentQuat = { ...this.startQuat };
    this.prevQuat = { ...this.startQuat };
  }

  /**
   * Starts or smoothly interrupts a yaw transition from the current orientation.
   */
  snapToYaw(targetYawRad: number): void {
    this.startQuat.x = this.currentQuat.x;
    this.startQuat.y = this.currentQuat.y;
    this.startQuat.z = this.currentQuat.z;
    this.startQuat.w = this.currentQuat.w;
    quatFromYawRad(targetYawRad, this.targetQuat);
    this.elapsed = 0;
    this.transitioning = true;
    this.snapCount += 1;
  }

  /**
   * Zero-allocation per-frame update.
   */
  update(dtSec: number, config: CameraTransitionConfig): {
    yawRad: number;
    blurIntensity: number;
    blurActive: boolean;
    tier: MotionBlurQuality;
    angularVelDegPerSec: number;
  } {
    const dt = dtSec > 1e-4 ? dtSec : 1e-4;

    // Frame-budget EMA monitoring
    this.avgFrameMs += (dt * 1000 - this.avgFrameMs) * 0.1;
    this.tier = resolveBlurTier(this.avgFrameMs, config.frameBudgetMs, config.lowEndFrameMs);

    if (this.transitioning) {
      const duration = Math.max(0.05, config.duration);
      this.elapsed += dt;
      const u = Math.min(1, this.elapsed / duration);
      const e = smoothstep01(u);
      slerpQuat(this.startQuat, this.targetQuat, e, this.currentQuat);
      if (u >= 1) {
        this.transitioning = false;
        this.currentQuat.x = this.targetQuat.x;
        this.currentQuat.y = this.targetQuat.y;
        this.currentQuat.z = this.targetQuat.z;
        this.currentQuat.w = this.targetQuat.w;
      }
    }

    const angularVelDegPerSec = quatAngleDeg(this.currentQuat, this.prevQuat) / dt;
    const blurTarget = computeBlurTarget(angularVelDegPerSec, config.blurScale, config.blurMax);
    const alpha = 1 - Math.exp(-config.blurResponse * dt);
    this.blurCurrent += (blurTarget - this.blurCurrent) * alpha;

    this.prevQuat.x = this.currentQuat.x;
    this.prevQuat.y = this.currentQuat.y;
    this.prevQuat.z = this.currentQuat.z;
    this.prevQuat.w = this.currentQuat.w;

    const blurActive = config.blurEnabled && this.tier !== 'Off' && this.blurCurrent > 0.002;
    return {
      yawRad: yawRadFromQuat(this.currentQuat),
      blurIntensity: blurActive ? this.blurCurrent : 0,
      blurActive,
      tier: this.tier,
      angularVelDegPerSec,
    };
  }
}
