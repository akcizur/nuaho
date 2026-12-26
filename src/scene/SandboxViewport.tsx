import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Hammer,
  Home,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type {
  GameMode,
  HudSnapshot,
  InputSnapshot,
  LocomotionState,
  MovementConfig,
  StudioDrawer,
} from '../core/types';
import {
  buildHudSnapshot,
  COURSE,
  getIsometricYawRadians,
  ISOMETRIC_ANGLES,
  resetState,
  screenInputToWorld,
  stepLocomotion,
  triggerClipPreview,
  triggerInteractable,
  wrapIsoAngleIndex,
} from '../core/locomotion';
import {
  BUILD_ITEMS,
  clampOrthoSize,
  clampPanOffset,
  computeManhattanBeltPath,
  computeZoomToCursorDelta,
  ISO_ORTHO_SIZE_DEFAULT,
  ISO_PROJECTIONS,
  isCellOccupied,
  isOccluderBlockingHero,
  snapToGrid,
  type BuildItemKind,
  type CameraBookmark,
  type GridCell,
  type IsoProjectionMode,
  type PlacedBuilding,
  type RectObstacle,
} from '../core/isometricGrid';
import { ANIMATION_CLIP_MAP } from '../core/catalog';
import { buildDemoCourse } from './demoCourse';
import { createFactoryBuilderVisuals } from './factoryBuilder';
import { createHumanoidRig } from './humanoidRig';
import { updateHumanoidPose } from './poseAnimator';
import { createContactShadowTexture } from './textures';
import { ParticlePool } from './particles';
import { proceduralAudio } from './audio';

interface SandboxViewportProps {
  simRef: React.MutableRefObject<LocomotionState>;
  config: MovementConfig;
  configRef: React.MutableRefObject<MovementConfig>;
  onUpdateConfig: (patch: Partial<MovementConfig>) => void;
  hud: HudSnapshot;
  onHudUpdate: (snap: HudSnapshot) => void;
  gameMode: GameMode;
  studioDrawer: StudioDrawer;
  onAllStationsCompleted: () => void;
  resetToken: number;
}

const STATE_LABELS: Record<string, string> = {
  Locomotion: 'Lokomoce',
  CrouchBlend: 'Podřep',
  Jump: 'Skok',
  Fall: 'Pád',
  Land: 'Dopad',
  Slide: 'Skluz',
  ClimbLedge: 'Výšvih na římsu',
  GetUp: 'Vstávání',
  Interact: 'Interakce',
  Attack: 'Útok',
  Block: 'Kryt',
  HitReact: 'Zásah',
  Knockdown: 'Sražení',
  Death: 'Vyřazen',
};

const STATIC_BUILD_OBSTACLES: RectObstacle[] = [
  { xMin: COURSE.platform.xMin, xMax: COURSE.platform.xMax, zMin: COURSE.platform.zMin, zMax: COURSE.platform.zMax },
  { xMin: COURSE.ramp.xMin, xMax: COURSE.ramp.xMax, zMin: COURSE.ramp.zMin, zMax: COURSE.ramp.zMax },
  { xMin: COURSE.stairs.xMin, xMax: COURSE.stairs.xMax, zMin: COURSE.stairs.zMin, zMax: COURSE.stairs.zMax },
  {
    xMin: COURSE.doorWall.x - COURSE.doorWall.width * 0.5,
    xMax: COURSE.doorWall.x + COURSE.doorWall.width * 0.5,
    zMin: COURSE.doorWall.z - 0.5,
    zMax: COURSE.doorWall.z + 0.5,
  },
];

const BOOKMARKS_STORAGE_KEY = 'mac_iso_bookmarks_v1';

// Scratch vectors & raycaster outside render loop (zero GC)
const _desiredTarget = new THREE.Vector3();
const _currentTarget = new THREE.Vector3();
const _carryWorldPos = new THREE.Vector3();
const _arrowDir = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _ndcVec = new THREE.Vector2();
const _hitVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

const ISO_DISTANCE = 32;

function dampAngleRad(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function loadBookmarks(): Record<number, CameraBookmark> {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<number, CameraBookmark>;
  } catch {
    return {};
  }
}

export const SandboxViewport: React.FC<SandboxViewportProps> = ({
  simRef,
  config,
  configRef,
  onUpdateConfig,
  hud,
  onHudUpdate,
  gameMode,
  studioDrawer,
  onAllStationsCompleted,
  resetToken,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<'actions' | 'settings' | 'camera'>('actions');
  const [isoAngleIndex, setIsoAngleIndex] = useState<0 | 1 | 2 | 3>(0);
  const [isoProjection, setIsoProjection] = useState<IsoProjectionMode>('true');
  const [orthoSizeDisplay, setOrthoSizeDisplay] = useState<number>(ISO_ORTHO_SIZE_DEFAULT);
  const [showGizmos, setShowGizmos] = useState(true);
  const [timeScale, setTimeScale] = useState<number>(1.0);
  const [contextLost, setContextLost] = useState(false);

  // Factory 2.5D build mode state
  const [buildMode, setBuildMode] = useState(false);
  const [buildItem, setBuildItem] = useState<BuildItemKind>('assembler');
  const [buildRotation, setBuildRotation] = useState<0 | 1 | 2 | 3>(0);
  const [placedBuildings, setPlacedBuildings] = useState<PlacedBuilding[]>([]);
  const [hoverCell, setHoverCell] = useState<GridCell | null>(null);
  const [bookmarks, setBookmarks] = useState<Record<number, CameraBookmark>>(() =>
    typeof window !== 'undefined' ? loadBookmarks() : {}
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const isoAngleIndexRef = useRef<0 | 1 | 2 | 3>(isoAngleIndex);
  const isoProjectionRef = useRef<IsoProjectionMode>(isoProjection);
  const targetOrthoSizeRef = useRef<number>(ISO_ORTHO_SIZE_DEFAULT);
  const panOffsetRef = useRef<GridCell>({ x: 0, z: 0 });
  const targetPanOffsetRef = useRef<GridCell>({ x: 0, z: 0 });
  const showGizmosRef = useRef<boolean>(showGizmos);
  const timeScaleRef = useRef<number>(timeScale);
  const gameModeRef = useRef<GameMode>(gameMode);
  const studioDrawerRef = useRef<StudioDrawer>(studioDrawer);
  const buildModeRef = useRef<boolean>(buildMode);
  const buildItemRef = useRef<BuildItemKind>(buildItem);
  const buildRotationRef = useRef<0 | 1 | 2 | 3>(buildRotation);
  const placedBuildingsRef = useRef<PlacedBuilding[]>(placedBuildings);
  const nextBuildingIdRef = useRef<number>(1);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onAllCompletedRef = useRef(onAllStationsCompleted);
  const victoryFiredRef = useRef(false);
  const lastEventIdRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const promptBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const pendingActionRef = useRef<{ jump: boolean; interact: boolean; attack: boolean; crouch: boolean }>({
    jump: false,
    interact: false,
    attack: false,
    crouch: false,
  });

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 1600);
  };

  useEffect(() => {
    isoAngleIndexRef.current = isoAngleIndex;
    document.body.dataset.isoAngle = String(isoAngleIndex);
  }, [isoAngleIndex]);
  useEffect(() => {
    isoProjectionRef.current = isoProjection;
    document.body.dataset.isoProjection = isoProjection;
  }, [isoProjection]);
  useEffect(() => {
    buildModeRef.current = buildMode;
    document.body.dataset.buildMode = buildMode ? 'true' : 'false';
  }, [buildMode]);
  useEffect(() => {
    buildItemRef.current = buildItem;
  }, [buildItem]);
  useEffect(() => {
    buildRotationRef.current = buildRotation;
  }, [buildRotation]);
  useEffect(() => {
    placedBuildingsRef.current = placedBuildings;
    document.body.dataset.placedCount = String(placedBuildings.length);
  }, [placedBuildings]);
  useEffect(() => {
    showGizmosRef.current = showGizmos;
  }, [showGizmos]);
  useEffect(() => {
    timeScaleRef.current = timeScale;
  }, [timeScale]);
  useEffect(() => {
    gameModeRef.current = gameMode;
    if (gameMode === 'playing') {
      pressedKeysRef.current.clear();
    }
  }, [gameMode]);
  useEffect(() => {
    studioDrawerRef.current = studioDrawer;
    if (studioDrawer !== 'none') {
      pressedKeysRef.current.clear();
    }
  }, [studioDrawer]);
  useEffect(() => {
    onHudUpdateRef.current = onHudUpdate;
  }, [onHudUpdate]);
  useEffect(() => {
    onAllCompletedRef.current = onAllStationsCompleted;
  }, [onAllStationsCompleted]);

  // Reset victory flag when user triggers Restart
  useEffect(() => {
    if (resetToken > 0) {
      victoryFiredRef.current = false;
      lastEventIdRef.current = 0;
      pressedKeysRef.current.clear();
      targetPanOffsetRef.current = { x: 0, z: 0 };
    }
  }, [resetToken]);

  const handleSaveBookmark = (slot: 1 | 2 | 3 | 4) => {
    const bm: CameraBookmark = {
      slot,
      panX: Math.round(targetPanOffsetRef.current.x * 100) / 100,
      panZ: Math.round(targetPanOffsetRef.current.z * 100) / 100,
      isoAngle: isoAngleIndexRef.current,
      orthoSize: Math.round(targetOrthoSizeRef.current * 10) / 10,
    };
    setBookmarks((prev) => {
      const next = { ...prev, [slot]: bm };
      try {
        window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    showToast(`Záložka kamery ${slot} uložena`);
  };

  const handleRecallBookmark = (slot: 1 | 2 | 3 | 4) => {
    const bm = bookmarks[slot];
    if (!bm) {
      showToast(`Záložka ${slot} je prázdná (Ctrl+${slot} uložit)`);
      return;
    }
    targetPanOffsetRef.current = clampPanOffset(bm.panX, bm.panZ);
    setIsoAngleIndex(bm.isoAngle);
    targetOrthoSizeRef.current = clampOrthoSize(bm.orthoSize);
    setOrthoSizeDisplay(clampOrthoSize(bm.orthoSize));
    showToast(`Záložka kamery ${slot} načtena`);
  };

  const handleFocusHome = () => {
    targetPanOffsetRef.current = { x: 0, z: 0 };
    targetOrthoSizeRef.current = ISO_ORTHO_SIZE_DEFAULT;
    setOrthoSizeDisplay(ISO_ORTHO_SIZE_DEFAULT);
    showToast('Kamera zaměřena na postavu');
  };

  // Global camera/build keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (studioDrawerRef.current !== 'none') return;

      // Bookmarks: Ctrl+1..4 save, Alt+1..4 recall
      if (e.ctrlKey && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleSaveBookmark(Number(e.key) as 1 | 2 | 3 | 4);
        return;
      }
      if (e.altKey && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleRecallBookmark(Number(e.key) as 1 | 2 | 3 | 4);
        return;
      }

      if (e.key === 'z' || e.key === 'Z' || e.code === 'BracketLeft') {
        setIsoAngleIndex((prev) => wrapIsoAngleIndex(prev - 1));
        return;
      }
      if (e.key === 'x' || e.key === 'X' || e.code === 'BracketRight') {
        setIsoAngleIndex((prev) => wrapIsoAngleIndex(prev + 1));
        return;
      }
      if (e.code === 'Home') {
        e.preventDefault();
        handleFocusHome();
        return;
      }
      if (gameModeRef.current !== 'playing') return;

      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
      } else if (e.key === 'b' || e.key === 'B') {
        setBuildMode((prev) => !prev);
      } else if ((e.key === 'r' || e.key === 'R') && buildModeRef.current) {
        e.preventDefault();
        setBuildRotation((prev) => wrapIsoAngleIndex(prev + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmarks]);

  // Mount Three.js renderer & scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth || 1280;
    const height = container.clientHeight || window.innerHeight || 720;
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('data-testid', 'sandbox-canvas');

    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleRestored);

    const scene = new THREE.Scene();
    const bgHex = 0xc9d4df;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 28, 72);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    let currentOrthoSize = targetOrthoSizeRef.current;
    let currentElevation = ISO_PROJECTIONS[isoProjectionRef.current].elevationRad;
    let currentIsoYaw = getIsometricYawRadians(isoAngleIndexRef.current);

    const aspect = width / Math.max(1, height);
    const camera = new THREE.OrthographicCamera(
      -currentOrthoSize * aspect,
      currentOrthoSize * aspect,
      currentOrthoSize,
      -currentOrthoSize,
      0.1,
      160
    );

    const applyProjection = (size: number) => {
      const cw = container.clientWidth || window.innerWidth || 1280;
      const ch = container.clientHeight || window.innerHeight || 720;
      const asp = cw / Math.max(1, ch);
      camera.left = -size * asp;
      camera.right = size * asp;
      camera.top = size;
      camera.bottom = -size;
      camera.updateProjectionMatrix();
    };

    const raycastGround = (clientX: number, clientY: number, out: THREE.Vector3): boolean => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      _ndcVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndcVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      camera.updateMatrixWorld(true);
      _raycaster.setFromCamera(_ndcVec, camera);
      return _raycaster.ray.intersectPlane(_groundPlane, out) !== null;
    };

    _currentTarget.set(0.2, 0.85, -1.5);
    camera.position.set(
      _currentTarget.x + Math.sin(currentIsoYaw) * Math.cos(currentElevation) * ISO_DISTANCE,
      _currentTarget.y + Math.sin(currentElevation) * ISO_DISTANCE,
      _currentTarget.z + Math.cos(currentIsoYaw) * Math.cos(currentElevation) * ISO_DISTANCE
    );
    camera.lookAt(_currentTarget);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    // 3-point warm/cool daylight studio rig
    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x8b9eb3, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.9);
    keyLight.position.set(8, 15, 9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 48;
    const sd = 14;
    keyLight.shadow.camera.left = -sd;
    keyLight.shadow.camera.right = sd;
    keyLight.shadow.camera.top = sd;
    keyLight.shadow.camera.bottom = -sd;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcbe1ff, 0.68);
    rimLight.position.set(-9, 8, -10);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const course = buildDemoCourse(maxAniso);
    scene.add(course.group);

    const factory = createFactoryBuilderVisuals();
    scene.add(factory.root);

    const rig = createHumanoidRig();
    scene.add(rig.root);

    const particles = new ParticlePool();
    scene.add(particles.mesh);

    const shadowTex = createContactShadowTexture();
    const contactShadowGeo = new THREE.CircleGeometry(0.62, 24);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    scene.add(contactShadow);

    const gizmoGroup = new THREE.Group();
    const sphereGizmoGeo = new THREE.SphereGeometry(0.2, 14, 10);
    const sphereGizmoMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    });
    const sphereGizmo = new THREE.Mesh(sphereGizmoGeo, sphereGizmoMat);
    gizmoGroup.add(sphereGizmo);

    const arrowHelper = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0.08, 0),
      0.8,
      0xf59e0b,
      0.22,
      0.14
    );
    gizmoGroup.add(arrowHelper);
    scene.add(gizmoGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer interaction state: MMB/RMB pan + build picking + L-shape belt drag
    let isPanning = false;
    let panLastX = 0;
    let panLastY = 0;
    let cursorClientX = width * 0.5;
    let cursorClientY = height * 0.5;
    let hoverWorldX = 0;
    let hoverWorldZ = 0;
    let hasHoverWorld = false;
    let beltDragStart: GridCell | null = null;
    let lastReportedCellKey = '';

    const getBuildTargetCell = (clientX: number, clientY: number, shiftFree: boolean): GridCell | null => {
      if (!raycastGround(clientX, clientY, _hitVec)) return null;
      if (shiftFree) {
        return { x: Math.round(_hitVec.x * 10) / 10, z: Math.round(_hitVec.z * 10) / 10 };
      }
      return snapToGrid(_hitVec.x, _hitVec.z, 1);
    };

    const removeBuildingAt = (x: number, z: number) => {
      const current = placedBuildingsRef.current;
      const idx = current.findIndex((b) => Math.abs(b.x - x) < 0.65 && Math.abs(b.z - z) < 0.65);
      if (idx >= 0) {
        const next = [...current];
        next.splice(idx, 1);
        setPlacedBuildings(next);
        proceduralAudio.playEvent('ButtonPressed');
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      proceduralAudio.unlock();
      if (studioDrawerRef.current !== 'none') return;

      // Middle mouse OR right mouse (outside build mode) starts smooth camera pan
      if (e.button === 1 || (e.button === 2 && !buildModeRef.current)) {
        e.preventDefault();
        isPanning = true;
        panLastX = e.clientX;
        panLastY = e.clientY;
        renderer.domElement.setPointerCapture?.(e.pointerId);
        return;
      }

      if (!buildModeRef.current || gameModeRef.current !== 'playing') return;

      const cell = getBuildTargetCell(e.clientX, e.clientY, e.shiftKey);
      if (!cell) return;

      if (e.button === 2) {
        e.preventDefault();
        removeBuildingAt(cell.x, cell.z);
        return;
      }

      if (e.button === 0) {
        if (buildItemRef.current === 'belt') {
          beltDragStart = snapToGrid(cell.x, cell.z, 1);
        } else {
          const blocked = isCellOccupied(cell.x, cell.z, placedBuildingsRef.current, STATIC_BUILD_OBSTACLES);
          if (!blocked) {
            const newB: PlacedBuilding = {
              id: `b_${nextBuildingIdRef.current++}`,
              kind: buildItemRef.current,
              x: cell.x,
              z: cell.z,
              rotationIndex: buildRotationRef.current,
            };
            setPlacedBuildings((prev) => [...prev, newB]);
            proceduralAudio.playEvent('ItemAttached');
          } else {
            proceduralAudio.playEvent('PunchHit_L');
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      cursorClientX = e.clientX;
      cursorClientY = e.clientY;

      if (isPanning) {
        const dxPx = e.clientX - panLastX;
        const dyPx = e.clientY - panLastY;
        panLastX = e.clientX;
        panLastY = e.clientY;

        const rect = renderer.domElement.getBoundingClientRect();
        const worldPerPx = (currentOrthoSize * 2) / Math.max(1, rect.height);
        // Scale pan by zoom & camera orientation
        const screenRightWorldX = Math.cos(currentIsoYaw);
        const screenRightWorldZ = -Math.sin(currentIsoYaw);
        const sinE = Math.max(0.35, Math.sin(currentElevation));
        const screenUpWorldX = -Math.sin(currentIsoYaw) / sinE;
        const screenUpWorldZ = -Math.cos(currentIsoYaw) / sinE;

        const nextPanX =
          targetPanOffsetRef.current.x - dxPx * worldPerPx * screenRightWorldX + dyPx * worldPerPx * screenUpWorldX;
        const nextPanZ =
          targetPanOffsetRef.current.z - dxPx * worldPerPx * screenRightWorldZ + dyPx * worldPerPx * screenUpWorldZ;
        targetPanOffsetRef.current = clampPanOffset(nextPanX, nextPanZ);
        return;
      }

      if (buildModeRef.current && raycastGround(e.clientX, e.clientY, _hitVec)) {
        hasHoverWorld = true;
        hoverWorldX = _hitVec.x;
        hoverWorldZ = _hitVec.z;
        const cell = e.shiftKey
          ? { x: Math.round(_hitVec.x * 10) / 10, z: Math.round(_hitVec.z * 10) / 10 }
          : snapToGrid(_hitVec.x, _hitVec.z, 1);
        const key = `${cell.x},${cell.z}`;
        if (key !== lastReportedCellKey) {
          lastReportedCellKey = key;
          setHoverCell(cell);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isPanning && (e.button === 1 || e.button === 2)) {
        isPanning = false;
        renderer.domElement.releasePointerCapture?.(e.pointerId);
        return;
      }
      if (beltDragStart && e.button === 0 && buildModeRef.current) {
        const endCell = getBuildTargetCell(e.clientX, e.clientY, false) ?? beltDragStart;
        const path = computeManhattanBeltPath(beltDragStart, endCell, buildRotationRef.current);
        const additions: PlacedBuilding[] = [];
        const existing = placedBuildingsRef.current;
        for (const p of path) {
          if (!isCellOccupied(p.x, p.z, [...existing, ...additions], STATIC_BUILD_OBSTACLES)) {
            additions.push({
              id: `b_${nextBuildingIdRef.current++}`,
              kind: 'belt',
              x: p.x,
              z: p.z,
              rotationIndex: p.rotationIndex,
            });
          }
        }
        if (additions.length > 0) {
          setPlacedBuildings((prev) => [...prev, ...additions]);
          proceduralAudio.playEvent('LeverToggled');
        }
        beltDragStart = null;
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      if (buildModeRef.current || studioDrawerRef.current !== 'none') return;
      if (raycastGround(e.clientX, e.clientY, _hitVec)) {
        const s = simRef.current;
        const targetX = _hitVec.x - s.x * 0.72;
        const targetZ = _hitVec.z - (s.z * 0.72 - 1.1);
        targetPanOffsetRef.current = clampPanOffset(targetX, targetZ);
        showToast('Kamera zaměřena na bod');
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (buildModeRef.current || isPanning) {
        e.preventDefault();
      }
    };

    // Zoom-to-Cursor (orthographicSize 4..25)
    let orthoReportAccum = 0;
    const onWheel = (e: WheelEvent) => {
      if (studioDrawerRef.current !== 'none') return;
      e.preventDefault();

      const hasBefore = raycastGround(e.clientX, e.clientY, _hitVec);
      const beforeX = _hitVec.x;
      const beforeZ = _hitVec.z;

      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      const nextSize = clampOrthoSize(targetOrthoSizeRef.current * factor);
      targetOrthoSizeRef.current = nextSize;
      // Instant projection probe for exact cursor world compensation
      const prevSize = currentOrthoSize;
      applyProjection(nextSize);
      if (hasBefore && raycastGround(e.clientX, e.clientY, _hitVec)) {
        const delta = computeZoomToCursorDelta(beforeX, beforeZ, _hitVec.x, _hitVec.z);
        targetPanOffsetRef.current = clampPanOffset(
          targetPanOffsetRef.current.x + delta.dx,
          targetPanOffsetRef.current.z + delta.dz
        );
      }
      applyProjection(prevSize);

      orthoReportAccum += 1;
      setOrthoSizeDisplay(Math.round(nextSize * 10) / 10);
    };

    // Keyboard input tracking on window
    const pressedKeys = pressedKeysRef.current;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      proceduralAudio.unlock();
      if (gameModeRef.current !== 'playing' || studioDrawerRef.current !== 'none') return;

      const code = e.code;
      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      if (!pressedKeys.has(code)) {
        if (code === 'Space') pendingActionRef.current.jump = true;
        if (code === 'KeyE') pendingActionRef.current.interact = true;
        if (code === 'KeyF') pendingActionRef.current.attack = true;
        if (code === 'KeyC') pendingActionRef.current.crouch = true;
      }
      pressedKeys.add(code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
    };
    const onBlur = () => {
      pressedKeys.clear();
      isPanning = false;
      beltDragStart = null;
    };
    const onVisibility = () => {
      if (document.hidden) {
        pressedKeys.clear();
        isPanning = false;
        beltDragStart = null;
      }
    };
    const onPointerUnlock = () => proceduralAudio.unlock();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerdown', onPointerUnlock, { passive: true });
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('visibilitychange', onVisibility);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || window.innerWidth || 1280;
      const h = container.clientHeight || window.innerHeight || 720;
      applyProjection(currentOrthoSize);
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let hudAccum = 0;
    let tourTime = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function processEvents(s: LocomotionState) {
      if (s.events.length === 0) return;
      const newest = s.events[0];
      if (newest.id <= lastEventIdRef.current) return;
      lastEventIdRef.current = newest.id;
      const tag = newest.tag;
      proceduralAudio.playEvent(tag);

      if (tag === 'PunchHit_L' || tag === 'PunchHit_R') {
        const hitX = s.x - Math.sin(s.yaw) * 0.85;
        const hitZ = s.z - Math.cos(s.yaw) * 0.85;
        particles.spawnBurst(hitX, s.y + 1.15, hitZ, 12, 0xf59e0b, 2.8, 0.35, 1.0, 4.5);
      } else if (tag === 'LandImpact') {
        particles.spawnBurst(s.x, s.y + 0.05, s.z, 10, 0xdbe4ee, 2.1, 0.42, 1.25, 3.8);
      } else if (tag === 'JumpTakeoff') {
        particles.spawnBurst(s.x, s.y + 0.05, s.z, 6, 0xdbe4ee, 1.4, 0.34, 0.9, 3.2);
      } else if (tag === 'SlideStart') {
        particles.spawnBurst(s.x, s.y + 0.06, s.z, 10, 0xcbd5e1, 1.8, 0.5, 1.15, 2.4);
      } else if (tag.startsWith('Footstep') || tag.startsWith('StairStep')) {
        particles.spawnBurst(s.x, s.y + 0.04, s.z, 3, 0xdce4ed, 0.85, 0.28, 0.65, 2.2);
      } else if (tag === 'BodyImpactGround') {
        particles.spawnBurst(s.x, s.y + 0.08, s.z, 14, 0xdbe4ee, 2.4, 0.5, 1.35, 4.2);
      } else if (tag === 'ButtonPressed' || tag === 'LeverToggled' || tag === 'ItemAttached' || tag.startsWith('DoorSwing')) {
        particles.spawnBurst(s.x - Math.sin(s.yaw) * 0.65, s.y + 0.95, s.z - Math.cos(s.yaw) * 0.65, 8, 0xf59e0b, 1.6, 0.38, 0.8, 2.5);
      }
    }

    function syncVisuals(dt: number) {
      const s = simRef.current;
      const cfg = configRef.current;
      const mode = gameModeRef.current;

      rig.root.position.set(s.x, s.y, s.z);
      rig.root.rotation.y = s.yaw;

      updateHumanoidPose(rig, s, dt);

      contactShadow.position.set(s.x, s.groundHeight + 0.018, s.z);
      const airScale = Math.max(0.4, 1 - (s.y - s.groundHeight) * 0.28);
      contactShadow.scale.set(airScale, airScale, 1);
      contactShadowMat.opacity = 0.54 * airScale;

      course.doorPivot.rotation.y = -s.doorOpenAmount * (Math.PI * 0.52);
      course.leverPivot.rotation.x = -0.55 + s.leverAngle * 1.1;
      course.dummyPivot.rotation.x = -s.dummyHitTilt;
      course.buttonCap.position.y = 1.08 - s.buttonPressedAmount * 0.045;
      course.buttonMat.color.setHex(s.buttonPressedAmount > 0.5 ? 0x10b981 : 0xd97706);
      course.buttonMat.emissive.setHex(s.buttonPressedAmount > 0.5 ? 0x065f46 : 0x92400e);
      course.leverTipMat.color.setHex(s.leverAngle > 0.5 ? 0x10b981 : 0xd97706);

      rig.root.updateMatrixWorld(true);

      if (s.cubePickedUp) {
        rig.carrySocket.getWorldPosition(_carryWorldPos);
        course.pickupCrate.position.lerp(_carryWorldPos, 1 - Math.exp(-16 * dt));
        course.pickupCrate.rotation.y = s.yaw;
      } else {
        course.pickupCrate.position.lerp(course.pickupHomePos, 1 - Math.exp(-10 * dt));
        course.pickupCrate.rotation.y = 0;
      }

      const showG = showGizmosRef.current && mode !== 'title';
      gizmoGroup.visible = showG;
      if (showG) {
        sphereGizmo.position.set(s.x, s.y + 0.1 - cfg.rayLength, s.z);
        const rScale = cfg.sphereRadius / 0.2;
        sphereGizmo.scale.set(rScale, rScale, rScale);
        sphereGizmoMat.color.setHex(s.isGrounded ? 0x10b981 : 0xf59e0b);

        const speedMag = Math.hypot(s.vx, s.vz);
        arrowHelper.position.set(s.x, s.y + 0.08, s.z);
        if (speedMag > 0.15) {
          _arrowDir.set(s.vx / speedMag, 0, s.vz / speedMag);
          arrowHelper.setDirection(_arrowDir);
          arrowHelper.setLength(Math.min(2.0, 0.45 + speedMag * 0.28), 0.22, 0.14);
          arrowHelper.visible = true;
        } else {
          arrowHelper.visible = false;
        }
      }

      // Sync placed factory buildings & animated belt arrows
      factory.syncPlaced(placedBuildingsRef.current);
      factory.animate(s.elapsed);

      // Update build ghost preview & L-shape Manhattan belt drag preview
      const showBuild = buildModeRef.current && mode === 'playing' && studioDrawerRef.current === 'none';
      if (showBuild && hasHoverWorld) {
        const shiftFree = pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight');
        const gx = shiftFree ? Math.round(hoverWorldX * 10) / 10 : Math.round(hoverWorldX);
        const gz = shiftFree ? Math.round(hoverWorldZ * 10) / 10 : Math.round(hoverWorldZ);

        if (beltDragStart && buildItemRef.current === 'belt') {
          const endCell = snapToGrid(hoverWorldX, hoverWorldZ, 1);
          const path = computeManhattanBeltPath(beltDragStart, endCell, buildRotationRef.current);
          const flags = path.map((p) => !isCellOccupied(p.x, p.z, placedBuildingsRef.current, STATIC_BUILD_OBSTACLES));
          factory.syncGhost('belt', gx, gz, buildRotationRef.current, true, false);
          factory.overlayGroup.visible = true;
          factory.overlayGroup.position.set(endCell.x, 0, endCell.z);
          factory.syncBeltPreview(path, flags, true);
        } else {
          const valid = !isCellOccupied(gx, gz, placedBuildingsRef.current, STATIC_BUILD_OBSTACLES);
          factory.syncGhost(buildItemRef.current, gx, gz, buildRotationRef.current, valid, true);
          factory.syncBeltPreview([], [], false);
        }
      } else {
        factory.syncGhost(buildItemRef.current, 0, 0, buildRotationRef.current, true, false);
        factory.syncBeltPreview([], [], false);
      }

      // Smooth 2.5D isometric camera damping (yaw, elevation, orthoSize, pan)
      const targetYaw = getIsometricYawRadians(isoAngleIndexRef.current);
      const targetElev = ISO_PROJECTIONS[isoProjectionRef.current].elevationRad;
      currentElevation += (targetElev - currentElevation) * (1 - Math.exp(-8 * dt));

      const panDamp = 1 - Math.exp(-9 * dt);
      panOffsetRef.current.x += (targetPanOffsetRef.current.x - panOffsetRef.current.x) * panDamp;
      panOffsetRef.current.z += (targetPanOffsetRef.current.z - panOffsetRef.current.z) * panDamp;

      if (mode === 'title') {
        tourTime += dt * 0.25;
        currentIsoYaw = dampAngleRad(currentIsoYaw, targetYaw + Math.sin(tourTime) * 0.14, 3.2, dt);
        _desiredTarget.set(0.0, 0.9, -1.6);
      } else {
        currentIsoYaw = dampAngleRad(currentIsoYaw, targetYaw, 8.5, dt);
        _desiredTarget.set(
          s.x * 0.72 + panOffsetRef.current.x,
          s.y + 0.85,
          s.z * 0.72 - 1.1 + panOffsetRef.current.z
        );
      }

      const targetDamp = 1 - Math.exp(-6.5 * dt);
      _currentTarget.lerp(_desiredTarget, targetDamp);

      const nextOrtho = currentOrthoSize + (targetOrthoSizeRef.current - currentOrthoSize) * (1 - Math.exp(-10 * dt));
      if (Math.abs(nextOrtho - currentOrthoSize) > 0.002) {
        currentOrthoSize = nextOrtho;
        applyProjection(currentOrthoSize);
      }
      document.body.dataset.orthoSize = currentOrthoSize.toFixed(1);

      const cosE = Math.cos(currentElevation);
      const sinE = Math.sin(currentElevation);
      camera.position.set(
        _currentTarget.x + Math.sin(currentIsoYaw) * cosE * ISO_DISTANCE,
        _currentTarget.y + sinE * ISO_DISTANCE,
        _currentTarget.z + Math.cos(currentIsoYaw) * cosE * ISO_DISTANCE
      );
      camera.lookAt(_currentTarget);

      if (s.cameraTrauma > 0.005 && mode === 'playing') {
        const shake = s.cameraTrauma * s.cameraTrauma;
        camera.rotation.z += Math.sin(s.elapsed * 43) * shake * 0.022;
        camera.position.y += Math.cos(s.elapsed * 37) * shake * 0.06;
      }

      camera.updateMatrixWorld(true);
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

      // Occlusion fade: smoothly lower tall structure opacity to 30% when blocking the hero
      for (const occ of course.occluders) {
        const blocking =
          mode !== 'title' &&
          isOccluderBlockingHero(
            camera.position.x,
            camera.position.y,
            camera.position.z,
            s.x,
            s.y + 1.0,
            s.z,
            occ.center.x,
            occ.center.y,
            occ.center.z,
            occ.radius
          );
        const goal = blocking ? 0.3 : 1.0;
        occ.opacity += (goal - occ.opacity) * (1 - Math.exp(-10 * dt));
        const isFaded = occ.opacity < 0.985;
        for (const mat of occ.materials) {
          mat.transparent = isFaded;
          mat.opacity = isFaded ? occ.opacity : 1.0;
          mat.depthWrite = !isFaded;
        }
      }

      // Project world-space (E) interaction buttons directly onto DOM refs
      const hidePrompts = mode !== 'playing' || studioDrawerRef.current !== 'none' || buildModeRef.current;
      const cw = renderer.domElement.clientWidth || container?.clientWidth || 1280;
      const ch = renderer.domElement.clientHeight || container?.clientHeight || 720;
      for (const item of s.interactables) {
        const el = promptBtnRefs.current[item.id];
        if (!el) continue;
        if (hidePrompts) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        _projVec.set(item.x, item.y + item.anchorY, item.z);
        const distToCam = camera.position.distanceTo(_projVec);
        _projVec.project(camera);
        const onScreen =
          distToCam >= 2.2 &&
          _projVec.z >= -1 &&
          _projVec.z <= 1 &&
          Math.abs(_projVec.x) <= 0.92 &&
          Math.abs(_projVec.y) <= 0.88;
        if (!onScreen) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        const sx = (_projVec.x * 0.5 + 0.5) * cw;
        const sy = (-_projVec.y * 0.5 + 0.5) * ch;
        const isNear = s.nearestInteractableId === item.id;
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = isNear ? '1' : '0.88';
        el.style.pointerEvents = 'auto';
        el.style.zIndex = isNear ? '16' : '11';
        el.dataset.near = isNear ? 'true' : 'false';
      }

      // Silence unused var lint while keeping latest cursor tracked
      void cursorClientX;
      void cursorClientY;
      void orthoReportAccum;
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      const mode = gameModeRef.current;
      const dt = mode === 'paused' ? 0 : rawDt * timeScaleRef.current;
      lastTime = now;

      if (mode === 'title') {
        simRef.current.elapsed += rawDt;
        particles.update(rawDt);
        syncVisuals(rawDt);
      } else if (mode === 'paused') {
        syncVisuals(0.016);
      } else {
        const allowInput = mode === 'playing' && studioDrawerRef.current === 'none';
        const screenX = allowInput
          ? (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight') ? 1 : 0) -
            (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft') ? 1 : 0)
          : 0;
        const screenY = allowInput
          ? (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp') ? 1 : 0) -
            (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown') ? 1 : 0)
          : 0;

        // In Build Mode, WASD pans the factory camera cleanly; in Gameplay, WASD moves the hero!
        if (buildModeRef.current && (screenX !== 0 || screenY !== 0)) {
          const panSpeed = Math.max(4, currentOrthoSize * 1.15);
          const mapped = screenInputToWorld(screenX, screenY, currentIsoYaw);
          targetPanOffsetRef.current = clampPanOffset(
            targetPanOffsetRef.current.x + mapped.moveX * panSpeed * rawDt,
            targetPanOffsetRef.current.z - mapped.moveZ * panSpeed * rawDt
          );
          stepLocomotion(
            simRef.current,
            {
              moveX: 0,
              moveZ: 0,
              sprint: false,
              crouchToggle: false,
              jumpPressed: false,
              interactPressed: false,
              attackPressed: false,
              blockHeld: false,
            },
            configRef.current,
            dt
          );
        } else {
          const mapped =
            screenX !== 0 || screenY !== 0
              ? screenInputToWorld(screenX, screenY, currentIsoYaw)
              : { moveX: 0, moveZ: 0 };

          const input: InputSnapshot = {
            moveX: mapped.moveX,
            moveZ: mapped.moveZ,
            sprint: allowInput && (pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight')),
            crouchToggle: allowInput && pendingActionRef.current.crouch,
            jumpPressed: allowInput && pendingActionRef.current.jump,
            interactPressed: allowInput && pendingActionRef.current.interact,
            attackPressed: allowInput && pendingActionRef.current.attack,
            blockHeld: allowInput && pressedKeys.has('KeyQ'),
          };
          pendingActionRef.current.crouch = false;
          pendingActionRef.current.jump = false;
          pendingActionRef.current.interact = false;
          pendingActionRef.current.attack = false;

          stepLocomotion(simRef.current, input, configRef.current, dt);
        }

        processEvents(simRef.current);
        particles.update(rawDt);
        syncVisuals(dt || 0.016);

        if (
          mode === 'playing' &&
          !victoryFiredRef.current &&
          simRef.current.completedStationIds.length >= simRef.current.interactables.length
        ) {
          victoryFiredRef.current = true;
          proceduralAudio.playVictory();
          onAllCompletedRef.current();
        }

        hudAccum += rawDt;
        if (hudAccum >= 0.1) {
          hudAccum = 0;
          onHudUpdateRef.current(buildHudSnapshot(simRef.current));
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    syncVisuals(0.016);
    onHudUpdateRef.current(buildHudSnapshot(simRef.current));
    renderer.render(scene, camera);
    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerdown', onPointerUnlock);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('wheel', onWheel);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', handleLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleRestored);
      particles.dispose();
      factory.dispose();
      rig.geometries.forEach((g) => g.dispose());
      rig.materials.forEach((m) => m.dispose());
      course.disposables.geometries.forEach((g) => g.dispose());
      course.disposables.materials.forEach((m) => m.dispose());
      course.disposables.textures.forEach((t) => t.dispose());
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      shadowTex.dispose();
      sphereGizmoGeo.dispose();
      sphereGizmoMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [simRef, configRef]);

  const handleAction = (clipId: string) => {
    proceduralAudio.unlock();
    triggerClipPreview(simRef.current, clipId, configRef.current);
    onHudUpdate(buildHudSnapshot(simRef.current));
  };

  const handleInteractStation = (itemId: string) => {
    proceduralAudio.unlock();
    triggerInteractable(simRef.current, itemId, configRef.current);
    onHudUpdate(buildHudSnapshot(simRef.current));
  };

  const handleCrouchToggle = () => {
    proceduralAudio.unlock();
    pendingActionRef.current.crouch = true;
  };

  const handleReset = () => {
    proceduralAudio.unlock();
    victoryFiredRef.current = false;
    lastEventIdRef.current = 0;
    targetPanOffsetRef.current = { x: 0, z: 0 };
    resetState(simRef.current);
    onHudUpdate(buildHudSnapshot(simRef.current));
  };

  const activeClipMeta = hud.activeClipId ? ANIMATION_CLIP_MAP.get(hud.activeClipId) : null;
  const worldInteractables = simRef.current.interactables;
  const showGameplayHud = gameMode === 'playing' && studioDrawer === 'none';

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-[#c9d4df]">
      <div ref={mountRef} className="h-full w-full" />

      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 text-white">
          <div className="hud-surface rounded-xl px-6 py-5 text-center">
            <h2 className="text-lg font-semibold text-white">WebGL kontext byl přerušen</h2>
            <p className="mt-1 text-sm text-white/75">Obnovte stránku pro znovunačtení 3D scény.</p>
          </div>
        </div>
      )}

      {/* World-space clickable (E) interaction buttons projected above each station */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-label="Interakční body ve scéně">
        {worldInteractables.map((item) => {
          const isNear = hud.nearestInteractable?.id === item.id;
          const isDone = hud.completedStationIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              ref={(el) => {
                promptBtnRefs.current[item.id] = el;
              }}
              onClick={(e) => {
                e.currentTarget.blur();
                handleInteractStation(item.id);
              }}
              className={`absolute top-0 left-0 inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium text-white whitespace-nowrap transition-colors ${
                isNear
                  ? 'border-[#f59e0b] bg-black/80 shadow-lg'
                  : 'border-white/20 bg-black/65 hover:border-[#f59e0b] hover:bg-black/80'
              }`}
              style={{ opacity: 0 }}
            >
              <span
                className={`inline-flex h-4 w-4 items-center justify-center rounded font-mono text-[10px] font-bold ${
                  isNear
                    ? 'bg-[#f59e0b] text-black'
                    : isDone
                      ? 'bg-emerald-500 text-black'
                      : 'bg-white/20 text-white'
                }`}
              >
                {isDone && !isNear ? <Check className="h-3 w-3 stroke-[3]" /> : 'E'}
              </span>
              <span>{isNear ? item.actionLabel : item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Top-Left Compact Gameplay Basic Info (White text on 65% Black bg) */}
      {showGameplayHud && (
        <div className="pointer-events-none absolute top-4 left-4 z-20 flex flex-col gap-2">
          <div className="hud-surface min-w-[260px] max-w-[310px] rounded-xl px-4 py-3 shadow-lg">
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-display text-base font-bold tracking-tight text-white">
                {buildMode ? 'Stavba gridu' : STATE_LABELS[hud.activeState] ?? hud.activeState}
              </span>
              <span className="font-mono text-xs text-white/75 tabular-nums">
                {buildMode && hoverCell
                  ? `X:${hoverCell.x.toFixed(0)} Z:${hoverCell.z.toFixed(0)}`
                  : activeClipMeta
                    ? activeClipMeta.name
                    : '—'}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-x-3 text-xs font-mono tabular-nums">
              <div>
                <div className="text-[10px] text-white/55">Speed</div>
                <div className="text-sm font-semibold text-white">{hud.speedParam.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-[10px] text-white/55">Size</div>
                <div className="text-sm font-semibold text-white">{orthoSizeDisplay.toFixed(1)}</div>
              </div>
              <div>
                <div className="text-[10px] text-white/55">Y</div>
                <div className="text-sm font-semibold text-white">{hud.elevation.toFixed(2)}m</div>
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-2 border-t border-white/15 pt-2 text-[11px] text-white/85">
              <span className={hud.isGrounded ? 'font-semibold text-emerald-300' : 'font-semibold text-amber-300'}>
                {hud.isGrounded ? 'Na zemi' : 'Ve vzduchu'}
              </span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span className="truncate">{hud.surfaceName}</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span className="whitespace-nowrap">{ISO_PROJECTIONS[isoProjection].elevationDeg.toFixed(1)}°</span>
            </div>

            <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-white/80">
              <span>
                Úkoly{' '}
                <strong className="font-mono font-semibold text-[#fbbf24] tabular-nums">
                  {hud.completedCount}/{hud.totalStations}
                </strong>
                {placedBuildings.length > 0 && (
                  <>
                    {' '}· Objekty{' '}
                    <strong className="font-mono font-semibold text-emerald-300 tabular-nums">
                      {placedBuildings.length}
                    </strong>
                  </>
                )}
              </span>
              <span className="font-mono tabular-nums text-white/70">{formatTime(hud.courseTimer)}</span>
            </div>
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full origin-left bg-[#f59e0b] transition-transform duration-200"
                style={{
                  transform: `scaleX(${hud.totalStations > 0 ? hud.completedCount / hud.totalStations : 0})`,
                }}
              />
            </div>
          </div>

          {hud.lastEventTag && (
            <div className="hud-surface inline-flex w-fit items-center gap-2 rounded-lg px-3 py-1.5 text-xs shadow-md">
              <span className="text-white/60">Event</span>
              <span className="font-mono font-medium text-white">{hud.lastEventTag}</span>
            </div>
          )}

          {toastMsg && (
            <div className="hud-surface inline-flex w-fit items-center gap-2 rounded-lg border border-[#f59e0b]/70 px-3 py-1.5 text-xs font-medium text-[#fbbf24] shadow-md">
              {toastMsg}
            </div>
          )}
        </div>
      )}

      {/* Always-visible 90° Isometric Camera Rotator + Build Toggle (top-right below utility bar) */}
      {showGameplayHud && (
        <div className="pointer-events-none absolute top-[62px] right-4 z-20 flex flex-col items-end gap-1.5">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                handleFocusHome();
              }}
              title="Zaměřit zpět na postavu (Home)"
              aria-label="Zaměřit zpět na postavu"
              className="hud-surface inline-flex h-10 w-10 items-center justify-center rounded-lg text-white/90 shadow-lg transition-colors hover:bg-black/80 hover:text-white"
            >
              <Home className="h-4 w-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="toggle-build-mode"
              onClick={(e) => {
                e.currentTarget.blur();
                setBuildMode((v) => !v);
              }}
              title="Režim stavby na mřížce (B)"
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold shadow-lg transition-colors whitespace-nowrap ${
                buildMode
                  ? 'border-[#f59e0b] bg-[#f59e0b] text-black'
                  : 'hud-surface border-white/15 text-white hover:bg-black/80'
              }`}
            >
              <Hammer className="h-3.5 w-3.5" />
              <span>Stavba</span>
            </button>

            <div
              className="hud-surface flex items-center gap-0.5 rounded-lg p-1 shadow-lg"
              aria-label="Izometrická kamera — otočení o 90°"
            >
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setIsoAngleIndex((prev) => wrapIsoAngleIndex(prev - 1));
                }}
                title="Otočit kameru o 90° vlevo (Z)"
                aria-label="Otočit kameru o 90° vlevo"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <div className="flex min-w-[74px] flex-col items-center justify-center px-1 leading-tight select-none">
                <span className="font-mono text-xs font-semibold text-white tabular-nums">
                  {ISOMETRIC_ANGLES[isoAngleIndex].label} {ISOMETRIC_ANGLES[isoAngleIndex].compass}
                </span>
                <span className="text-[10px] text-white/55">ISO Z/X</span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setIsoAngleIndex((prev) => wrapIsoAngleIndex(prev + 1));
                }}
                title="Otočit kameru o 90° vpravo (X)"
                aria-label="Otočit kameru o 90° vpravo"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white"
              >
                <RotateCw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Compact Factory Build Palette shown only when Build Mode is active */}
          {buildMode && (
            <div className="hud-surface pointer-events-auto flex flex-wrap items-center gap-1 rounded-lg p-1 shadow-lg">
              {BUILD_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setBuildItem(item.id);
                  }}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    buildItem === item.id
                      ? 'bg-[#f59e0b] text-black font-semibold'
                      : 'text-white/85 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {item.shortLabel}
                </button>
              ))}
              <div className="mx-0.5 h-5 w-px bg-white/20" />
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setBuildRotation((prev) => wrapIsoAngleIndex(prev + 1));
                }}
                title="Otočit náhled o 90° (R)"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 font-mono text-[11px] font-medium text-white hover:bg-white/15"
              >
                <RotateCw className="h-3 w-3" />
                {buildRotation * 90}°
              </button>
              {placedBuildings.length > 0 && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setPlacedBuildings([]);
                  }}
                  title="Vymazat postavené objekty"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-white/75 hover:bg-red-500/30 hover:text-red-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Contextual Center-Top Prompt when standing near a station */}
      {showGameplayHud && !buildMode && hud.nearestInteractable && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              handleInteractStation(hud.nearestInteractable!.id);
            }}
            className="pointer-events-auto inline-flex items-center gap-2.5 rounded-lg border border-[#f59e0b] bg-black/75 px-4 py-2 text-xs font-medium text-white shadow-lg transition-colors hover:bg-black/90"
          >
            <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#f59e0b] font-mono text-[11px] font-bold text-black">
              E
            </span>
            <span className="whitespace-nowrap">{hud.nearestInteractable.actionLabel}</span>
            <span className="text-white/40">·</span>
            <span className="text-white/80 whitespace-nowrap">{hud.nearestInteractable.label}</span>
          </button>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      {showGameplayHud && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 flex w-[min(1080px,95vw)] -translate-x-1/2 flex-col items-center">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setDockOpen((v) => !v);
            }}
            className="hud-surface pointer-events-auto mb-1 inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-black/80"
            aria-expanded={dockOpen}
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>{dockOpen ? 'Skrýt panel (H)' : 'Zobrazit ovládání (H)'}</span>
          </button>

          {dockOpen && (
            <div className="hud-surface pointer-events-auto w-full rounded-xl p-2.5 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2">
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['actions', 'Pohyb a klipy'],
                      ['settings', 'Režim a fyzika'],
                      ['camera', 'Kamera a gizma'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setDockTab(id);
                      }}
                      className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        dockTab === id
                          ? 'bg-[#f59e0b] text-black font-semibold'
                          : 'text-white/80 hover:bg-white/12 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 text-[11px] text-white/70">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleReset();
                    }}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 font-medium text-white/85 hover:bg-white/12 hover:text-white whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                </div>
              </div>

              {dockTab === 'actions' && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleCrouchToggle();
                    }}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      hud.isCrouching
                        ? 'border-[#f59e0b] bg-[#f59e0b] text-black font-semibold'
                        : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    Podřep (C)
                  </button>
                  {[
                    ['Skok (Space)', () => handleAction('jump_start')],
                    ['Skluz', () => handleAction('slide')],
                    ['Výšvih', () => handleAction('climb_ledge')],
                    ['Tlačítko', () => handleAction('push_button')],
                    ['Páka', () => handleAction('lever_pull')],
                    ['Dveře', () => handleAction('open_door')],
                    [hud.cubePickedUp ? 'Položit bednu' : 'Zvednout bednu', () => handleAction('pick_up')],
                    ['Úder (F)', () => handleAction(simRef.current.attackVariant % 2 === 0 ? 'punch_l' : 'punch_r')],
                    ['Zásah', () => handleAction('hit_react')],
                    ['Sražení', () => handleAction('knockdown')],
                    ['Smrt', () => handleAction('death')],
                  ].map(([label, fn]) => (
                    <button
                      key={label as string}
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        (fn as () => void)();
                      }}
                      className="rounded-md border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/20"
                    >
                      {label as string}
                    </button>
                  ))}
                </div>
              )}

              {dockTab === 'settings' && (
                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-white/75">Režim pohybu</span>
                    <div className="flex rounded-md border border-white/20 bg-white/10 p-0.5">
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ applyRootMotion: true })}
                        className={`flex-1 rounded py-1 text-[11px] font-medium whitespace-nowrap ${
                          config.applyRootMotion ? 'bg-[#f59e0b] text-black font-semibold' : 'text-white/80'
                        }`}
                      >
                        Root Motion
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ applyRootMotion: false })}
                        className={`flex-1 rounded py-1 text-[11px] font-medium whitespace-nowrap ${
                          !config.applyRootMotion ? 'bg-[#f59e0b] text-black font-semibold' : 'text-white/80'
                        }`}
                      >
                        In-Place
                      </button>
                    </div>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="flex justify-between text-[11px] text-white/75">
                      <span>walkSpeed</span>
                      <span className="font-mono tabular-nums text-white">{config.walkSpeed.toFixed(1)} m/s</span>
                    </span>
                    <input
                      type="range"
                      min={0.8}
                      max={4.0}
                      step={0.1}
                      value={config.walkSpeed}
                      onChange={(e) => onUpdateConfig({ walkSpeed: parseFloat(e.target.value) })}
                      className="studio-slider"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="flex justify-between text-[11px] text-white/75">
                      <span>runSpeed</span>
                      <span className="font-mono tabular-nums text-white">{config.runSpeed.toFixed(1)} m/s</span>
                    </span>
                    <input
                      type="range"
                      min={3.0}
                      max={8.5}
                      step={0.1}
                      value={config.runSpeed}
                      onChange={(e) => onUpdateConfig({ runSpeed: parseFloat(e.target.value) })}
                      className="studio-slider"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="flex justify-between text-[11px] text-white/75">
                      <span>jumpHeight</span>
                      <span className="font-mono tabular-nums text-white">{config.jumpHeight.toFixed(2)} m</span>
                    </span>
                    <input
                      type="range"
                      min={0.5}
                      max={2.6}
                      step={0.05}
                      value={config.jumpHeight}
                      onChange={(e) => onUpdateConfig({ jumpHeight: parseFloat(e.target.value) })}
                      className="studio-slider"
                    />
                  </label>
                </div>
              )}

              {dockTab === 'camera' && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ISOMETRIC_ANGLES.map((angle) => (
                      <button
                        key={angle.index}
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setIsoAngleIndex(angle.index as 0 | 1 | 2 | 3);
                        }}
                        className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          isoAngleIndex === angle.index
                            ? 'border-[#f59e0b] bg-[#f59e0b] text-black font-semibold'
                            : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                        }`}
                      >
                        {angle.label} {angle.compass}
                      </button>
                    ))}

                    <div className="flex rounded-md border border-white/20 bg-white/10 p-0.5" aria-label="Sklon projekce">
                      {(['true', 'fake'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            setIsoProjection(mode);
                          }}
                          className={`rounded px-2 py-1 font-mono text-[11px] font-medium whitespace-nowrap ${
                            isoProjection === mode ? 'bg-[#f59e0b] text-black font-semibold' : 'text-white/80 hover:text-white'
                          }`}
                        >
                          {mode === 'true' ? '35.3° True' : '30° Fake'}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-0.5 rounded-md border border-white/20 bg-white/10 p-0.5" aria-label="Záložky kamery">
                      <Bookmark className="mx-1 h-3 w-3 text-white/55" />
                      {([1, 2, 3, 4] as const).map((slot) => {
                        const saved = Boolean(bookmarks[slot]);
                        return (
                          <button
                            key={slot}
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              if (e.ctrlKey || e.shiftKey) handleSaveBookmark(slot);
                              else handleRecallBookmark(slot);
                            }}
                            title={`Klik: načíst ${slot} (Alt+${slot}) · Ctrl+klik / Ctrl+${slot}: uložit`}
                            className={`h-6 w-6 rounded font-mono text-[11px] font-semibold transition-colors ${
                              saved ? 'bg-emerald-500/80 text-black' : 'text-white/70 hover:bg-white/15 hover:text-white'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex rounded-md border border-white/20 bg-white/10 p-0.5" aria-label="Rychlost animace">
                      {[0.25, 0.5, 1.0].map((s) => (
                        <button
                          key={s}
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            setTimeScale(s);
                          }}
                          className={`rounded px-2 py-1 font-mono text-[11px] font-medium whitespace-nowrap ${
                            timeScale === s ? 'bg-[#f59e0b] text-black font-semibold' : 'text-white/80 hover:text-white'
                          }`}
                        >
                          {s}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-white whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showGizmos}
                      onChange={(e) => setShowGizmos(e.target.checked)}
                      className="h-4 w-4 rounded border-white/30 accent-[#f59e0b]"
                    />
                    Gizmo
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Compact single-line gameplay control hint on 65% black */}
          <div className="hud-surface mt-1.5 hidden rounded-md px-3 py-1 text-center text-[11px] font-medium text-white shadow-md sm:block">
            {buildMode
              ? 'Klik postavit · Tah pásu L-trasa · Pravý smazat · R otočit 90° · Shift bez snapu · WASD pan · Kolečko zoom k myši · B zpět'
              : 'WASD pohyb · Z/X kamera 90° · Kolečko zoom k myši · MMB/RMB pan · Dvojklik focus · Home reset · B stavba · Ctrl+1..4 záložka'}
          </div>
        </div>
      )}
    </div>
  );
};
