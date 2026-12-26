import * as THREE from 'three';
import {
  BUILD_ITEMS,
  rotationIndexToYawRad,
  type BeltPathCell,
  type BuildItemKind,
  type PlacedBuilding,
} from '../core/isometricGrid';

export interface FactoryBuilderVisuals {
  root: THREE.Group;
  overlayGroup: THREE.Group;
  localGrid: THREE.LineSegments;
  snapDot: THREE.Mesh;
  ghostGroup: THREE.Group;
  ghostValidMat: THREE.MeshStandardMaterial;
  ghostInvalidMat: THREE.MeshStandardMaterial;
  beltPreviewGroup: THREE.Group;
  placedGroup: THREE.Group;
  syncGhost: (kind: BuildItemKind, x: number, z: number, rotationIndex: 0 | 1 | 2 | 3, valid: boolean, visible: boolean) => void;
  syncBeltPreview: (cells: BeltPathCell[], validFlags: boolean[], visible: boolean) => void;
  syncPlaced: (buildings: ReadonlyArray<PlacedBuilding>) => void;
  animate: (elapsed: number) => void;
  dispose: () => void;
}

function createArrowGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.34);
  shape.lineTo(0.24, 0.02);
  shape.lineTo(0.09, 0.02);
  shape.lineTo(0.09, -0.32);
  shape.lineTo(-0.09, -0.32);
  shape.lineTo(-0.09, 0.02);
  shape.lineTo(-0.24, 0.02);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createLocalGridGeometry(radius = 3): THREE.BufferGeometry {
  const pts: number[] = [];
  for (let i = -radius; i <= radius + 1; i++) {
    const offset = i - 0.5;
    pts.push(-radius - 0.5, 0, offset, radius + 0.5, 0, offset);
    pts.push(offset, 0, -radius - 0.5, offset, 0, radius + 0.5);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

export function createFactoryBuilderVisuals(): FactoryBuilderVisuals {
  const root = new THREE.Group();
  root.name = 'FactoryBuilder';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared right-sized geometries
  const assemblerBoxGeo = trackGeo(new THREE.BoxGeometry(0.86, 0.8, 0.86));
  const assemblerVentGeo = trackGeo(new THREE.BoxGeometry(0.89, 0.08, 0.62));
  const assemblerTopGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.14, 0.62));
  const beltBaseGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.14, 0.92));
  const beltRailGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.2, 0.94));
  const arrowGeo = trackGeo(createArrowGeometry());
  const pylonBaseGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 0.2, 8));
  const pylonMastGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.085, 1.85, 8));
  const pylonCollarGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.07, 8));
  const pylonOrbGeo = trackGeo(new THREE.SphereGeometry(0.14, 10, 8));
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.02, 1.02));
  shadowGeo.rotateX(-Math.PI / 2);

  const pylonRangeRadius = BUILD_ITEMS.find((b) => b.id === 'pylon')?.rangeRadius ?? 4.5;
  const rangeRingGeo = trackGeo(new THREE.RingGeometry(pylonRangeRadius - 0.07, pylonRangeRadius, 32));
  rangeRingGeo.rotateX(-Math.PI / 2);

  // Industrial titanium / slate / cyan / amber palette matching the proving ground
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x243140, roughness: 0.36, metalness: 0.82 }));
  const titaniumMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.42, metalness: 0.38 }));
  const beltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.82, metalness: 0.18 }));
  const amberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.55,
      roughness: 0.32,
      metalness: 0.24,
    })
  );
  const cyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.05,
      roughness: 0.25,
      metalness: 0.15,
    })
  );
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const rangeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );

  // Ghost materials (cyan-emerald = valid, red = blocked)
  const ghostValidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    })
  );
  const ghostInvalidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  const ghostRangeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );

  // Localized grid overlay around cursor
  const overlayGroup = new THREE.Group();
  overlayGroup.visible = false;
  const gridGeo = trackGeo(createLocalGridGeometry(3));
  const gridMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  const localGrid = new THREE.LineSegments(gridGeo, gridMat);
  localGrid.position.y = 0.025;
  overlayGroup.add(localGrid);

  const snapDotGeo = trackGeo(new THREE.CircleGeometry(0.12, 12));
  snapDotGeo.rotateX(-Math.PI / 2);
  const snapDotMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  const snapDot = new THREE.Mesh(snapDotGeo, snapDotMat);
  snapDot.position.y = 0.032;
  overlayGroup.add(snapDot);
  root.add(overlayGroup);

  // Single-tile ghost preview
  const ghostGroup = new THREE.Group();
  ghostGroup.visible = false;

  const ghostAssembler = new THREE.Group();
  const gaBody = new THREE.Mesh(assemblerBoxGeo, ghostValidMat);
  gaBody.position.y = 0.4;
  ghostAssembler.add(gaBody);
  const gaArrow = new THREE.Mesh(arrowGeo, ghostValidMat);
  gaArrow.position.set(0, 0.85, 0);
  ghostAssembler.add(gaArrow);
  ghostGroup.add(ghostAssembler);

  const ghostBelt = new THREE.Group();
  const gbBase = new THREE.Mesh(beltBaseGeo, ghostValidMat);
  gbBase.position.y = 0.07;
  ghostBelt.add(gbBase);
  const gbArrow = new THREE.Mesh(arrowGeo, ghostValidMat);
  gbArrow.position.set(0, 0.145, 0);
  ghostBelt.add(gbArrow);
  ghostGroup.add(ghostBelt);

  const ghostPylon = new THREE.Group();
  const gpBase = new THREE.Mesh(pylonBaseGeo, ghostValidMat);
  gpBase.position.y = 0.1;
  ghostPylon.add(gpBase);
  const gpMast = new THREE.Mesh(pylonMastGeo, ghostValidMat);
  gpMast.position.y = 1.02;
  ghostPylon.add(gpMast);
  const gpOrb = new THREE.Mesh(pylonOrbGeo, ghostValidMat);
  gpOrb.position.y = 2.02;
  ghostPylon.add(gpOrb);
  const gpRange = new THREE.Mesh(rangeRingGeo, ghostRangeMat);
  gpRange.position.y = 0.03;
  ghostPylon.add(gpRange);
  ghostGroup.add(ghostPylon);

  const ghostMeshes: THREE.Mesh[] = [gaBody, gaArrow, gbBase, gbArrow, gpBase, gpMast, gpOrb];
  root.add(ghostGroup);

  // Pool of ghost conveyor belt tiles for Manhattan drag preview
  const beltPreviewGroup = new THREE.Group();
  beltPreviewGroup.visible = false;
  const MAX_BELT_PREVIEW = 32;
  const beltPreviewPool: THREE.Group[] = [];
  for (let i = 0; i < MAX_BELT_PREVIEW; i++) {
    const tile = new THREE.Group();
    const base = new THREE.Mesh(beltBaseGeo, ghostValidMat);
    base.position.y = 0.07;
    tile.add(base);
    const arrow = new THREE.Mesh(arrowGeo, ghostValidMat);
    arrow.position.y = 0.145;
    tile.add(arrow);
    tile.visible = false;
    beltPreviewGroup.add(tile);
    beltPreviewPool.push(tile);
  }
  root.add(beltPreviewGroup);

  // Container for placed factory buildings
  const placedGroup = new THREE.Group();
  placedGroup.name = 'PlacedBuildings';
  root.add(placedGroup);

  const placedMap = new Map<string, THREE.Group>();
  const animatedArrows: THREE.Mesh[] = [];
  let lastBuildingsRef: ReadonlyArray<PlacedBuilding> | null = null;
  let lastGhostValid: boolean | null = null;

  function createBuildingMesh(b: PlacedBuilding): THREE.Group {
    const g = new THREE.Group();
    g.position.set(b.x, 0, b.z);
    g.rotation.y = rotationIndexToYawRad(b.rotationIndex);

    const dropShadow = new THREE.Mesh(shadowGeo, shadowMat);
    dropShadow.position.y = 0.015;
    g.add(dropShadow);

    if (b.kind === 'assembler') {
      const body = new THREE.Mesh(assemblerBoxGeo, steelMat);
      body.position.y = 0.4;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const vent = new THREE.Mesh(assemblerVentGeo, cyanMat);
      vent.position.y = 0.42;
      g.add(vent);

      const cap = new THREE.Mesh(assemblerTopGeo, titaniumMat);
      cap.position.y = 0.87;
      cap.castShadow = true;
      g.add(cap);

      const arrow = new THREE.Mesh(arrowGeo, amberMat);
      arrow.position.y = 0.945;
      arrow.scale.set(0.68, 1, 0.68);
      g.add(arrow);
    } else if (b.kind === 'belt') {
      const base = new THREE.Mesh(beltBaseGeo, beltMat);
      base.position.y = 0.07;
      base.receiveShadow = true;
      g.add(base);

      const railL = new THREE.Mesh(beltRailGeo, steelMat);
      railL.position.set(-0.42, 0.1, 0);
      g.add(railL);
      const railR = new THREE.Mesh(beltRailGeo, steelMat);
      railR.position.set(0.42, 0.1, 0);
      g.add(railR);

      const arrow = new THREE.Mesh(arrowGeo, amberMat);
      arrow.position.y = 0.145;
      arrow.userData.isBeltArrow = true;
      g.add(arrow);
      animatedArrows.push(arrow);
    } else {
      const base = new THREE.Mesh(pylonBaseGeo, steelMat);
      base.position.y = 0.1;
      g.add(base);

      const mast = new THREE.Mesh(pylonMastGeo, titaniumMat);
      mast.position.y = 1.02;
      mast.castShadow = true;
      g.add(mast);

      const collar = new THREE.Mesh(pylonCollarGeo, amberMat);
      collar.position.y = 1.72;
      g.add(collar);

      const orb = new THREE.Mesh(pylonOrbGeo, cyanMat);
      orb.position.y = 2.02;
      g.add(orb);

      const rangeRing = new THREE.Mesh(rangeRingGeo, rangeMat);
      rangeRing.position.y = 0.025;
      g.add(rangeRing);
    }
    return g;
  }

  return {
    root,
    overlayGroup,
    localGrid,
    snapDot,
    ghostGroup,
    ghostValidMat,
    ghostInvalidMat,
    beltPreviewGroup,
    placedGroup,
    syncGhost(kind, x, z, rotationIndex, valid, visible) {
      overlayGroup.visible = visible;
      ghostGroup.visible = visible;
      if (!visible) return;

      overlayGroup.position.set(Math.round(x), 0, Math.round(z));
      ghostGroup.position.set(x, 0, z);
      ghostGroup.rotation.y = rotationIndexToYawRad(rotationIndex);

      ghostAssembler.visible = kind === 'assembler';
      ghostBelt.visible = kind === 'belt';
      ghostPylon.visible = kind === 'pylon';

      if (lastGhostValid !== valid) {
        lastGhostValid = valid;
        const mat = valid ? ghostValidMat : ghostInvalidMat;
        snapDotMat.color.setHex(valid ? 0x38bdf8 : 0xef4444);
        ghostRangeMat.color.setHex(valid ? 0x38bdf8 : 0xef4444);
        for (let i = 0; i < ghostMeshes.length; i++) {
          ghostMeshes[i].material = mat;
        }
      }
    },
    syncBeltPreview(cells, validFlags, visible) {
      beltPreviewGroup.visible = visible;
      if (!visible) {
        for (let i = 0; i < MAX_BELT_PREVIEW; i++) {
          if (!beltPreviewPool[i].visible) continue;
          beltPreviewPool[i].visible = false;
        }
        return;
      }
      for (let i = 0; i < MAX_BELT_PREVIEW; i++) {
        const tile = beltPreviewPool[i];
        if (i < cells.length) {
          const c = cells[i];
          const mat = validFlags[i] ? ghostValidMat : ghostInvalidMat;
          tile.visible = true;
          tile.position.set(c.x, 0, c.z);
          tile.rotation.y = rotationIndexToYawRad(c.rotationIndex);
          (tile.children[0] as THREE.Mesh).material = mat;
          (tile.children[1] as THREE.Mesh).material = mat;
        } else {
          tile.visible = false;
        }
      }
    },
    syncPlaced(buildings) {
      if (buildings === lastBuildingsRef) return;
      lastBuildingsRef = buildings;

      const aliveIds = new Set(buildings.map((b) => b.id));
      for (const [id, mesh] of placedMap.entries()) {
        if (!aliveIds.has(id)) {
          placedGroup.remove(mesh);
          placedMap.delete(id);
          mesh.traverse((child) => {
            if (child instanceof THREE.Mesh && child.userData.isBeltArrow) {
              const idx = animatedArrows.indexOf(child);
              if (idx >= 0) animatedArrows.splice(idx, 1);
            }
          });
        }
      }
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (!placedMap.has(b.id)) {
          const mesh = createBuildingMesh(b);
          placedGroup.add(mesh);
          placedMap.set(b.id, mesh);
        }
      }
    },
    animate(elapsed) {
      if (animatedArrows.length === 0) return;
      const pulse = -(((elapsed * 1.4) % 1) * 0.16 - 0.08);
      for (let i = 0; i < animatedArrows.length; i++) {
        animatedArrows[i].position.z = pulse;
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
