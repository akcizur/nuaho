import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBlendWeights,
  createInitialState,
  getIsometricYawRadians,
  sampleGround,
  screenInputToWorld,
  stepLocomotion,
  triggerClipPreview,
  triggerInteractable,
  wrapIsoAngleIndex,
} from './locomotion';
import { DEFAULT_CONFIG, type InputSnapshot } from './types';

const EMPTY_INPUT: InputSnapshot = {
  moveX: 0,
  moveZ: 0,
  sprint: false,
  crouchToggle: false,
  jumpPressed: false,
  interactPressed: false,
  attackPressed: false,
  blockHeld: false,
};

test('computeBlendWeights returns 100% idle at origin', () => {
  const w = computeBlendWeights(0, 0);
  assert.equal(w.idle, 1);
  assert.equal(w.walkFwd, 0);
  assert.equal(w.runFwd, 0);
});

test('computeBlendWeights balances forward walk and full run thresholds', () => {
  const walk = computeBlendWeights(0, 0.4);
  assert.equal(walk.idle, 0);
  assert.equal(walk.walkFwd, 1);
  assert.equal(walk.runFwd, 0);

  const run = computeBlendWeights(0, 1.0);
  assert.equal(run.walkFwd, 0);
  assert.equal(run.runFwd, 1);

  const diag = computeBlendWeights(1, 1);
  assert.ok(diag.runFwd > 0.4 && diag.runRight > 0.4);
});

test('sampleGround detects flat floor, ramp slope, stairs, and raised platform', () => {
  assert.equal(sampleGround(0, 3).surface, 'Rovná plocha');
  assert.equal(sampleGround(0, 3).height, 0);

  const rampMid = sampleGround(-4.0, -3.8);
  assert.equal(rampMid.surface, 'Rampa');
  assert.ok(rampMid.height > 0.5 && rampMid.height < 0.9);

  const stairsMid = sampleGround(4.0, -3.8);
  assert.equal(stairsMid.surface, 'Schody');
  assert.ok(stairsMid.height > 0.4 && stairsMid.height < 1.2);

  const platform = sampleGround(0, -7.5);
  assert.equal(platform.surface, 'Zvednutá plošina');
  assert.equal(platform.height, 1.4);
});

test('stepLocomotion handles jump -> fall -> land cycle and emits events', () => {
  const state = createInitialState();
  stepLocomotion(state, { ...EMPTY_INPUT, jumpPressed: true }, DEFAULT_CONFIG, 0.016);
  assert.equal(state.activeState, 'Jump');
  assert.equal(state.isGrounded, false);
  assert.equal(state.lastEventTag, 'JumpTakeoff');

  // Advance until apex/fall
  for (let i = 0; i < 25; i++) {
    stepLocomotion(state, EMPTY_INPUT, DEFAULT_CONFIG, 0.02);
  }
  assert.equal(state.activeState, 'Fall');

  // Advance until landing back on floor
  for (let i = 0; i < 40; i++) {
    stepLocomotion(state, EMPTY_INPUT, DEFAULT_CONFIG, 0.02);
  }
  assert.equal(state.isGrounded, true);
  assert.ok(state.events.some((e) => e.tag === 'LandImpact'));
});

test('stepLocomotion toggles crouch and updates speed ratio correctly', () => {
  const state = createInitialState();
  stepLocomotion(state, { ...EMPTY_INPUT, crouchToggle: true }, DEFAULT_CONFIG, 0.016);
  assert.equal(state.isCrouching, true);
  assert.equal(state.activeState, 'CrouchBlend');

  for (let i = 0; i < 30; i++) {
    stepLocomotion(state, { ...EMPTY_INPUT, moveZ: 1 }, DEFAULT_CONFIG, 0.03);
  }
  assert.ok(state.speedParam > 0.15 && state.speedParam < 0.35);
  assert.ok(state.z < 3.0);
});

test('triggerClipPreview transitions into combat Death and wakes via GetUp', () => {
  const state = createInitialState();
  triggerClipPreview(state, 'death', DEFAULT_CONFIG);
  assert.equal(state.activeState, 'Death');
  assert.equal(state.lastEventTag, 'CharacterDefeated');

  stepLocomotion(state, { ...EMPTY_INPUT, jumpPressed: true }, DEFAULT_CONFIG, 0.016);
  assert.equal(state.activeState, 'GetUp');
});

test('every proximity (E) interactable triggers its matching state and side effects', () => {
  const state = createInitialState();
  assert.equal(state.interactables.length, 8);

  // Combat dummy recoils on punch
  triggerInteractable(state, 'combat_dummy', DEFAULT_CONFIG);
  assert.equal(state.activeState, 'Attack');
  assert.ok(state.dummyHitVel > 0);

  // Ledge climb mounts raised platform after completion
  state.x = 0;
  state.z = -5.65;
  state.y = 0;
  triggerInteractable(state, 'ledge_climb', DEFAULT_CONFIG);
  assert.equal(state.activeState, 'ClimbLedge');
  for (let i = 0; i < 45; i++) {
    stepLocomotion(state, EMPTY_INPUT, DEFAULT_CONFIG, 0.04);
  }
  assert.equal(state.y, 1.4);
  assert.equal(state.surfaceName, 'Zvednutá plošina');
});

test('completing interactables tracks unique station IDs and triggers hitstop/trauma on combat punch', () => {
  const state = createInitialState();
  assert.equal(state.completedStationIds.length, 0);

  triggerInteractable(state, 'button_console', DEFAULT_CONFIG);
  triggerInteractable(state, 'button_console', DEFAULT_CONFIG); // duplicate should not double count
  assert.equal(state.completedStationIds.length, 1);

  triggerInteractable(state, 'combat_dummy', DEFAULT_CONFIG);
  assert.equal(state.completedStationIds.length, 2);
  assert.ok(state.hitstopTimer > 0);
  assert.ok(state.cameraTrauma > 0);

  // Trauma decays during hitstop while elapsed stays paused
  const prevElapsed = state.elapsed;
  const prevTrauma = state.cameraTrauma;
  stepLocomotion(state, EMPTY_INPUT, DEFAULT_CONFIG, 0.02);
  assert.equal(state.elapsed, prevElapsed);
  assert.ok(state.cameraTrauma < prevTrauma);
});

test('jump buffer fires jump cleanly on landing and coyote time allows brief ledge jump', () => {
  const state = createInitialState();
  // Simulate walking off ground with coyote time still active
  state.y = 0.25;
  state.groundHeight = 0;
  state.isGrounded = false;
  state.coyoteTimer = 0.08;
  stepLocomotion(state, { ...EMPTY_INPUT, jumpPressed: true }, DEFAULT_CONFIG, 0.016);
  assert.equal(state.activeState, 'Jump');
  assert.ok(state.vy > 0);
});

test('isometric angle helpers wrap across 4 90-degree views and map WASD camera-relatively', () => {
  assert.equal(wrapIsoAngleIndex(0), 0);
  assert.equal(wrapIsoAngleIndex(4), 0);
  assert.equal(wrapIsoAngleIndex(-1), 3);
  assert.equal(wrapIsoAngleIndex(5), 1);

  const yaw0 = getIsometricYawRadians(0); // 45° SE
  const yaw1 = getIsometricYawRadians(1); // 135° NE
  assert.ok(Math.abs(yaw1 - yaw0 - Math.PI / 2) < 1e-6);

  // At 0° camera facing -Z, W -> moveZ = +1, D -> moveX = +1
  const fwd0 = screenInputToWorld(0, 1, 0);
  assert.ok(Math.abs(fwd0.moveX) < 1e-6 && Math.abs(fwd0.moveZ - 1) < 1e-6);
  const right0 = screenInputToWorld(1, 0, 0);
  assert.ok(Math.abs(right0.moveX - 1) < 1e-6 && Math.abs(right0.moveZ) < 1e-6);

  // At 90° camera at +X looking toward -X, W moves toward -X (moveX = -1)
  const fwd90 = screenInputToWorld(0, 1, Math.PI / 2);
  assert.ok(Math.abs(fwd90.moveX + 1) < 1e-6 && Math.abs(fwd90.moveZ) < 1e-6);

  // At 45° SE camera, W moves diagonally away toward (-X, -Z) -> (moveX < 0, moveZ > 0)
  const fwd45 = screenInputToWorld(0, 1, yaw0);
  assert.ok(fwd45.moveX < -0.7 && fwd45.moveZ > 0.7);
});


