export type IsoProjectionMode = 'true' | 'fake';

export interface IsoProjectionPreset {
  id: IsoProjectionMode;
  label: string;
  elevationDeg: number;
  elevationRad: number;
}

export const ISO_PROJECTIONS: Record<IsoProjectionMode, IsoProjectionPreset> = {
  true: {
    id: 'true',
    label: '35.264° True',
    elevationDeg: 35.264,
    elevationRad: Math.atan(1 / Math.sqrt(2)),
  },
  fake: {
    id: 'fake',
    label: '30° Fake',
    elevationDeg: 30,
    elevationRad: (30 * Math.PI) / 180,
  },
};

export const ISO_ORTHO_SIZE_MIN = 4;
export const ISO_ORTHO_SIZE_MAX = 25;
export const ISO_ORTHO_SIZE_DEFAULT = 7.8;
export const ISO_MAP_PAN_LIMIT = 12;

export type BuildItemKind = 'assembler' | 'belt' | 'pylon';

export interface BuildItemMeta {
  id: BuildItemKind;
  label: string;
  shortLabel: string;
  colorHex: number;
  rangeRadius?: number;
}

export const BUILD_ITEMS: BuildItemMeta[] = [
  { id: 'assembler', label: 'Montážní blok', shortLabel: 'Blok', colorHex: 0x3b82f6 },
  { id: 'belt', label: 'Dopravní pás', shortLabel: 'Pás', colorHex: 0xf59e0b },
  { id: 'pylon', label: 'Stožár', shortLabel: 'Stožár', colorHex: 0x10b981, rangeRadius: 4.5 },
];

export interface GridCell {
  x: number;
  z: number;
}

export interface BeltPathCell {
  x: number;
  z: number;
  rotationIndex: 0 | 1 | 2 | 3; // 0: -Z (N), 1: +X (E), 2: +Z (S), 3: -X (W)
}

export interface PlacedBuilding {
  id: string;
  kind: BuildItemKind;
  x: number;
  z: number;
  rotationIndex: 0 | 1 | 2 | 3;
}

export interface CameraBookmark {
  slot: 1 | 2 | 3 | 4;
  panX: number;
  panZ: number;
  isoAngle: 0 | 1 | 2 | 3;
  orthoSize: number;
}

export interface RectObstacle {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

/**
 * Classic 2:1 factory isometric projection (World grid -> Screen px).
 */
export function worldToIsoScreen(
  gx: number,
  gy: number,
  tileW = 64,
  tileH = 32
): { screenX: number; screenY: number } {
  return {
    screenX: (gx - gy) * tileW * 0.5,
    screenY: (gx + gy) * tileH * 0.5,
  };
}

/**
 * Classic 2:1 factory isometric inverse projection (Screen px -> World grid).
 */
export function isoScreenToWorld(
  screenX: number,
  screenY: number,
  tileW = 64,
  tileH = 32
): { gx: number; gy: number } {
  const halfW = tileW * 0.5;
  const halfH = tileH * 0.5;
  return {
    gx: (screenX / halfW + screenY / halfH) * 0.5,
    gy: (screenY / halfH - screenX / halfW) * 0.5,
  };
}

/**
 * Snaps world XZ coordinate to nearest grid step (default 1m).
 */
export function snapToGrid(x: number, z: number, step = 1): GridCell {
  const safeStep = step > 0 ? step : 1;
  return {
    x: Math.round(x / safeStep) * safeStep,
    z: Math.round(z / safeStep) * safeStep,
  };
}

export function clampOrthoSize(size: number): number {
  return Math.max(ISO_ORTHO_SIZE_MIN, Math.min(ISO_ORTHO_SIZE_MAX, size));
}

export function clampPanOffset(panX: number, panZ: number, limit = ISO_MAP_PAN_LIMIT): GridCell {
  return {
    x: Math.max(-limit, Math.min(limit, panX)),
    z: Math.max(-limit, Math.min(limit, panZ)),
  };
}

/**
 * Computes pan compensation delta so the world point under cursor stays fixed when zooming.
 */
export function computeZoomToCursorDelta(
  beforeX: number,
  beforeZ: number,
  afterX: number,
  afterZ: number
): { dx: number; dz: number } {
  return {
    dx: beforeX - afterX,
    dz: beforeZ - afterZ,
  };
}

/**
 * Computes Manhattan L-shape conveyor belt path between two grid cells.
 */
export function computeManhattanBeltPath(
  start: GridCell,
  end: GridCell,
  defaultRotation: 0 | 1 | 2 | 3 = 0
): BeltPathCell[] {
  const sx = Math.round(start.x);
  const sz = Math.round(start.z);
  const ex = Math.round(end.x);
  const ez = Math.round(end.z);

  if (sx === ex && sz === ez) {
    return [{ x: sx, z: sz, rotationIndex: defaultRotation }];
  }

  const dx = ex - sx;
  const dz = ez - sz;
  const dirX: 0 | 1 | 2 | 3 = dx >= 0 ? 1 : 3;
  const dirZ: 0 | 1 | 2 | 3 = dz >= 0 ? 2 : 0;
  const stepX = dx >= 0 ? 1 : -1;
  const stepZ = dz >= 0 ? 1 : -1;

  const cells: BeltPathCell[] = [];
  const xFirst = Math.abs(dx) >= Math.abs(dz);

  if (xFirst) {
    for (let x = sx; x !== ex; x += stepX) {
      cells.push({ x, z: sz, rotationIndex: dirX });
    }
    for (let z = sz; z !== ez; z += stepZ) {
      cells.push({ x: ex, z, rotationIndex: dirZ });
    }
    cells.push({ x: ex, z: ez, rotationIndex: dz !== 0 ? dirZ : dirX });
  } else {
    for (let z = sz; z !== ez; z += stepZ) {
      cells.push({ x: sx, z, rotationIndex: dirZ });
    }
    for (let x = sx; x !== ex; x += stepX) {
      cells.push({ x, z: ez, rotationIndex: dirX });
    }
    cells.push({ x: ex, z: ez, rotationIndex: dx !== 0 ? dirX : dirZ });
  }

  return cells;
}

export function isCellOccupied(
  x: number,
  z: number,
  placed: ReadonlyArray<PlacedBuilding>,
  obstacles: ReadonlyArray<RectObstacle>,
  worldLimit = 11.2
): boolean {
  if (Math.abs(x) > worldLimit || Math.abs(z) > worldLimit) {
    return true;
  }
  const margin = 0.42;
  for (const obs of obstacles) {
    if (
      x + margin > obs.xMin &&
      x - margin < obs.xMax &&
      z + margin > obs.zMin &&
      z - margin < obs.zMax
    ) {
      return true;
    }
  }
  for (const b of placed) {
    if (Math.abs(b.x - x) < 0.72 && Math.abs(b.z - z) < 0.72) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether a tall occluder bounding sphere blocks the line of sight
 * from the isometric camera to the hero character.
 */
export function isOccluderBlockingHero(
  camX: number,
  camY: number,
  camZ: number,
  heroX: number,
  heroY: number,
  heroZ: number,
  occX: number,
  occY: number,
  occZ: number,
  occRadius: number
): boolean {
  const vx = heroX - camX;
  const vy = heroY - camY;
  const vz = heroZ - camZ;
  const lenSq = vx * vx + vy * vy + vz * vz;
  if (lenSq < 1e-4) return false;

  const wx = occX - camX;
  const wy = occY - camY;
  const wz = occZ - camZ;
  const t = (wx * vx + wy * vy + wz * vz) / lenSq;
  if (t <= 0.05 || t >= 0.94) return false;

  const px = camX + vx * t;
  const py = camY + vy * t;
  const pz = camZ + vz * t;
  const distSq = (occX - px) ** 2 + (occY - py) ** 2 + (occZ - pz) ** 2;
  return distSq <= occRadius * occRadius;
}

export function rotationIndexToYawRad(rotationIndex: 0 | 1 | 2 | 3): number {
  // 0: -Z (0), 1: +X (-PI/2), 2: +Z (PI), 3: -X (+PI/2)
  return -rotationIndex * (Math.PI / 2);
}
