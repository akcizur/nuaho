import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampOrthoSize,
  clampPanOffset,
  computeManhattanBeltPath,
  computeZoomToCursorDelta,
  isCellOccupied,
  isOccluderBlockingHero,
  isoScreenToWorld,
  snapToGrid,
  worldToIsoScreen,
} from './isometricGrid';

test('worldToIsoScreen and isoScreenToWorld round-trip accurately with 2:1 tiles', () => {
  for (const [gx, gy] of [
    [0, 0],
    [3, -2],
    [-4, 5],
    [7.5, 2.25],
  ]) {
    const s = worldToIsoScreen(gx, gy, 64, 32);
    const inv = isoScreenToWorld(s.screenX, s.screenY, 64, 32);
    assert.ok(Math.abs(inv.gx - gx) < 1e-6);
    assert.ok(Math.abs(inv.gy - gy) < 1e-6);
  }
});

test('snapToGrid rounds world positions to nearest integer cell', () => {
  assert.deepEqual(snapToGrid(1.4, -2.6, 1), { x: 1, z: -3 });
  assert.deepEqual(snapToGrid(1.5, 0.49, 1), { x: 2, z: 0 });
  assert.deepEqual(snapToGrid(2.3, 4.8, 2), { x: 2, z: 4 });
});

test('computeZoomToCursorDelta and clamps keep zoom/pan within safe factory limits', () => {
  assert.deepEqual(computeZoomToCursorDelta(5.2, -3.1, 4.0, -2.1), {
    dx: 1.2000000000000002,
    dz: -1.0,
  });
  assert.equal(clampOrthoSize(1), 4);
  assert.equal(clampOrthoSize(99), 25);
  assert.equal(clampOrthoSize(12), 12);
  assert.deepEqual(clampPanOffset(30, -40, 12), { x: 12, z: -12 });
});

test('computeManhattanBeltPath creates L-shaped connected conveyor routes', () => {
  const path = computeManhattanBeltPath({ x: 0, z: 0 }, { x: 3, z: 2 });
  assert.equal(path.length, 6);
  assert.deepEqual(
    { x: path[0].x, z: path[0].z, dir: path[0].rotationIndex },
    { x: 0, z: 0, dir: 1 } // +X East
  );
  assert.deepEqual(
    { x: path[path.length - 1].x, z: path[path.length - 1].z, dir: path[path.length - 1].rotationIndex },
    { x: 3, z: 2, dir: 2 } // +Z South
  );

  // Adjacent cells must always be Manhattan distance 1
  for (let i = 1; i < path.length; i++) {
    const dist = Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].z - path[i - 1].z);
    assert.equal(dist, 1);
  }
});

test('isCellOccupied detects bounds, static course obstacles, and placed buildings', () => {
  const obstacles = [{ xMin: -5.2, xMax: 5.2, zMin: -9.0, zMax: -6.0 }];
  const placed = [{ id: 'b1', kind: 'assembler' as const, x: 2, z: 4, rotationIndex: 0 as const }];

  assert.equal(isCellOccupied(0, 4, placed, obstacles), false);
  assert.equal(isCellOccupied(0, -7, placed, obstacles), true); // inside platform
  assert.equal(isCellOccupied(2, 4, placed, obstacles), true); // occupied by building
  assert.equal(isCellOccupied(15, 0, placed, obstacles), true); // out of bounds
});

test('isOccluderBlockingHero triggers only when obstacle sits between camera and hero', () => {
  // Camera at (10, 10, 10), hero at (0, 1, 0), occluder at (5, 5, 5)
  assert.equal(isOccluderBlockingHero(10, 10, 10, 0, 1, 0, 5, 5, 5, 2.0), true);
  // Occluder behind the hero relative to camera
  assert.equal(isOccluderBlockingHero(10, 10, 10, 0, 1, 0, -5, 1, -5, 2.0), false);
  // Occluder far off to the side
  assert.equal(isOccluderBlockingHero(10, 10, 10, 0, 1, 0, 5, 5, -5, 1.5), false);
});
