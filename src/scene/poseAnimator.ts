import * as THREE from 'three';
import type { LocomotionState } from '../core/types';
import type { HumanoidRig } from './humanoidRig';

// Zero-GC scratch buffers & per-rig ungrounded hips height cache
const _solePt = new THREE.Vector3();
const _rawHipsYMap = new WeakMap<HumanoidRig, number>();
const HEEL_LOCAL_Z = 0.062;
const TOE_LOCAL_Z = -0.158;
const SOLE_LOCAL_Y = -0.06;

function dampVal(cur: number, target: number, k: number): number {
  return cur + (target - cur) * k;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Biomechanical joint target buffer for Three.js right-handed space
 * (+X right, +Y up, +Z back, character faces -Z):
 *
 *   SPINE / CHEST / HEAD (+Y pointing UP):
 *     rotation.x < 0 => leans FORWARD (-Z)
 *     rotation.x > 0 => leans BACKWARD (+Z)
 *
 *   HIP / SHOULDER (-Y pointing DOWN):
 *     rotation.x > 0 => swings FORWARD (-Z)
 *     rotation.x < 0 => swings BACKWARD (+Z)
 *
 *   KNEE (-Y hanging shin):
 *     rotation.x <= 0 => bends BACKWARD (+Z) [NEVER POSITIVE!]
 *
 *   ELBOW (-Y hanging forearm):
 *     rotation.x >= 0 => bends FORWARD/UP (-Z) [NEVER NEGATIVE!]
 *
 *   SHOULDER Z (abduction):
 *     Left (-X side):  rotation.z < 0 raises outward
 *     Right (+X side): rotation.z > 0 raises outward
 *
 *   FOOT (-Z toe pointing forward):
 *     rotation.x > 0 => toes lift UP (dorsiflexion)
 *     rotation.x < 0 => toes point DOWN (plantarflexion)
 */
interface PoseTarget {
  hipsY: number;
  hipsZ: number;
  hipsRotX: number;
  hipsRotY: number;
  hipsRotZ: number;
  spineRotX: number;
  spineRotY: number;
  chestRotX: number;
  chestRotY: number;
  headRotX: number;
  headRotY: number;
  clavLZ: number;
  clavRZ: number;
  clavLY: number;
  clavRY: number;
  shLX: number;
  shLY: number;
  shLZ: number;
  elLX: number;
  shRX: number;
  shRY: number;
  shRZ: number;
  elRX: number;
  hipLX: number;
  hipLZ: number;
  knLX: number;
  ftLX: number;
  hipRX: number;
  hipRZ: number;
  knRX: number;
  ftRX: number;
}

const ZERO_POSE: PoseTarget = {
  hipsY: 0.96,
  hipsZ: 0,
  hipsRotX: 0,
  hipsRotY: 0,
  hipsRotZ: 0,
  spineRotX: 0,
  spineRotY: 0,
  chestRotX: 0,
  chestRotY: 0,
  headRotX: 0,
  headRotY: 0,
  clavLZ: 0,
  clavRZ: 0,
  clavLY: 0,
  clavRY: 0,
  shLX: 0,
  shLY: 0,
  shLZ: -0.07, // left arm slight natural outward hang
  elLX: 0.16, // slight relaxed forward elbow curve
  shRX: 0,
  shRY: 0,
  shRZ: 0.07, // right arm slight natural outward hang
  elRX: 0.16,
  hipLX: 0,
  hipLZ: 0,
  knLX: -0.04,
  ftLX: 0,
  hipRX: 0,
  hipRZ: 0,
  knRX: -0.04,
  ftRX: 0,
};

// Reusable pose buffer (zero GC per frame)
const targetPose: PoseTarget = { ...ZERO_POSE };

/**
 * Evaluates anatomically grounded biomechanical poses for every state & clip
 * in Movement Animset Clone, smoothly damped across transitions.
 */
export function updateHumanoidPose(rig: HumanoidRig, state: LocomotionState, dt: number): void {
  Object.assign(targetPose, ZERO_POSE);
  targetPose.hipsY = rig.baseHipsY;

  const t = state.elapsed;
  const st = state.stateTime;
  const dur = Math.max(0.15, state.activeClipDuration);
  const p = clamp(st / dur, 0, 1);
  const ph = state.cyclePhase * Math.PI * 2;
  const speed = state.speedParam;
  const clip = state.activeClipId;

  const breath = Math.sin(t * 2.0);
  const sway = Math.sin(t * 0.9);

  switch (state.activeState) {
    case 'Locomotion': {
      if (speed < 0.05 && (!clip || clip === 'idle')) {
        // Relaxed athletic Idle stance with subtle weight shift & breathing
        targetPose.hipsY = rig.baseHipsY - 0.012 + breath * 0.008;
        targetPose.hipsRotZ = sway * 0.025;
        targetPose.spineRotX = -0.035 + breath * 0.012;
        targetPose.chestRotX = 0.02 - breath * 0.015;
        targetPose.headRotY = Math.sin(t * 0.55) * 0.08;
        targetPose.headRotX = 0.015 + breath * 0.01;
        targetPose.clavLZ = -breath * 0.02;
        targetPose.clavRZ = breath * 0.02;
        targetPose.shLX = 0.05;
        targetPose.shLZ = -0.1 - breath * 0.015;
        targetPose.elLX = 0.28;
        targetPose.shRX = -0.04;
        targetPose.shRZ = 0.1 + breath * 0.015;
        targetPose.elRX = 0.26;
        targetPose.hipLZ = -0.045;
        targetPose.hipRZ = 0.045;
        targetPose.hipLX = 0.04;
        targetPose.hipRX = -0.04;
        targetPose.knLX = -0.08;
        targetPose.knRX = -0.04;
        targetPose.ftLX = 0.04;
        targetPose.ftRX = 0.08;
      } else {
        // Continuous Walk -> Run gait curve blending based on speed
        const runBlend = clamp((speed - 0.42) / 0.5, 0, 1);
        const amp = clamp(speed * 1.15, 0.2, 1.0);
        const isStairs = state.surfaceName === 'Schody' || clip === 'stairs_up' || clip === 'stairs_down';
        const isBack = clip === 'walk_back' || clip === 'run_back';
        const isLeft = clip === 'walk_left' || clip === 'run_left';
        const isRight = clip === 'walk_right' || clip === 'run_right';

        const dirSign = isBack ? -1 : 1;
        const sinL = Math.sin(ph) * dirSign;
        const sinR = Math.sin(ph + Math.PI) * dirSign;
        const cosL = Math.cos(ph) * dirSign;
        const cosR = Math.cos(ph + Math.PI) * dirSign;

        // Lerp biomechanical amplitudes between Walk & Run
        const hipFwdAmp = (0.44 + runBlend * 0.42) * amp; // 25° walk -> 49° run
        const hipBackAmp = (0.32 + runBlend * 0.28) * amp; // -18° walk -> -34° run
        const kneeSwingMax = (1.02 + runBlend * 0.72 + (isStairs ? 0.3 : 0)) * amp; // -58° walk -> -100° run
        const kneeImpact = (0.18 + runBlend * 0.14) * amp;
        const bounceAmp = (0.042 + runBlend * 0.06) * amp;
        const isStairsDown = clip === 'stairs_down';
        const leanForward = isStairsDown
          ? 0.04 * amp
          : -(0.08 + runBlend * 0.22 + (isStairs ? 0.09 : 0)) * amp * dirSign;
        const armSwingAmp = (0.42 + runBlend * 0.48) * amp;
        const baseElbow = 0.42 + runBlend * 1.05; // positive forward bend!

        // Pelvis double-frequency vertical bounce + subtle hip roll & twist
        targetPose.hipsY = rig.baseHipsY - (0.025 + runBlend * 0.035) * amp + Math.abs(Math.sin(ph)) * bounceAmp;
        targetPose.hipsRotY = sinL * (0.11 + runBlend * 0.07) * amp;
        targetPose.hipsRotZ = cosL * 0.04 * amp;

        // Forward athletic lean + counter-rotating upper chest
        targetPose.spineRotX = leanForward * 0.65;
        targetPose.chestRotX = leanForward * 0.35;
        targetPose.spineRotY = -targetPose.hipsRotY * 0.6;
        targetPose.chestRotY = -targetPose.hipsRotY * 0.9;
        targetPose.headRotX = -leanForward * 0.75; // keep eyes locked on horizon

        if (isLeft || isRight) {
          const s = isRight ? 1 : -1;
          targetPose.hipsRotZ = -s * 0.06 * amp;
          targetPose.hipLZ = Math.min(0.05, sinL * 0.32 * amp);
          targetPose.hipRZ = Math.max(-0.05, sinR * 0.32 * amp);
          targetPose.knLX = -Math.max(0.06, Math.max(0, cosL) * 0.55 * amp);
          targetPose.knRX = -Math.max(0.06, Math.max(0, cosR) * 0.55 * amp);
          targetPose.ftLX = -(targetPose.hipLX + targetPose.knLX) * 0.7;
          targetPose.ftRX = -(targetPose.hipRX + targetPose.knRX) * 0.7;
          targetPose.shLZ = -0.22;
          targetPose.shRZ = 0.22;
          targetPose.elLX = 0.55;
          targetPose.elRX = 0.55;
        } else {
          // Asymmetric hip flexion/extension
          targetPose.hipLX = sinL >= 0 ? sinL * hipFwdAmp : sinL * hipBackAmp;
          targetPose.hipRX = sinR >= 0 ? sinR * hipFwdAmp : sinR * hipBackAmp;

          // Anatomically correct NEGATIVE knee bend: peaks during swing recovery + soft stance shock absorb
          const swingL = Math.max(0, -cosL);
          const swingR = Math.max(0, -cosR);
          const stanceL = Math.max(0, cosL) * Math.max(0, sinL);
          const stanceR = Math.max(0, cosR) * Math.max(0, sinR);
          targetPose.knLX = -(swingL * kneeSwingMax + stanceL * kneeImpact + 0.04);
          targetPose.knRX = -(swingR * kneeSwingMax + stanceR * kneeImpact + 0.04);

          // Natural ankle roll: keep stance sole level and push smoothly at toe-off
          targetPose.ftLX = -(targetPose.hipLX + targetPose.knLX) * 0.8 + cosL * 0.12 * amp;
          targetPose.ftRX = -(targetPose.hipRX + targetPose.knRX) * 0.8 + cosR * 0.12 * amp;

          // Contralateral arm swing (right arm forward when left leg forward)
          targetPose.shLX = -sinL * armSwingAmp + runBlend * 0.16 * amp;
          targetPose.shRX = -sinR * armSwingAmp + runBlend * 0.16 * amp;
          targetPose.shLZ = -0.11;
          targetPose.shRZ = 0.11;
          targetPose.elLX = baseElbow + Math.max(0, -sinL) * 0.32 * amp;
          targetPose.elRX = baseElbow + Math.max(0, -sinR) * 0.32 * amp;
        }
      }
      break;
    }

    case 'CrouchBlend': {
      const moving = speed > 0.05;
      const sinL = Math.sin(ph);
      const sinR = Math.sin(ph + Math.PI);
      const cosL = Math.cos(ph);
      const cosR = Math.cos(ph + Math.PI);
      const crouchAmp = moving ? Math.min(1, speed * 1.4) : 0;

      targetPose.hipsY = rig.baseHipsY - 0.31 + (moving ? Math.abs(sinL) * 0.032 : breath * 0.008);
      targetPose.hipsRotY = moving ? sinL * 0.09 * crouchAmp : 0;
      targetPose.spineRotX = -0.34; // lean FORWARD
      targetPose.chestRotX = -0.16;
      targetPose.headRotX = 0.46; // look UP toward horizon
      targetPose.chestRotY = moving ? -sinL * 0.1 * crouchAmp : 0;

      // Thighs forward (+), knees bent BACK (-), feet dorsiflexed (+) flat to floor
      targetPose.hipLX = 0.72 + (moving ? sinL * 0.34 * crouchAmp : 0);
      targetPose.hipRX = 0.72 + (moving ? sinR * 0.34 * crouchAmp : 0);
      targetPose.knLX = -(1.22 + (moving ? Math.max(0, -cosL) * 0.3 * crouchAmp : 0));
      targetPose.knRX = -(1.22 + (moving ? Math.max(0, -cosR) * 0.3 * crouchAmp : 0));
      targetPose.ftLX = -(targetPose.hipLX + targetPose.knLX) * 0.96;
      targetPose.ftRX = -(targetPose.hipRX + targetPose.knRX) * 0.96;

      // Guarded crouch arms with positive elbow flexion
      targetPose.shLX = 0.38 + (moving ? -sinL * 0.22 * crouchAmp : 0);
      targetPose.shRX = 0.38 + (moving ? -sinR * 0.22 * crouchAmp : 0);
      targetPose.shLZ = -0.18;
      targetPose.shRZ = 0.18;
      targetPose.elLX = 0.92;
      targetPose.elRX = 0.92;
      break;
    }

    case 'Jump': {
      // Explosive upward leap drive: dynamic lead knee drive, trailing leg extension, sweeping arms
      const launch = Math.sin(clamp(p / 0.85, 0, 1) * Math.PI * 0.85);
      targetPose.hipsY = rig.baseHipsY - 0.04 + launch * 0.08;
      targetPose.spineRotX = -0.16;
      targetPose.chestRotX = 0.08;
      targetPose.headRotX = 0.06;
      targetPose.clavLZ = -0.16;
      targetPose.clavRZ = 0.16;
      targetPose.shLX = 1.65 * launch + 0.55;
      targetPose.shRX = 1.25 * launch + 0.45;
      targetPose.shLZ = -0.22;
      targetPose.shRZ = 0.22;
      targetPose.elLX = 0.72;
      targetPose.elRX = 0.78;
      // Right knee driven boldly upward, left leg extended back off toes
      targetPose.hipLX = -0.28;
      targetPose.knLX = -0.32;
      targetPose.ftLX = -0.45;
      targetPose.hipRX = 0.92 * launch + 0.28;
      targetPose.knRX = -1.35 * launch - 0.28;
      targetPose.ftRX = -0.28;
      break;
    }

    case 'Fall': {
      // Dynamic airborne tuck preparing cleanly for landing
      const wave = Math.sin(t * 7.5) * 0.09;
      targetPose.hipsY = rig.baseHipsY - 0.02;
      targetPose.spineRotX = -0.14;
      targetPose.headRotX = -0.14;
      targetPose.clavLZ = -0.12;
      targetPose.clavRZ = 0.12;
      targetPose.shLX = 0.52 + wave;
      targetPose.shLZ = -0.78;
      targetPose.elLX = 0.82;
      targetPose.shRX = 0.52 - wave;
      targetPose.shRZ = 0.78;
      targetPose.elRX = 0.82;
      targetPose.hipLX = 0.54;
      targetPose.knLX = -0.92;
      targetPose.hipRX = 0.24;
      targetPose.knRX = -0.58;
      targetPose.ftLX = -0.18;
      targetPose.ftRX = -0.14;
      break;
    }

    case 'Land': {
      // Grounded athletic squat absorbing downward impact cleanly
      const absorb = Math.sin(p * Math.PI);
      targetPose.hipsY = rig.baseHipsY - absorb * 0.36;
      targetPose.spineRotX = -absorb * 0.38;
      targetPose.headRotX = absorb * 0.32;
      targetPose.hipLX = absorb * 0.72;
      targetPose.hipRX = absorb * 0.72;
      targetPose.knLX = -absorb * 1.24;
      targetPose.knRX = -absorb * 1.24;
      targetPose.ftLX = absorb * 0.52;
      targetPose.ftRX = absorb * 0.52;
      targetPose.shLX = absorb * 0.56;
      targetPose.shRX = absorb * 0.56;
      targetPose.shLZ = -0.3;
      targetPose.shRZ = 0.3;
      targetPose.elLX = 0.72;
      targetPose.elRX = 0.72;
      break;
    }

    case 'Slide': {
      // Baseball slide: hips low right on floor, pelvis leaned BACK (+X), front leg extended, back leg tucked under
      const hold = Math.sin(Math.min(1, p * 1.12) * Math.PI);
      targetPose.hipsY = rig.baseHipsY - hold * 0.68;
      targetPose.hipsRotX = hold * 0.72; // lean back!
      targetPose.spineRotX = -hold * 0.28; // curl chin forward
      targetPose.headRotX = -hold * 0.18;
      // Left leg extended straight low forward
      targetPose.hipLX = hold * 0.82;
      targetPose.knLX = -hold * 0.12;
      targetPose.ftLX = hold * 0.28;
      // Right leg tucked tightly beside hip
      targetPose.hipRX = hold * 1.24;
      targetPose.knRX = -hold * 1.85;
      targetPose.ftRX = -hold * 0.12;
      // Arms sweeping out for balance
      targetPose.shLX = -hold * 0.38;
      targetPose.shLZ = -0.62;
      targetPose.elLX = 0.45;
      targetPose.shRX = hold * 0.45;
      targetPose.shRZ = 0.48;
      targetPose.elRX = 0.65;
      break;
    }

    case 'ClimbLedge': {
      // Overhead reach -> pull-up -> knee drive onto ledge (world Y rises smoothly in locomotion.ts)
      const grab = Math.sin(Math.min(1, p * 1.2) * Math.PI);
      const lift = p;
      targetPose.hipsY = rig.baseHipsY - grab * 0.14;
      targetPose.spineRotX = -grab * 0.32;
      targetPose.headRotX = (1 - lift) * 0.32;
      targetPose.clavLZ = -0.22 * grab;
      targetPose.clavRZ = 0.22 * grab;
      targetPose.shLX = 2.45 * (1 - lift * 0.65);
      targetPose.shRX = 2.45 * (1 - lift * 0.65);
      targetPose.elLX = 0.32 + lift * 1.1;
      targetPose.elRX = 0.32 + lift * 1.1;
      targetPose.hipLX = grab * 1.08;
      targetPose.knLX = -grab * 1.5;
      targetPose.hipRX = grab * 0.42;
      targetPose.knRX = -grab * 0.8;
      break;
    }

    case 'GetUp': {
      // Rolling push-up from supine back position (+hipsRotX) up to standing
      const inv = 1 - p;
      targetPose.hipsY = rig.baseHipsY - inv * 0.82;
      targetPose.hipsRotX = inv * 1.48; // starts flat on back (+Z down)
      targetPose.spineRotX = -Math.sin(p * Math.PI) * 0.58;
      targetPose.headRotX = -inv * 0.35;
      targetPose.hipLX = inv * 0.62;
      targetPose.knLX = -inv * 1.08;
      targetPose.ftLX = inv * 0.25;
      targetPose.hipRX = inv * 0.42;
      targetPose.knRX = -inv * 0.78;
      targetPose.ftRX = inv * 0.2;
      targetPose.shLX = inv * 0.95;
      targetPose.shRX = inv * 0.95;
      targetPose.elLX = 0.65;
      targetPose.elRX = 0.65;
      break;
    }

    case 'Interact': {
      const a = Math.sin(p * Math.PI);
      if (clip === 'pick_up') {
        targetPose.hipsY = rig.baseHipsY - a * 0.44;
        targetPose.spineRotX = -a * 0.56; // bend FORWARD!
        targetPose.chestRotX = -a * 0.16;
        targetPose.headRotX = -a * 0.12;
        targetPose.hipLX = a * 0.88;
        targetPose.hipRX = a * 0.88;
        targetPose.knLX = -a * 1.42;
        targetPose.knRX = -a * 1.42;
        targetPose.ftLX = a * 0.52;
        targetPose.ftRX = a * 0.52;
        targetPose.shLX = a * 0.95;
        targetPose.shRX = a * 0.95;
        targetPose.elLX = 0.35;
        targetPose.elRX = 0.35;
      } else if (clip === 'lever_pull') {
        const yank = p < 0.48 ? p / 0.48 : 1 - (p - 0.48) / 0.52;
        targetPose.spineRotX = -0.1 + yank * 0.24; // lean back pulling lever!
        targetPose.chestRotY = -yank * 0.28;
        targetPose.clavRY = -yank * 0.18;
        targetPose.shRX = 1.42 - yank * 0.55;
        targetPose.elRX = 0.22 + yank * 0.95;
        targetPose.shLX = 0.35;
        targetPose.elLX = 0.72;
        targetPose.hipLX = 0.28;
        targetPose.knLX = -0.22;
        targetPose.hipRX = -0.24;
        targetPose.knRX = -0.15;
      } else if (clip === 'open_door') {
        targetPose.spineRotX = -a * 0.08;
        targetPose.chestRotY = a * 0.26;
        targetPose.shRX = a * 1.28;
        targetPose.shRY = -a * 0.22;
        targetPose.elRX = 0.28 + a * 0.45;
        targetPose.shLX = 0.22;
        targetPose.elLX = 0.45;
      } else {
        // Push button reach forward right hand
        targetPose.spineRotX = -a * 0.16;
        targetPose.chestRotY = a * 0.22;
        targetPose.clavRY = a * 0.15;
        targetPose.shRX = a * 1.42;
        targetPose.elRX = 0.18;
        targetPose.shLX = 0.15;
        targetPose.elLX = 0.48;
      }
      break;
    }

    case 'Attack': {
      // Crisp boxing jab / cross with hip+spine+shoulder torque & high opposite guard
      const punchCurve = Math.pow(Math.sin(p * Math.PI), 0.75);
      const isLeft = clip === 'punch_l';
      const s = isLeft ? -1 : 1;

      targetPose.hipsY = rig.baseHipsY - 0.08;
      targetPose.hipsRotY = -s * punchCurve * 0.24;
      targetPose.spineRotY = -s * punchCurve * 0.28;
      targetPose.chestRotY = -s * punchCurve * 0.38;
      targetPose.spineRotX = -0.14 - punchCurve * 0.12; // lean forward into strike
      targetPose.headRotY = s * punchCurve * 0.28; // keep eyes locked on target

      // Athletic boxing stance
      targetPose.hipLX = isLeft ? 0.32 : -0.26;
      targetPose.knLX = -0.32;
      targetPose.hipRX = isLeft ? -0.26 : 0.32;
      targetPose.knRX = -0.32;
      targetPose.ftLX = 0.12;
      targetPose.ftRX = 0.12;

      if (isLeft) {
        targetPose.clavLY = punchCurve * 0.28;
        targetPose.shLX = 1.56 * punchCurve + 0.3;
        targetPose.elLX = (1 - punchCurve) * 1.45 + 0.08; // snap straight!
        // Right guard tight at chin
        targetPose.shRX = 1.05;
        targetPose.shRZ = -0.14;
        targetPose.elRX = 1.72;
      } else {
        targetPose.clavRY = -punchCurve * 0.28;
        targetPose.shRX = 1.56 * punchCurve + 0.3;
        targetPose.elRX = (1 - punchCurve) * 1.45 + 0.08;
        // Left guard tight at chin
        targetPose.shLX = 1.05;
        targetPose.shLZ = 0.14;
        targetPose.elLX = 1.72;
      }
      break;
    }

    case 'Block': {
      targetPose.hipsY = rig.baseHipsY - 0.14;
      targetPose.spineRotX = -0.2;
      targetPose.headRotX = 0.12;
      targetPose.hipLX = 0.32;
      targetPose.knLX = -0.44;
      targetPose.hipRX = -0.24;
      targetPose.knRX = -0.38;
      targetPose.shLX = 1.15;
      targetPose.shLZ = 0.24; // forearms pulled in front of face
      targetPose.elLX = 1.78;
      targetPose.shRX = 1.15;
      targetPose.shRZ = -0.24;
      targetPose.elRX = 1.78;
      break;
    }

    case 'HitReact': {
      const hit = Math.sin(p * Math.PI);
      targetPose.hipsZ = hit * 0.18;
      targetPose.spineRotX = hit * 0.42; // whip torso BACKWARD (+X)
      targetPose.chestRotX = hit * 0.22;
      targetPose.headRotX = hit * 0.32;
      targetPose.shLX = -hit * 0.35;
      targetPose.shLZ = -0.68;
      targetPose.elLX = 0.85;
      targetPose.shRX = -hit * 0.35;
      targetPose.shRZ = 0.68;
      targetPose.elRX = 0.85;
      targetPose.hipLX = hit * 0.2;
      targetPose.knLX = -hit * 0.28;
      break;
    }

    case 'Knockdown': {
      // Hard backward fall resting flat on back (+Z down) with knees raised naturally
      const k = Math.min(1, p * 1.45);
      const ease = 1 - Math.pow(1 - k, 3);
      targetPose.hipsY = rig.baseHipsY - ease * 0.83;
      targetPose.hipsRotX = ease * 1.54; // back flat on ground
      targetPose.spineRotX = -ease * 0.06;
      targetPose.headRotX = -ease * 0.22;
      targetPose.shLX = -ease * 0.22;
      targetPose.shLZ = -0.82 * ease;
      targetPose.elLX = 0.45;
      targetPose.shRX = -ease * 0.18;
      targetPose.shRZ = 0.85 * ease;
      targetPose.elRX = 0.5;
      targetPose.hipLX = ease * 0.48;
      targetPose.knLX = -ease * 0.72;
      targetPose.ftLX = ease * 0.24;
      targetPose.hipRX = ease * 0.24;
      targetPose.knRX = -ease * 0.28;
      targetPose.ftRX = ease * 0.06;
      break;
    }

    case 'Death': {
      const d = Math.min(1, p * 1.3);
      const ease = 1 - Math.pow(1 - d, 3);
      targetPose.hipsY = rig.baseHipsY - ease * 0.84;
      targetPose.hipsRotX = ease * 1.55;
      targetPose.hipsRotZ = ease * 0.12;
      targetPose.headRotY = ease * 0.42;
      targetPose.shLX = -ease * 0.15;
      targetPose.shLZ = -0.95 * ease;
      targetPose.elLX = 0.35;
      targetPose.shRX = ease * 0.12;
      targetPose.shRZ = 1.05 * ease;
      targetPose.elRX = 0.38;
      targetPose.hipLX = 0.22 * ease;
      targetPose.knLX = -0.26 * ease;
      targetPose.ftLX = 0.08 * ease;
      targetPose.hipRX = 0.14 * ease;
      targetPose.knRX = -0.18 * ease;
      targetPose.ftRX = 0.06 * ease;
      break;
    }
  }

  // Carrying crate overrides forearms naturally
  if (state.cubePickedUp && state.activeState !== 'Death' && state.activeState !== 'Knockdown') {
    targetPose.shLX = 0.72;
    targetPose.shRX = 0.72;
    targetPose.shLZ = 0.1;
    targetPose.shRZ = -0.1;
    targetPose.elLX = 0.96;
    targetPose.elRX = 0.96;
  }

  // Safety clamps guaranteeing knees never bend forward and elbows never hyper-extend
  targetPose.knLX = Math.min(0, targetPose.knLX);
  targetPose.knRX = Math.min(0, targetPose.knRX);
  targetPose.elLX = Math.max(0, targetPose.elLX);
  targetPose.elRX = Math.max(0, targetPose.elRX);

  // Single Math.exp() damping factor computed once per frame (replaces 31 exp() calls)
  const lam = state.activeState === 'Attack' || state.activeState === 'HitReact' ? 24 : 15;
  const k = 1 - Math.exp(-lam * dt);
  const prevRawHipsY = _rawHipsYMap.get(rig) ?? rig.baseHipsY;
  const nextRawHipsY = dampVal(prevRawHipsY, targetPose.hipsY, k);
  _rawHipsYMap.set(rig, nextRawHipsY);

  rig.hips.position.y = nextRawHipsY;
  rig.hips.position.z = dampVal(rig.hips.position.z, targetPose.hipsZ, k);
  rig.hips.rotation.x = dampVal(rig.hips.rotation.x, targetPose.hipsRotX, k);
  rig.hips.rotation.y = dampVal(rig.hips.rotation.y, targetPose.hipsRotY, k);
  rig.hips.rotation.z = dampVal(rig.hips.rotation.z, targetPose.hipsRotZ, k);

  rig.spine.rotation.x = dampVal(rig.spine.rotation.x, targetPose.spineRotX, k);
  rig.spine.rotation.y = dampVal(rig.spine.rotation.y, targetPose.spineRotY, k);
  rig.chest.rotation.x = dampVal(rig.chest.rotation.x, targetPose.chestRotX, k);
  rig.chest.rotation.y = dampVal(rig.chest.rotation.y, targetPose.chestRotY, k);
  rig.head.rotation.x = dampVal(rig.head.rotation.x, targetPose.headRotX, k);
  rig.head.rotation.y = dampVal(rig.head.rotation.y, targetPose.headRotY, k);

  rig.clavicleL.rotation.z = dampVal(rig.clavicleL.rotation.z, targetPose.clavLZ, k);
  rig.clavicleL.rotation.y = dampVal(rig.clavicleL.rotation.y, targetPose.clavLY, k);
  rig.clavicleR.rotation.z = dampVal(rig.clavicleR.rotation.z, targetPose.clavRZ, k);
  rig.clavicleR.rotation.y = dampVal(rig.clavicleR.rotation.y, targetPose.clavRY, k);

  rig.shoulderL.rotation.x = dampVal(rig.shoulderL.rotation.x, targetPose.shLX, k);
  rig.shoulderL.rotation.y = dampVal(rig.shoulderL.rotation.y, targetPose.shLY, k);
  rig.shoulderL.rotation.z = dampVal(rig.shoulderL.rotation.z, targetPose.shLZ, k);
  rig.elbowL.rotation.x = dampVal(rig.elbowL.rotation.x, targetPose.elLX, k);

  rig.shoulderR.rotation.x = dampVal(rig.shoulderR.rotation.x, targetPose.shRX, k);
  rig.shoulderR.rotation.y = dampVal(rig.shoulderR.rotation.y, targetPose.shRY, k);
  rig.shoulderR.rotation.z = dampVal(rig.shoulderR.rotation.z, targetPose.shRZ, k);
  rig.elbowR.rotation.x = dampVal(rig.elbowR.rotation.x, targetPose.elRX, k);

  rig.hipL.rotation.x = dampVal(rig.hipL.rotation.x, targetPose.hipLX, k);
  rig.hipL.rotation.z = dampVal(rig.hipL.rotation.z, targetPose.hipLZ, k);
  rig.kneeL.rotation.x = dampVal(rig.kneeL.rotation.x, targetPose.knLX, k);
  rig.footL.rotation.x = dampVal(rig.footL.rotation.x, targetPose.ftLX, k);

  rig.hipR.rotation.x = dampVal(rig.hipR.rotation.x, targetPose.hipRX, k);
  rig.hipR.rotation.z = dampVal(rig.hipR.rotation.z, targetPose.hipRZ, k);
  rig.kneeR.rotation.x = dampVal(rig.kneeR.rotation.x, targetPose.knRX, k);
  rig.footR.rotation.x = dampVal(rig.footR.rotation.x, targetPose.ftRX, k);

  // Procedural FK foot-to-ground locking (only traverses skeleton matrix hierarchy when needed)
  if (state.isGrounded) {
    const floorLockState =
      state.activeState === 'Locomotion' ||
      state.activeState === 'CrouchBlend' ||
      state.activeState === 'Land' ||
      state.activeState === 'Interact' ||
      state.activeState === 'Attack' ||
      state.activeState === 'Block' ||
      state.activeState === 'HitReact';
    const slideLock = state.activeState === 'Slide';

    if (floorLockState || slideLock) {
      rig.root.updateMatrixWorld(true);
      const rootY = rig.root.position.y;
      let lowestY = Infinity;

      _solePt.set(0, SOLE_LOCAL_Y, HEEL_LOCAL_Z);
      rig.footL.localToWorld(_solePt);
      if (_solePt.y - rootY < lowestY) lowestY = _solePt.y - rootY;

      _solePt.set(0, SOLE_LOCAL_Y, TOE_LOCAL_Z);
      rig.footL.localToWorld(_solePt);
      if (_solePt.y - rootY < lowestY) lowestY = _solePt.y - rootY;

      _solePt.set(0, SOLE_LOCAL_Y, HEEL_LOCAL_Z);
      rig.footR.localToWorld(_solePt);
      if (_solePt.y - rootY < lowestY) lowestY = _solePt.y - rootY;

      _solePt.set(0, SOLE_LOCAL_Y, TOE_LOCAL_Z);
      rig.footR.localToWorld(_solePt);
      if (_solePt.y - rootY < lowestY) lowestY = _solePt.y - rootY;

      if (floorLockState && Number.isFinite(lowestY)) {
        rig.hips.position.y -= clamp(lowestY, -0.35, 0.35);
      } else if (slideLock && lowestY < 0 && Number.isFinite(lowestY)) {
        rig.hips.position.y -= clamp(lowestY, -0.14, 0);
      }
    }
  }
}
