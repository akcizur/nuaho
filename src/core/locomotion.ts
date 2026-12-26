import { ANIMATION_CLIP_MAP } from './catalog';
import type {
  AnimatorStateId,
  BlendWeights,
  HudSnapshot,
  InputSnapshot,
  InteractableItem,
  LocomotionState,
  MovementConfig,
} from './types';

export const WORLD_BOUND_X = 11.5;
export const WORLD_BOUND_Z = 11.5;

// DemoCourse layout constants shared between pure collision/ground math and Three.js meshes
export const COURSE = {
  // Ramp leading up to the raised platform (west side)
  ramp: { xMin: -5.2, xMax: -2.8, zMin: -6.0, zMax: -1.6, topY: 1.4 },
  // Raised platform / ledge (north side)
  platform: { xMin: -5.2, xMax: 5.2, zMin: -9.0, zMax: -6.0, topY: 1.4 },
  // Stairs leading up to the raised platform (east side)
  stairs: { xMin: 2.8, xMax: 5.2, zMin: -6.0, zMax: -1.6, steps: 7, topY: 1.4 },
  // Hinged door wall frame (east-center zone — clear of stairs xMax=5.2)
  doorWall: { x: 6.5, z: -2.2, width: 2.4, openingHalfWidth: 0.78 },
} as const;

export const ISOMETRIC_ANGLES = [
  { index: 0, label: '45°', compass: 'JV', yawRad: Math.PI * 0.25 },
  { index: 1, label: '135°', compass: 'SV', yawRad: Math.PI * 0.75 },
  { index: 2, label: '225°', compass: 'SZ', yawRad: Math.PI * 1.25 },
  { index: 3, label: '315°', compass: 'JZ', yawRad: Math.PI * 1.75 },
] as const;

export function wrapIsoAngleIndex(index: number): 0 | 1 | 2 | 3 {
  return (((index % 4) + 4) % 4) as 0 | 1 | 2 | 3;
}

export function getIsometricYawRadians(index: number): number {
  return ISOMETRIC_ANGLES[wrapIsoAngleIndex(index)].yawRad;
}

/**
 * Converts screen-relative WASD input (screenX: right +, screenY: up +)
 * into stepLocomotion world input (moveX: +X world, moveZ: -Z world)
 * for an orthographic isometric camera orbiting at camYaw.
 */
export function screenInputToWorld(
  screenX: number,
  screenY: number,
  camYaw: number
): { moveX: number; moveZ: number } {
  const c = Math.cos(camYaw);
  const s = Math.sin(camYaw);
  return {
    moveX: screenX * c - screenY * s,
    moveZ: screenX * s + screenY * c,
  };
}

export function createInitialInteractables(): InteractableItem[] {
  return [
    {
      id: 'button_console',
      kind: 'button',
      label: 'Ovládací tlačítko',
      actionLabel: 'Stisknout',
      x: -2.8,
      y: 0,
      z: 2.0,
      anchorY: 1.48,
      radius: 1.95,
      active: false,
      clipId: 'push_button',
    },
    {
      id: 'pickup_crate',
      kind: 'pickup',
      label: 'Testovací bedna',
      actionLabel: 'Zvednout',
      x: 0.0,
      y: 0,
      z: -3.2,
      anchorY: 0.72,
      radius: 1.95,
      active: false,
      clipId: 'pick_up',
    },
    {
      id: 'lever_station',
      kind: 'lever',
      label: 'Páka rampy',
      actionLabel: 'Zatáhnout',
      x: 2.8,
      y: 0,
      z: 2.0,
      anchorY: 1.56,
      radius: 1.95,
      active: false,
      clipId: 'lever_pull',
    },
    {
      id: 'demo_door',
      kind: 'door',
      label: 'Dveře s rámem',
      actionLabel: 'Otevřít',
      x: 6.5,
      y: 0,
      z: -1.35,
      anchorY: 2.42,
      radius: 2.2,
      active: false,
      clipId: 'open_door',
    },
    {
      id: 'ledge_climb',
      kind: 'ledge',
      label: 'Římsa plošiny',
      actionLabel: 'Vyšvihnout',
      x: 0.0,
      y: 0,
      z: -5.65,
      anchorY: 1.66,
      radius: 2.1,
      active: false,
      clipId: 'climb_ledge',
    },
    {
      id: 'slide_gate',
      kind: 'slide',
      label: 'Brána skluzu',
      actionLabel: 'Sklouznout',
      x: -5.8,
      y: 0,
      z: -0.7,
      anchorY: 1.62,
      radius: 2.15,
      active: false,
      clipId: 'slide',
    },
    {
      id: 'combat_dummy',
      kind: 'combat',
      label: 'Boxovací trenažér',
      actionLabel: 'Udeřit',
      x: 4.9,
      y: 0,
      z: 0.65,
      anchorY: 1.94,
      radius: 2.15,
      active: false,
      clipId: 'punch_l',
    },
    {
      id: 'impact_pad',
      kind: 'knockdown',
      label: 'Podložka pádu',
      actionLabel: 'Sražení / Vstát',
      x: -2.2,
      y: 0,
      z: 4.5,
      anchorY: 0.42,
      radius: 1.85,
      active: false,
      clipId: 'knockdown',
    },
  ];
}

export function createInitialState(): LocomotionState {
  return {
    x: 0,
    y: 0,
    z: 3.2,
    yaw: 0, // facing -Z toward obstacles
    vx: 0,
    vy: 0,
    vz: 0,
    lastRootDeltaX: 0,
    lastRootDeltaZ: 0,
    speedParam: 0,
    directionParam: 0,
    moveXSmoothed: 0,
    moveYSmoothed: 0,
    isGrounded: true,
    isCrouching: false,
    groundHeight: 0,
    surfaceName: 'Rovná plocha',
    activeState: 'Locomotion',
    previousState: 'Locomotion',
    stateTime: 0,
    activeClipId: 'idle',
    activeClipDuration: 2.4,
    activeClipLoop: true,
    transitionTimer: 0,
    cyclePhase: 0,
    lastFootstepIndex: -1,
    attackVariant: 0,
    elapsed: 0,
    hitCount: 0,
    blendWeights: computeBlendWeights(0, 0),
    interactables: createInitialInteractables(),
    nearestInteractableId: null,
    doorOpenAmount: 0,
    leverAngle: 0,
    buttonPressedAmount: 0,
    dummyHitTilt: 0,
    dummyHitVel: 0,
    cubePickedUp: false,
    pendingClimbMount: false,
    coyoteTimer: 0.1,
    jumpBufferTimer: 0,
    hitstopTimer: 0,
    cameraTrauma: 0,
    completedStationIds: [],
    courseTimer: 0,
    events: [],
    nextEventId: 1,
    lastEventTag: null,
    lastEventTime: -1,
  };
}

/**
 * Pure 2D Freeform Directional Blend Tree calculation across 9 nodes:
 * Idle (0,0), Walk F/B/L/R (±0.4), Run F/B/L/R (±1.0).
 * Uses inverse-distance gradient weighting matching Unity's directional feel.
 */
export function computeBlendWeights(mx: number, my: number): BlendWeights {
  const x = clamp(mx, -1, 1);
  const y = clamp(my, -1, 1);
  const mag = Math.hypot(x, y);

  if (mag < 0.001) {
    return {
      idle: 1,
      walkFwd: 0,
      walkBack: 0,
      walkLeft: 0,
      walkRight: 0,
      runFwd: 0,
      runBack: 0,
      runLeft: 0,
      runRight: 0,
    };
  }

  // Normalized direction weights (cardinal projection)
  const dirFwd = Math.max(0, y) / mag;
  const dirBack = Math.max(0, -y) / mag;
  const dirLeft = Math.max(0, -x) / mag;
  const dirRight = Math.max(0, x) / mag;
  const dirSum = dirFwd + dirBack + dirLeft + dirRight || 1;

  const nFwd = dirFwd / dirSum;
  const nBack = dirBack / dirSum;
  const nLeft = dirLeft / dirSum;
  const nRight = dirRight / dirSum;

  const walkThreshold = 0.4;
  let idleW = 0;
  let walkW = 0;
  let runW = 0;

  if (mag <= walkThreshold) {
    walkW = mag / walkThreshold;
    idleW = 1 - walkW;
  } else {
    runW = clamp((mag - walkThreshold) / (1 - walkThreshold), 0, 1);
    walkW = 1 - runW;
  }

  return {
    idle: round3(idleW),
    walkFwd: round3(walkW * nFwd),
    walkBack: round3(walkW * nBack),
    walkLeft: round3(walkW * nLeft),
    walkRight: round3(walkW * nRight),
    runFwd: round3(runW * nFwd),
    runBack: round3(runW * nBack),
    runLeft: round3(runW * nLeft),
    runRight: round3(runW * nRight),
  };
}

/**
 * Evaluates terrain height & surface label simulating GroundDetector SphereCast.
 */
export function sampleGround(x: number, z: number): { height: number; surface: string } {
  const { platform, ramp, stairs } = COURSE;

  // Raised platform / ledge
  if (x >= platform.xMin && x <= platform.xMax && z >= platform.zMin && z <= platform.zMax) {
    return { height: platform.topY, surface: 'Zvednutá plošina' };
  }

  // Ramp (south zMax -> y=0, north zMin -> y=topY)
  if (x >= ramp.xMin && x <= ramp.xMax && z >= ramp.zMin && z <= ramp.zMax) {
    const t = clamp((ramp.zMax - z) / (ramp.zMax - ramp.zMin), 0, 1);
    return { height: t * ramp.topY, surface: 'Rampa' };
  }

  // Stairs (discrete steps from south zMax -> y=0 to north zMin -> y=topY)
  if (x >= stairs.xMin && x <= stairs.xMax && z >= stairs.zMin && z <= stairs.zMax) {
    const t = clamp((stairs.zMax - z) / (stairs.zMax - stairs.zMin), 0, 1);
    const stepIndex = Math.min(stairs.steps, Math.max(1, Math.ceil(t * stairs.steps)));
    return { height: (stepIndex / stairs.steps) * stairs.topY, surface: 'Schody' };
  }

  return { height: 0, surface: 'Rovná plocha' };
}

export function findNearestInteractable(
  x: number,
  y: number,
  z: number,
  interactables: InteractableItem[],
  range: number
): InteractableItem | null {
  let best: InteractableItem | null = null;
  let bestDist = Infinity;

  for (const item of interactables) {
    const dist = Math.hypot(item.x - x, (item.y - y) * 0.5, item.z - z);
    const maxR = Math.max(range, item.radius);
    if (dist <= maxR && dist < bestDist) {
      bestDist = dist;
      best = item;
    }
  }
  return best;
}

export function emitEvent(state: LocomotionState, tag: string, source: string): void {
  state.events.unshift({
    id: state.nextEventId++,
    time: state.elapsed,
    tag,
    source,
  });
  if (state.events.length > 10) {
    state.events.length = 10;
  }
  state.lastEventTag = tag;
  state.lastEventTime = state.elapsed;
}

export function transitionToState(
  state: LocomotionState,
  target: AnimatorStateId,
  clipId: string | null,
  transitionDuration: number
): void {
  if (state.activeState !== target || state.activeClipId !== clipId) {
    state.previousState = state.activeState;
    state.activeState = target;
    state.stateTime = 0;
    state.transitionTimer = Math.max(0.05, transitionDuration);
    state.activeClipId = clipId;
    const clip = clipId ? ANIMATION_CLIP_MAP.get(clipId) : undefined;
    state.activeClipDuration = clip ? clip.duration : 0.8;
    state.activeClipLoop = clip ? clip.loopTime : true;
  }
}

export function triggerClipPreview(
  state: LocomotionState,
  clipId: string,
  config: MovementConfig
): void {
  const clip = ANIMATION_CLIP_MAP.get(clipId);
  if (!clip) return;

  if (clipId.startsWith('crouch_')) {
    state.isCrouching = true;
    transitionToState(state, 'CrouchBlend', clipId, config.transitionDuration);
    return;
  }

  if (clipId === 'jump_start') {
    state.vy = Math.sqrt(Math.max(0.1, config.jumpHeight) * -2 * config.gravity);
    state.y = Math.max(state.y, state.groundHeight + 0.02);
    state.isGrounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    transitionToState(state, 'Jump', 'jump_start', 0.08);
    emitEvent(state, 'JumpTakeoff', 'Jump Start');
    return;
  }

  if (clipId === 'fall_loop') {
    state.y = Math.max(state.groundHeight + 1.4, state.y);
    state.vy = -0.5;
    state.isGrounded = false;
    transitionToState(state, 'Fall', 'fall_loop', 0.1);
    return;
  }

  if (clipId === 'death') {
    transitionToState(state, 'Death', 'death', 0.12);
    emitEvent(state, 'CharacterDefeated', 'Death');
    return;
  }

  if (clipId === 'punch_l' || clipId === 'punch_r') {
    transitionToState(state, 'Attack', clipId, 0.1);
    emitEvent(state, clipId === 'punch_l' ? 'PunchHit_L' : 'PunchHit_R', clip.name);
    return;
  }

  if (clipId === 'open_door') {
    const door = state.interactables.find((i) => i.id === 'demo_door');
    if (door) door.active = !door.active;
    emitEvent(state, 'DoorSwing', 'Open Door');
  } else if (clipId === 'lever_pull') {
    const lever = state.interactables.find((i) => i.id === 'lever_station');
    if (lever) lever.active = !lever.active;
    emitEvent(state, 'LeverToggled', 'Lever Pull');
  } else if (clipId === 'push_button') {
    const btn = state.interactables.find((i) => i.id === 'button_console');
    if (btn) btn.active = !btn.active;
    emitEvent(state, 'ButtonPressed', 'Push Button');
  } else if (clipId === 'pick_up') {
    const cube = state.interactables.find((i) => i.id === 'pickup_crate');
    if (cube) {
      cube.active = !cube.active;
      state.cubePickedUp = cube.active;
    }
    emitEvent(state, 'ItemAttached', 'Pick Up');
  } else if (clipId === 'knockdown') {
    emitEvent(state, 'BodyImpactGround', 'Knockdown');
  } else if (clipId === 'hit_react') {
    emitEvent(state, 'HitImpulse', 'Hit React');
  } else if (clipId === 'slide') {
    emitEvent(state, 'SlideStart', 'Slide');
  } else if (clipId === 'climb_ledge') {
    emitEvent(state, 'LedgeGrab', 'Climb Ledge');
  } else if (clipId === 'get_up') {
    emitEvent(state, 'GetUpBalance', 'Get Up');
  }

  if (clip.stateTarget === 'Locomotion' || clip.stateTarget === 'CrouchBlend') {
    state.isCrouching = clip.stateTarget === 'CrouchBlend';
    if (clip.blendNode) {
      state.moveXSmoothed = clip.blendNode.x;
      state.moveYSmoothed = clip.blendNode.y;
      state.blendWeights = computeBlendWeights(clip.blendNode.x, clip.blendNode.y);
      state.speedParam = Math.hypot(clip.blendNode.x, clip.blendNode.y);
      state.directionParam = clip.blendNode.x;
    }
    transitionToState(state, clip.stateTarget, clipId, config.transitionDuration);
  } else {
    transitionToState(state, clip.stateTarget, clipId, 0.12);
  }
}

export function triggerInteractable(
  state: LocomotionState,
  itemId: string,
  config: MovementConfig
): boolean {
  const item = state.interactables.find((i) => i.id === itemId);
  if (!item) return false;

  // Turn character toward the interaction station
  const dx = item.x - state.x;
  const dz = item.z - state.z;
  if (Math.hypot(dx, dz) > 0.05) {
    state.yaw = Math.atan2(-dx, -dz);
  }

  switch (item.kind) {
    case 'pickup':
      item.active = !item.active;
      state.cubePickedUp = item.active;
      emitEvent(state, 'ItemAttached', 'Pick Up');
      transitionToState(state, 'Interact', 'pick_up', 0.1);
      break;
    case 'door':
      item.active = !item.active;
      emitEvent(state, 'DoorLatch', 'Open Door');
      emitEvent(state, item.active ? 'DoorSwingOpen' : 'DoorSwingClose', 'Open Door');
      transitionToState(state, 'Interact', 'open_door', 0.1);
      break;
    case 'lever':
      item.active = !item.active;
      emitEvent(state, 'LeverToggled', 'Lever Pull');
      transitionToState(state, 'Interact', 'lever_pull', 0.1);
      break;
    case 'button':
      item.active = !item.active;
      emitEvent(state, 'ButtonPressed', 'Push Button');
      transitionToState(state, 'Interact', 'push_button', 0.1);
      break;
    case 'ledge':
      state.pendingClimbMount = true;
      state.isGrounded = false;
      state.vy = 0;
      emitEvent(state, 'LedgeGrab', 'Climb Ledge');
      transitionToState(state, 'ClimbLedge', 'climb_ledge', 0.1);
      break;
    case 'slide':
      emitEvent(state, 'SlideStart', 'Slide');
      transitionToState(state, 'Slide', 'slide', 0.08);
      break;
    case 'combat': {
      const clipId = state.attackVariant % 2 === 0 ? 'punch_l' : 'punch_r';
      state.attackVariant += 1;
      state.hitCount += 1;
      state.dummyHitVel = 6.5;
      state.hitstopTimer = 0.045;
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.42);
      emitEvent(state, clipId === 'punch_l' ? 'PunchHit_L' : 'PunchHit_R', clipId === 'punch_l' ? 'Fist Punch L' : 'Fist Punch R');
      transitionToState(state, 'Attack', clipId, 0.08);
      break;
    }
    case 'knockdown':
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.55);
      emitEvent(state, 'BodyImpactGround', 'Knockdown');
      transitionToState(state, 'Knockdown', 'knockdown', 0.1);
      break;
  }

  if (!state.completedStationIds.includes(item.id)) {
    state.completedStationIds = [...state.completedStationIds, item.id];
  }

  return true;
}

export function resetState(state: LocomotionState): void {
  const fresh = createInitialState();
  Object.assign(state, fresh);
}

/**
 * Steps the pure simulation forward by dt seconds.
 * Implements MovementController.cs + GroundDetector.cs + InteractionSystem.cs behavior.
 */
export function stepLocomotion(
  state: LocomotionState,
  input: InputSnapshot,
  config: MovementConfig,
  rawDt: number
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt <= 0) return;

  // Decay camera trauma in real time even during hitstop
  state.cameraTrauma = Math.max(0, state.cameraTrauma - dt * 1.9);

  // Brief impact freeze (hitstop) for heavy punches
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    if (input.jumpPressed) state.jumpBufferTimer = 0.12;
    return;
  }

  state.elapsed += dt;
  state.courseTimer += dt;
  state.stateTime += dt;
  state.transitionTimer = Math.max(0, state.transitionTimer - dt);
  if (input.jumpPressed) {
    state.jumpBufferTimer = 0.12;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }
  if (state.isGrounded) {
    state.coyoteTimer = 0.1;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  // Smooth interactable visual animations regardless of active state
  const door = state.interactables.find((i) => i.id === 'demo_door');
  const lever = state.interactables.find((i) => i.id === 'lever_station');
  const btn = state.interactables.find((i) => i.id === 'button_console');
  state.doorOpenAmount = damp(state.doorOpenAmount, door?.active ? 1 : 0, 5.5, dt);
  state.leverAngle = damp(state.leverAngle, lever?.active ? 1 : 0, 8.0, dt);
  state.buttonPressedAmount = damp(state.buttonPressedAmount, btn?.active ? 1 : 0, 12.0, dt);

  // Spring recoil physics for combat training dummy
  const springK = 42;
  const springDamp = 6.5;
  state.dummyHitVel += (-springK * state.dummyHitTilt - springDamp * state.dummyHitVel) * dt;
  state.dummyHitTilt += state.dummyHitVel * dt;

  // Handle Crouch toggle only in valid locomotion/air states
  const canToggleCrouch =
    state.activeState === 'Locomotion' ||
    state.activeState === 'CrouchBlend' ||
    state.activeState === 'Land' ||
    state.activeState === 'Jump' ||
    state.activeState === 'Fall';
  if (input.crouchToggle && canToggleCrouch) {
    state.isCrouching = !state.isCrouching;
  }

  // Handle Block held
  if (input.blockHeld && state.isGrounded && (state.activeState === 'Locomotion' || state.activeState === 'CrouchBlend')) {
    emitEvent(state, 'BlockGuardUp', 'Block');
    transitionToState(state, 'Block', 'block', 0.1);
  } else if (!input.blockHeld && state.activeState === 'Block') {
    transitionToState(state, state.isCrouching ? 'CrouchBlend' : 'Locomotion', state.isCrouching ? 'crouch_idle' : 'idle', 0.12);
  }

  // Normalize movement vector
  let inX = input.moveX;
  let inZ = input.moveZ;
  const inMag = Math.hypot(inX, inZ);
  if (inMag > 0.01) {
    const scale = inMag > 1 ? 1 / inMag : 1;
    inX *= scale;
    inZ *= scale;
  } else {
    inX = 0;
    inZ = 0;
  }

  // If Death state is active, allow waking up on Jump or Interact press
  if (state.activeState === 'Death') {
    if (input.jumpPressed || input.interactPressed) {
      transitionToState(state, 'GetUp', 'get_up', 0.18);
      emitEvent(state, 'GetUpBalance', 'Get Up');
    }
    state.speedParam = damp(state.speedParam, 0, 10, dt);
    state.blendWeights = computeBlendWeights(0, 0);
    return;
  }

  // Determine nearest interactable for InteractionSystem
  const nearest = findNearestInteractable(state.x, state.y, state.z, state.interactables, config.interactRange);
  state.nearestInteractableId = nearest ? nearest.id : null;

  // Trigger Interact (E)
  const canAction =
    state.isGrounded &&
    (state.activeState === 'Locomotion' || state.activeState === 'CrouchBlend');

  if (input.interactPressed && canAction && nearest) {
    triggerInteractable(state, nearest.id, config);
  }

  // Trigger Attack (F or click)
  if (input.attackPressed && canAction) {
    const clipId = state.attackVariant % 2 === 0 ? 'punch_l' : 'punch_r';
    state.attackVariant += 1;
    state.hitCount += 1;
    if (nearest?.kind === 'combat') {
      const dx = nearest.x - state.x;
      const dz = nearest.z - state.z;
      if (Math.hypot(dx, dz) > 0.05) {
        state.yaw = Math.atan2(-dx, -dz);
      }
      state.dummyHitVel = 6.5;
      state.hitstopTimer = 0.045;
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.42);
      if (!state.completedStationIds.includes(nearest.id)) {
        state.completedStationIds = [...state.completedStationIds, nearest.id];
      }
    } else {
      state.cameraTrauma = Math.min(1, state.cameraTrauma + 0.14);
    }
    emitEvent(state, clipId === 'punch_l' ? 'PunchHit_L' : 'PunchHit_R', clipId === 'punch_l' ? 'Fist Punch L' : 'Fist Punch R');
    transitionToState(state, 'Attack', clipId, 0.08);
  }

  // Smoothly interpolate character elevation upward during ClimbLedge so there is no snap teleport
  if (state.activeState === 'ClimbLedge' && state.pendingClimbMount) {
    const climbP = clamp(state.stateTime / Math.max(0.2, state.activeClipDuration), 0, 1);
    const smooth = climbP * climbP * (3 - 2 * climbP);
    state.y = smooth * COURSE.platform.topY;
    state.z = damp(state.z, COURSE.platform.zMax - 0.72, 4.5, dt);
    state.x = damp(state.x, clamp(state.x, -0.75, 0.75), 6.0, dt);
    state.vy = 0;
  }

  // One-shot state completion (Exit Time transitions back to Locomotion)
  if (
    (state.activeState === 'Interact' ||
      state.activeState === 'Attack' ||
      state.activeState === 'HitReact' ||
      state.activeState === 'Slide' ||
      state.activeState === 'ClimbLedge' ||
      state.activeState === 'GetUp' ||
      state.activeState === 'Land') &&
    state.stateTime >= state.activeClipDuration
  ) {
    if (state.activeState === 'ClimbLedge' && state.pendingClimbMount) {
      state.pendingClimbMount = false;
      state.x = clamp(state.x, -0.75, 0.75);
      state.z = COURSE.platform.zMax - 0.75;
      state.y = COURSE.platform.topY;
      state.groundHeight = COURSE.platform.topY;
      state.surfaceName = 'Zvednutá plošina';
      state.isGrounded = true;
      emitEvent(state, 'LedgeMount', 'Climb Ledge');
    } else if (state.activeState === 'Slide') {
      emitEvent(state, 'SlideEnd', 'Slide');
    }
    const nextState = state.isCrouching ? 'CrouchBlend' : 'Locomotion';
    const nextClip = state.isCrouching ? 'crouch_idle' : 'idle';
    transitionToState(state, nextState, nextClip, config.transitionDuration);
  }

  // Knockdown chains automatically to Get Up after brief ground hold
  if (state.activeState === 'Knockdown' && state.stateTime >= state.activeClipDuration + 0.35) {
    transitionToState(state, 'GetUp', 'get_up', 0.16);
    emitEvent(state, 'GetUpBalance', 'Get Up');
  }

  // Movement lock during one-shot combat/interact/slide/knockdown clips
  const movementLocked =
    state.activeState === 'Interact' ||
    state.activeState === 'Attack' ||
    state.activeState === 'Block' ||
    state.activeState === 'HitReact' ||
    state.activeState === 'Slide' ||
    state.activeState === 'Knockdown' ||
    state.activeState === 'GetUp' ||
    state.activeState === 'ClimbLedge';

  // Rotation toward input direction (mirrors MovementController.HandleInput)
  const effectiveInX = movementLocked ? 0 : inX;
  const effectiveInZ = movementLocked ? 0 : inZ;
  const moving = Math.hypot(effectiveInX, effectiveInZ) > 0.01;

  if (moving) {
    // Character forward is -Z when yaw = 0
    const targetYaw = Math.atan2(-effectiveInX, effectiveInZ);
    state.yaw = dampAngle(state.yaw, targetYaw, config.rotationSpeed, dt);
  }

  // Compute speed & Animator params (mirrors MovementController.cs)
  const running = input.sprint && !state.isCrouching;
  const maxSpeed = state.isCrouching
    ? config.crouchSpeed
    : running
      ? config.runSpeed
      : config.walkSpeed;

  const inputMag = moving ? Math.min(1, Math.hypot(effectiveInX, effectiveInZ)) : 0;
  const targetWorldSpeed = inputMag * maxSpeed;
  const targetNormSpeed = config.runSpeed > 0 ? targetWorldSpeed / config.runSpeed : 0;

  // Apply damping similar to animator.SetFloat(..., 0.1f, Time.deltaTime)
  state.speedParam = damp(state.speedParam, targetNormSpeed, 10, dt);
  state.directionParam = damp(state.directionParam, effectiveInX, 10, dt);

  // For the 2D Freeform Directional Blend Tree:
  // If user presses W/A/S/D, map input magnitude (0.4 for walk, 1.0 for run)
  const nodeMag = running ? 1.0 : 0.4;
  const targetBlendX = moving ? effectiveInX * nodeMag : 0;
  const targetBlendY = moving ? effectiveInZ * nodeMag : 0;
  state.moveXSmoothed = damp(state.moveXSmoothed, targetBlendX, 10, dt);
  state.moveYSmoothed = damp(state.moveYSmoothed, targetBlendY, 10, dt);
  state.blendWeights = computeBlendWeights(state.moveXSmoothed, state.moveYSmoothed);

  // Sync Locomotion / CrouchBlend state smoothly when grounded and not in one-shot action
  if (state.isGrounded && (state.activeState === 'Locomotion' || state.activeState === 'CrouchBlend')) {
    const desiredState: AnimatorStateId = state.isCrouching ? 'CrouchBlend' : 'Locomotion';
    if (state.activeState !== desiredState) {
      transitionToState(
        state,
        desiredState,
        state.isCrouching ? 'crouch_idle' : 'idle',
        config.transitionDuration
      );
    } else if (moving) {
      if (state.isCrouching) {
        state.activeClipId = input.sprint ? 'crouch_run' : 'crouch_walk';
      } else if (state.surfaceName === 'Schody') {
        state.activeClipId = effectiveInZ > 0 ? 'stairs_up' : 'stairs_down';
      } else if (running) {
        state.activeClipId =
          Math.abs(effectiveInZ) + 0.02 >= Math.abs(effectiveInX)
            ? effectiveInZ >= 0
              ? 'run_fwd'
              : 'run_back'
            : effectiveInX < 0
              ? 'run_left'
              : 'run_right';
      } else {
        state.activeClipId =
          Math.abs(effectiveInZ) + 0.02 >= Math.abs(effectiveInX)
            ? effectiveInZ >= 0
              ? 'walk_fwd'
              : 'walk_back'
            : effectiveInX < 0
              ? 'walk_left'
              : 'walk_right';
      }
    } else {
      state.activeClipId = state.isCrouching ? 'crouch_idle' : 'idle';
    }
  }

  // Horizontal displacement: stride cadence locked to real physical world speed so feet never skate
  const strideLength = state.isCrouching ? 1.05 : running ? 2.65 : 1.45;
  const strideCadence = moving ? targetWorldSpeed / strideLength : 0;
  const inWalkState = state.activeState === 'Locomotion' || state.activeState === 'CrouchBlend';
  if (moving && state.isGrounded && inWalkState) {
    state.cyclePhase = (state.cyclePhase + dt * strideCadence) % 1;
    const footIdx = state.cyclePhase < 0.5 ? 0 : 1;
    if (footIdx !== state.lastFootstepIndex) {
      state.lastFootstepIndex = footIdx;
      const prefix = state.surfaceName === 'Schody' ? 'StairStep' : state.isCrouching ? 'Footstep_Soft' : 'Footstep';
      emitEvent(state, `${prefix}_${footIdx === 0 ? 'L' : 'R'}`, state.activeClipId ?? 'Locomotion');
    }
  }

  const rootMotionFactor = config.applyRootMotion
    ? 1.0 + Math.sin(state.cyclePhase * Math.PI * 2 * 2) * 0.1
    : 1.0;

  let desiredVx = moving ? effectiveInX * targetWorldSpeed * rootMotionFactor : 0;
  let desiredVz = moving ? -effectiveInZ * targetWorldSpeed * rootMotionFactor : 0;

  // Slide adds forward drift along character facing
  if (state.activeState === 'Slide') {
    const slideDecay = Math.max(0, 1 - state.stateTime / Math.max(0.2, state.activeClipDuration));
    desiredVx = -Math.sin(state.yaw) * 4.4 * slideDecay;
    desiredVz = -Math.cos(state.yaw) * 4.4 * slideDecay;
  }

  // Carry horizontal momentum smoothly while airborne instead of halting abruptly in mid-air
  const accelDamp =
    !state.isGrounded && state.activeState !== 'Slide'
      ? moving
        ? 5.5
        : 2.2
      : config.applyRootMotion
        ? 14
        : 18;
  state.vx = damp(state.vx, desiredVx, accelDamp, dt);
  state.vz = damp(state.vz, desiredVz, accelDamp, dt);

  const deltaX = state.vx * dt;
  const deltaZ = state.vz * dt;
  state.lastRootDeltaX = deltaX;
  state.lastRootDeltaZ = deltaZ;

  // Apply X/Z with step-height & solid door wall checks
  let nextX = clamp(state.x + deltaX, -WORLD_BOUND_X, WORLD_BOUND_X);
  let nextZ = clamp(state.z + deltaZ, -WORLD_BOUND_Z, WORLD_BOUND_Z);

  // Prevent walking through closed door panel or frame jambs
  const dw = COURSE.doorWall;
  const inWallZ = Math.abs(nextZ - dw.z) < 0.35;
  if (inWallZ && nextX >= dw.x - dw.width * 0.5 - 0.2 && nextX <= dw.x + dw.width * 0.5 + 0.2) {
    const inOpening = Math.abs(nextX - dw.x) < dw.openingHalfWidth - 0.18;
    const doorBlocked = !inOpening || state.doorOpenAmount < 0.65;
    if (doorBlocked) {
      nextZ = state.z < dw.z ? dw.z - 0.36 : dw.z + 0.36;
    }
  }

  // Prevent walking sideways into the sheer sides of the raised platform if below topY - 0.38
  const sampleNext = sampleGround(nextX, nextZ);
  const stepDiff = sampleNext.height - state.y;
  if (stepDiff > 0.42 && state.isGrounded) {
    // Allow staying on current height unless climbing/jumping
    nextX = state.x;
    nextZ = state.z;
  }

  state.x = nextX;
  state.z = nextZ;

  // GroundDetector SphereCast update
  const ground = sampleGround(state.x, state.z);
  state.groundHeight = ground.height;
  state.surfaceName = ground.surface;

  const heightAboveGround = state.y - state.groundHeight;
  const wasGrounded = state.isGrounded;

  // Jump (Space) with coyote time + input buffering (never interrupt ClimbLedge/Knockdown/Interact/Attack/Block)
  const canJump =
    (state.isGrounded || state.coyoteTimer > 0) &&
    (state.activeState === 'Locomotion' ||
      state.activeState === 'CrouchBlend' ||
      state.activeState === 'Land' ||
      state.activeState === 'Slide');
  if (state.jumpBufferTimer > 0 && canJump) {
    state.vy = Math.sqrt(Math.max(0.1, config.jumpHeight) * -2 * config.gravity);
    state.y = Math.max(state.y, state.groundHeight + 0.02);
    state.isGrounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    transitionToState(state, 'Jump', 'jump_start', 0.08);
    emitEvent(state, 'JumpTakeoff', 'Jump Start');
  } else if (state.activeState !== 'ClimbLedge') {
    state.isGrounded = heightAboveGround <= Math.max(0.08, config.rayLength * 0.4) && state.vy <= 0.1;
  }

  // Gravity handling (skip ground snap while rising so steep stairs/ramps never cancel takeoff)
  if (state.activeState === 'ClimbLedge') {
    state.vy = 0;
  } else if (state.isGrounded && state.vy < 0) {
    state.vy = -2.0;
    state.y = state.groundHeight;
  } else {
    state.vy += config.gravity * dt;
    state.y += state.vy * dt;
    if (state.vy <= 0.25 && state.y <= state.groundHeight) {
      state.y = state.groundHeight;
      if (!wasGrounded && state.vy < -3.0) {
        state.isGrounded = true;
        state.cameraTrauma = Math.min(1, state.cameraTrauma + Math.min(0.32, Math.abs(state.vy) * 0.025));
        transitionToState(state, 'Land', 'jump_land', 0.08);
        emitEvent(state, 'LandImpact', 'Jump Land');
      } else {
        state.isGrounded = true;
      }
      state.vy = -2.0;
    }
  }

  // Transition Jump -> Fall only after reaching true apex (descending) so full jump arc plays cleanly
  if (!state.isGrounded) {
    if (state.activeState === 'Jump' && (state.vy <= -0.35 || state.stateTime >= 0.42)) {
      transitionToState(state, 'Fall', 'fall_loop', 0.1);
    } else if (state.activeState === 'Locomotion' || state.activeState === 'CrouchBlend') {
      transitionToState(state, 'Fall', 'fall_loop', 0.1);
    }
  }
}

export function buildHudSnapshot(state: LocomotionState): HudSnapshot {
  const nearest = state.nearestInteractableId
    ? state.interactables.find((i) => i.id === state.nearestInteractableId) ?? null
    : null;
  const door = state.interactables.find((i) => i.id === 'demo_door');
  const lever = state.interactables.find((i) => i.id === 'lever_station');
  const btn = state.interactables.find((i) => i.id === 'button_console');

  return {
    activeState: state.activeState,
    activeClipId: state.activeClipId,
    speedParam: state.speedParam,
    worldSpeedMs: Math.hypot(state.vx, state.vz),
    directionParam: state.directionParam,
    moveX: state.moveXSmoothed,
    moveY: state.moveYSmoothed,
    isGrounded: state.isGrounded,
    isCrouching: state.isCrouching,
    surfaceName: state.surfaceName,
    elevation: state.y,
    nearestInteractable: nearest
      ? {
          id: nearest.id,
          label: nearest.label,
          actionLabel: nearest.actionLabel,
          kind: nearest.kind,
          active: nearest.active,
        }
      : null,
    lastEventTag: state.lastEventTag,
    events: state.events.slice(0, 5),
    blendWeights: state.blendWeights,
    worldX: state.x,
    worldZ: state.z,
    doorOpen: Boolean(door?.active),
    leverOn: Boolean(lever?.active),
    cubePickedUp: state.cubePickedUp,
    buttonActive: Boolean(btn?.active),
    completedCount: state.completedStationIds.length,
    totalStations: state.interactables.length,
    completedStationIds: state.completedStationIds,
    courseTimer: state.courseTimer,
    hitCount: state.hitCount,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}
