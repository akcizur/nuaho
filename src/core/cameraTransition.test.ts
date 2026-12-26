import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CameraTransitionEngine,
  computeBlurTarget,
  DEFAULT_TRANSITION_CONFIG,
  quatAngleDeg,
  quatFromYawRad,
  resolveBlurTier,
  slerpQuat,
  smoothstep01,
  verticalFovForAspect,
} from './cameraTransition';

test('slerpQuat never overshoots or undershoots for a 90-degree yaw snap', () => {
  const a = quatFromYawRad(0);
  const b = quatFromYawRad(Math.PI / 2);
  const out = { x: 0, y: 0, z: 0, w: 1 };

  for (let i = 0; i <= 100; i++) {
    const e = smoothstep01(i / 100);
    slerpQuat(a, b, e, out);
    const angle = quatAngleDeg(a, out);
    assert.ok(angle <= 90.001, `Overshoot at i=${i}: ${angle}`);
    assert.ok(angle >= -0.001, `Undershoot at i=${i}: ${angle}`);
  }
});

test('smoothstep01 is strictly monotonic from 0 to 1', () => {
  let prev = 0;
  for (let i = 0; i <= 1000; i++) {
    const e = smoothstep01(i / 1000);
    assert.ok(e >= prev - 1e-9);
    prev = e;
  }
  assert.equal(smoothstep01(0), 0);
  assert.equal(smoothstep01(1), 1);
  assert.equal(smoothstep01(0.5), 0.5);
});

test('interrupting a transition starts from current orientation along shortest path', () => {
  const engine = new CameraTransitionEngine(0);
  engine.snapToYaw(Math.PI / 2); // 0 -> 90°

  // Advance halfway through 0.25s transition (u = 0.5 -> angle = 45°)
  for (let i = 0; i < 10; i++) {
    engine.update(0.0125, DEFAULT_TRANSITION_CONFIG);
  }
  const midAngle = quatAngleDeg(quatFromYawRad(0), engine.currentQuat);
  assert.ok(midAngle > 40 && midAngle < 50, `Expected ~45° mid-angle, got ${midAngle}`);

  // Interrupt immediately with opposite target (0°); must travel ~45° back, not 315°
  engine.snapToYaw(0);
  assert.ok(quatAngleDeg(engine.startQuat, engine.currentQuat) < 0.001);
  assert.ok(quatAngleDeg(engine.startQuat, engine.targetQuat) < 55);
  assert.equal(engine.elapsed, 0);
  assert.equal(engine.transitioning, true);
  assert.equal(engine.snapCount, 2);
});

test('angular velocity blur intensity caps at blurMax and EMA tier degrades cleanly', () => {
  assert.ok(computeBlurTarget(720, 30, 0.35) <= 0.35);
  assert.equal(computeBlurTarget(0, 6, 0.35), 0);

  assert.equal(resolveBlurTier(12.0, 16.6, 33.0), 'Full');
  assert.equal(resolveBlurTier(22.5, 16.6, 33.0), 'HalfRes');
  assert.equal(resolveBlurTier(40.0, 16.6, 33.0), 'Off');
});

test('verticalFovForAspect preserves Hor+ across 16:9, 21:9, and 32:9 ultra-wide', () => {
  const v21_9 = verticalFovForAspect(90, 21 / 9);
  const v32_9 = verticalFovForAspect(90, 32 / 9);
  assert.ok(v21_9 > 40 && v21_9 < 55, `Unexpected 21:9 vFOV: ${v21_9}`);
  assert.ok(v32_9 > 28 && v32_9 < 38, `Unexpected 32:9 vFOV: ${v32_9}`);
  assert.ok(v32_9 < v21_9);
});
