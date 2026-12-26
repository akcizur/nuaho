import { DEFAULT_TRANSITION_CONFIG, type CameraTransitionConfig } from './cameraTransition';
import type { IsoProjectionMode } from './isometricGrid';

export type GameMode = 'title' | 'playing' | 'paused' | 'victory';

export type PlayMode = 'game' | 'build';

export type StudioDrawer = 'none' | 'settings' | 'animator' | 'catalog' | 'package' | 'checklist';

export interface StudioCameraSettings {
  isoProjection: IsoProjectionMode;
  transition: CameraTransitionConfig;
  showGizmos: boolean;
  timeScale: number;
}

export const DEFAULT_CAMERA_SETTINGS: StudioCameraSettings = {
  isoProjection: 'true',
  transition: DEFAULT_TRANSITION_CONFIG,
  showGizmos: true,
  timeScale: 1.0,
};

export type AnimationCategory = 'Lokomoce' | 'Terén' | 'Interakce' | 'Souboj';

export type AnimatorStateId =
  | 'Locomotion'
  | 'CrouchBlend'
  | 'Jump'
  | 'Fall'
  | 'Land'
  | 'Slide'
  | 'ClimbLedge'
  | 'GetUp'
  | 'Interact'
  | 'Attack'
  | 'Block'
  | 'HitReact'
  | 'Knockdown'
  | 'Death';

export interface MovementConfig {
  walkSpeed: number;
  runSpeed: number;
  crouchSpeed: number;
  rotationSpeed: number;
  gravity: number;
  jumpHeight: number;
  rayLength: number;
  sphereRadius: number;
  interactRange: number;
  applyRootMotion: boolean;
  transitionDuration: number;
  packageName: string;
  packageVersion: string;
  displayName: string;
  authorName: string;
  unityVersion: string;
}

export const DEFAULT_CONFIG: MovementConfig = {
  walkSpeed: 1.45,
  runSpeed: 4.8,
  crouchSpeed: 0.85,
  rotationSpeed: 12.0,
  gravity: -20.0,
  jumpHeight: 1.2,
  rayLength: 0.25,
  sphereRadius: 0.2,
  interactRange: 2.0,
  applyRootMotion: true,
  transitionDuration: 0.15,
  packageName: 'com.yourstudio.movementanimsetclone',
  packageVersion: '1.0.0',
  displayName: 'Movement Animset Clone',
  authorName: 'Your Studio',
  unityVersion: '2021.3',
};

export interface AnimationClipMeta {
  id: string;
  name: string;
  czechLabel: string;
  category: AnimationCategory;
  duration: number;
  loopTime: boolean;
  bakeIntoPosePosition: boolean;
  bakeIntoPoseRotation: boolean;
  rootMotionDefault: boolean;
  blendNode?: { x: number; y: number };
  stateTarget: AnimatorStateId;
  description: string;
  events: Array<{ time: number; tag: string }>;
}

export interface BlendWeights {
  idle: number;
  walkFwd: number;
  walkBack: number;
  walkLeft: number;
  walkRight: number;
  runFwd: number;
  runBack: number;
  runLeft: number;
  runRight: number;
}

export interface InputSnapshot {
  moveX: number; // -1..1 (A/D)
  moveZ: number; // -1..1 (S/W, +1 forward)
  sprint: boolean;
  crouchToggle: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  attackPressed: boolean;
  blockHeld: boolean;
}

export type InteractableKind =
  | 'button'
  | 'lever'
  | 'door'
  | 'pickup'
  | 'ledge'
  | 'slide'
  | 'combat'
  | 'knockdown';

export interface InteractableItem {
  id: string;
  kind: InteractableKind;
  label: string;
  actionLabel: string;
  x: number;
  y: number;
  z: number;
  anchorY: number;
  radius: number;
  active: boolean;
  clipId: string;
}

export interface AnimationEventEntry {
  id: number;
  time: number;
  tag: string;
  source: string;
}

export interface LocomotionState {
  // World transform
  x: number;
  y: number;
  z: number;
  yaw: number; // radians, 0 faces -Z (toward demo obstacles)
  vx: number;
  vy: number;
  vz: number;
  lastRootDeltaX: number;
  lastRootDeltaZ: number;

  // Animator parameters (exact names from spec Section 4)
  speedParam: number; // 0..1 normalized
  directionParam: number; // -1..1
  moveXSmoothed: number; // -1..1
  moveYSmoothed: number; // -1..1
  isGrounded: boolean;
  isCrouching: boolean;
  groundHeight: number;
  surfaceName: string;

  // State machine
  activeState: AnimatorStateId;
  previousState: AnimatorStateId;
  stateTime: number;
  activeClipId: string | null;
  activeClipDuration: number;
  activeClipLoop: boolean;
  transitionTimer: number;
  cyclePhase: number; // 0..1 normalized walk/run stride cycle
  lastFootstepIndex: number;
  attackVariant: number; // alternates Punch L / R
  elapsed: number;
  hitCount: number;
  blendWeights: BlendWeights;

  // World interactables
  interactables: InteractableItem[];
  nearestInteractableId: string | null;
  doorOpenAmount: number; // 0..1
  leverAngle: number; // 0..1
  buttonPressedAmount: number; // 0..1
  dummyHitTilt: number; // radians recoil on punch
  dummyHitVel: number;
  cubePickedUp: boolean;
  pendingClimbMount: boolean;

  // Gameplay feel & course mastery
  coyoteTimer: number;
  jumpBufferTimer: number;
  hitstopTimer: number;
  cameraTrauma: number;
  completedStationIds: string[];
  courseTimer: number;

  // Event relay log
  events: AnimationEventEntry[];
  nextEventId: number;
  lastEventTag: string | null;
  lastEventTime: number;
}

export interface HudSnapshot {
  activeState: AnimatorStateId;
  activeClipId: string | null;
  speedParam: number;
  worldSpeedMs: number;
  directionParam: number;
  moveX: number;
  moveY: number;
  isGrounded: boolean;
  isCrouching: boolean;
  surfaceName: string;
  elevation: number;
  nearestInteractable: {
    id: string;
    label: string;
    actionLabel: string;
    kind: InteractableKind;
    active: boolean;
  } | null;
  lastEventTag: string | null;
  events: AnimationEventEntry[];
  blendWeights: BlendWeights;
  worldX: number;
  worldZ: number;
  doorOpen: boolean;
  leverOn: boolean;
  cubePickedUp: boolean;
  buttonActive: boolean;
  completedCount: number;
  totalStations: number;
  completedStationIds: string[];
  courseTimer: number;
  hitCount: number;
}
