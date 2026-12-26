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

  // Shared geometries
  const assemblerBoxGeo = trackGeo(new THREE.BoxGeometry(0.86, 0.82, 0.86));
  const assemblerTopGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.12, 0.56));
  const beltBaseGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.14, 0.92));
  const arrowGeo = trackGeo(createArrowGeometry());
  const pylonBaseGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.18, 12));
  const pylonMastGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 1.85, 10));
  const pylonOrbGeo = trackGeo(new THREE.SphereGeometry(0.14, 12, 10));
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(0.98, 0.98));
  shadowGeo.rotateX(-Math.PI / 2);

  const pylonRangeRadius = BUILD_ITEMS.find((b) => b.id === 'pylon')?.rangeRadius ?? 4.5;
  const rangeRingGeo = trackGeo(new THREE.RingGeometry(pylonRangeRadius - 0.06, pylonRangeRadius, 48));
  rangeRingGeo.rotateX(-Math.PI / 2);

  // Shared materials for placed buildings
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 }));
  const blueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.3 }));
  const beltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.18 }));
  const amberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.2,
    })
  );
  const greenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.5,
      roughness: 0.3,
      metalness: 0.2,
    })
  );
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const rangeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Ghost materials (green = valid, red = blocked)
  const ghostValidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  const ghostInvalidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  const ghostRangeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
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
      opacity: 0.55,
      depthWrite: false,
    })
  );
  const localGrid = new THREE.LineSegments(gridGeo, gridMat);
  localGrid.position.y = 0.025;
  overlayGroup.add(localGrid);

  const snapDotGeo = trackGeo(new THREE.CircleGeometry(0.11, 16));
  snapDotGeo.rotateX(-Math.PI / 2);
  const snapDotMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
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
  gaBody.position.y = 0.41;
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
  gpBase.position.y = 0.09;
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

  function createBuildingMesh(b: PlacedBuilding): THREE.Group {
    const g = new THREE.Group();
    g.position.set(b.x, 0, b.z);
    g.rotation.y = rotationIndexToYawRad(b.rotationIndex);

    const dropShadow = new THREE.Mesh(shadowGeo, shadowMat);
    dropShadow.position.y = 0.015;
    g.add(dropShadow);

    if (b.kind === 'assembler') {
      const body = new THREE.Mesh(assemblerBoxGeo, blueMat);
      body.position.y = 0.41;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const cap = new THREE.Mesh(assemblerTopGeo, steelMat);
      cap.position.y = 0.88;
      cap.castShadow = true;
      g.add(cap);

      const arrow = new THREE.Mesh(arrowGeo, amberMat);
      arrow.position.y = 0.945;
      arrow.scale.set(0.68, 1, 0.68);
      g.add(arrow);
    } else if (b.kind === 'belt') {
      const base = new THREE.Mesh(beltBaseGeo, beltMat);
      base.position.y = 0.07;
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);

      const arrow = new THREE.Mesh(arrowGeo, amberMat);
      arrow.position.y = 0.145;
      arrow.userData.isBeltArrow = true;
      g.add(arrow);
      animatedArrows.push(arrow);
    } else {
      const base = new THREE.Mesh(pylonBaseGeo, steelMat);
      base.position.y = 0.09;
      base.castShadow = true;
      g.add(base);

      const mast = new THREE.Mesh(pylonMastGeo, steelMat);
      mast.position.y = 1.02;
      mast.castShadow = true;
      g.add(mast);

      const orb = new THREE.Mesh(pylonOrbGeo, greenMat);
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

      const mat = valid ? ghostValidMat : ghostInvalidMat;
      snapDotMat.color.setHex(valid ? 0x10b981 : 0xef4444);
      ghostRangeMat.color.setHex(valid ? 0x10b981 : 0xef4444);

      ghostAssembler.visible = kind === 'assembler';
      ghostBelt.visible = kind === 'belt';
      ghostPylon.visible = kind === 'pylon';

      for (const m of [gaBody, gaArrow, gbBase, gbArrow, gpBase, gpMast, gpOrb]) {
        m.material = mat;
      }
    },
    syncBeltPreview(cells, validFlags, visible) {
      beltPreviewGroup.visible = visible;
      if (!visible) {
        for (const t of beltPreviewPool) t.visible = false;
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
      const aliveIds = new Set(buildings.map((b) => b.id));
      for (const [id, mesh] of placedMap.entries()) {
        if (!aliveIds.has(id)) {
          placedGroup.remove(mesh);
          placedMap.delete(id);
          // Clean removed belt arrows from animation list
          mesh.traverse((child) => {
            if (child instanceof THREE.Mesh && child.userData.isBeltArrow) {
              const idx = animatedArrows.indexOf(child);
              if (idx >= 0) animatedArrows.splice(idx, 1);
            }
          });
        }
      }
      for (const b of buildings) {
        if (!placedMap.has(b.id)) {
          const mesh = createBuildingMesh(b);
          placedGroup.add(mesh);
          placedMap.set(b.id, mesh);
        }
      }
    },
    animate(elapsed) {
      const pulse = ((elapsed * 1.4) % 1) * 0.16 - 0.08;
      for (const arrow of animatedArrows) {
        arrow.position.z = -pulse;
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
