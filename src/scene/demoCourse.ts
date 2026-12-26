import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COURSE } from '../core/locomotion';
import {
  createAirlockDoorPanel,
  createCalibrationPod,
  createCargoCrate,
  createCombatDummy,
  createConsoleKiosk,
  createHvacUnit,
  createLeverStation,
  createPropPalette,
  createStorageTank,
  createStreetLamp,
  type PropResources,
} from './proceduralProps';
import { createRampStripeTexture, createStudioFloorTexture } from './textures';

export interface OccluderHandle {
  center: THREE.Vector3;
  radius: number;
  materials: THREE.MeshStandardMaterial[];
  opacity: number;
}

export interface DemoCourseHandles {
  group: THREE.Group;
  doorPivot: THREE.Group;
  leverPivot: THREE.Group;
  dummyPivot: THREE.Group;
  buttonCap: THREE.Mesh;
  buttonMat: THREE.MeshStandardMaterial;
  leverTipMat: THREE.MeshStandardMaterial;
  pickupCrate: THREE.Group;
  pickupHomePos: THREE.Vector3;
  occluders: OccluderHandle[];
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[]; textures: THREE.Texture[] };
}

function addToBucket(
  bucket: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): void {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  if (x !== 0 || y !== 0 || z !== 0) g.translate(x, y, z);
  if (g.hasAttribute('uv')) g.deleteAttribute('uv');
  if (!g.hasAttribute('normal')) g.computeVertexNormals();
  bucket.push(g);
}

function flushBucket(
  bucket: THREE.BufferGeometry[],
  material: THREE.Material,
  group: THREE.Group,
  geometries: THREE.BufferGeometry[],
  castShadow: boolean,
  receiveShadow: boolean
): void {
  if (bucket.length === 0) return;
  const merged = mergeGeometries(bucket, false);
  for (let i = 0; i < bucket.length; i++) bucket[i].dispose();
  if (!merged) return;
  geometries.push(merged);
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  group.add(mesh);
}

/**
 * Twilight Industrial Motion-Capture Proving Ground with 100% original
 * procedurally generated multi-part 3D props fitted synchronously to exact
 * COURSE collision coordinates. Zero external GLBs, zero network requests.
 */
export function buildDemoCourse(maxAnisotropy: number): DemoCourseHandles {
  const group = new THREE.Group();
  group.name = 'DemoCourse';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const propRes: PropResources = { geometries, materials };
  const pal = createPropPalette(propRes);

  // Floor (extended beyond play zone for seamless horizon blend into #141b24 fog)
  const { map: floorMap, roughnessMap: floorRough } = createStudioFloorTexture(maxAnisotropy);
  trackTex(floorMap);
  trackTex(floorRough);

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorMap,
      roughnessMap: floorRough,
      roughness: 0.84,
      metalness: 0.14,
    })
  );
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(96, 96)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Structural materials (single MeshStandardMaterial family)
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x394556, roughness: 0.82, metalness: 0.12 })
  );
  const concreteLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x526278, roughness: 0.68, metalness: 0.22 })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1f2a38, roughness: 0.34, metalness: 0.82 })
  );
  const amberTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.34,
      metalness: 0.26,
      emissive: 0x92400e,
      emissiveIntensity: 0.4,
    })
  );
  const cyanGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.25,
      metalness: 0.1,
      emissive: 0x0284c7,
      emissiveIntensity: 1.25,
    })
  );
  const rampTex = trackTex(createRampStripeTexture(maxAnisotropy));
  const rampMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: rampTex, roughness: 0.72, metalness: 0.18 })
  );
  const padMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.88, metalness: 0.08 })
  );

  // Merge buckets for static architectural geometry
  const concreteBucket: THREE.BufferGeometry[] = [];
  const concreteLightBucket: THREE.BufferGeometry[] = [];
  const steelBucket: THREE.BufferGeometry[] = [];
  const amberBucket: THREE.BufferGeometry[] = [];
  const cyanBucket: THREE.BufferGeometry[] = [];
  const promptRingBucket: THREE.BufferGeometry[] = [];

  // 0. Perimeter deck curb framing playable arena (±12.15m)
  const bound = 12.15;
  const curbLen = bound * 2 + 0.5;
  const curbH = 0.2;
  const curbW = 0.38;
  addToBucket(concreteBucket, new THREE.BoxGeometry(curbLen, curbH, curbW), 0, curbH / 2, -bound);
  addToBucket(concreteBucket, new THREE.BoxGeometry(curbLen, curbH, curbW), 0, curbH / 2, bound);
  addToBucket(concreteBucket, new THREE.BoxGeometry(curbW, curbH, curbLen), -bound, curbH / 2, 0);
  addToBucket(concreteBucket, new THREE.BoxGeometry(curbW, curbH, curbLen), bound, curbH / 2, 0);

  // Steel inner lip along perimeter curb
  addToBucket(steelBucket, new THREE.BoxGeometry(bound * 2, 0.04, 0.07), 0, curbH + 0.01, -bound + 0.15);
  addToBucket(steelBucket, new THREE.BoxGeometry(bound * 2, 0.04, 0.07), 0, curbH + 0.01, bound - 0.15);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.07, 0.04, bound * 2), -bound + 0.15, curbH + 0.01, 0);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.07, 0.04, bound * 2), bound - 0.15, curbH + 0.01, 0);

  for (let d = -8; d <= 8; d += 4) {
    addToBucket(amberBucket, new THREE.BoxGeometry(1.1, 0.03, 0.08), d, curbH + 0.015, -bound);
    addToBucket(amberBucket, new THREE.BoxGeometry(1.1, 0.03, 0.08), d, curbH + 0.015, bound);
    addToBucket(amberBucket, new THREE.BoxGeometry(0.08, 0.03, 1.1), -bound, curbH + 0.015, d);
    addToBucket(amberBucket, new THREE.BoxGeometry(0.08, 0.03, 1.1), bound, curbH + 0.015, d);
  }

  // Central flat octagonal mocap compass pad at spawn (0, 0, 3.2)
  addToBucket(steelBucket, new THREE.RingGeometry(1.06, 1.24, 8), 0, 0.012, 3.2, -Math.PI / 2, Math.PI / 8, 0);
  addToBucket(cyanBucket, new THREE.RingGeometry(1.26, 1.32, 32), 0, 0.014, 3.2, -Math.PI / 2, 0, 0);
  addToBucket(amberBucket, new THREE.BoxGeometry(0.06, 0.016, 0.28), 0, 0.013, 3.2 - 1.48);
  addToBucket(amberBucket, new THREE.BoxGeometry(0.06, 0.016, 0.28), 0, 0.013, 3.2 + 1.48);
  addToBucket(amberBucket, new THREE.BoxGeometry(0.28, 0.016, 0.06), -1.48, 0.013, 3.2);
  addToBucket(amberBucket, new THREE.BoxGeometry(0.28, 0.016, 0.06), 1.48, 0.013, 3.2);

  // 1. Zvednutá plošina (Raised platform — EXACT flush bounds matching COURSE.platform)
  const p = COURSE.platform;
  const platW = p.xMax - p.xMin;
  const platD = p.zMax - p.zMin;
  const platCX = (p.xMin + p.xMax) / 2;
  const platCZ = (p.zMin + p.zMax) / 2;

  addToBucket(concreteBucket, new THREE.BoxGeometry(platW, p.topY - 0.08, platD), platCX, (p.topY - 0.08) / 2, platCZ);
  addToBucket(concreteLightBucket, new THREE.BoxGeometry(platW, 0.08, platD), platCX, p.topY - 0.04, platCZ);

  for (const px of [-2.4, 0, 2.4]) {
    addToBucket(steelBucket, new THREE.BoxGeometry(0.18, p.topY - 0.08, 0.1), px, (p.topY - 0.08) / 2, p.zMax + 0.02);
  }
  addToBucket(amberBucket, new THREE.BoxGeometry(5.5, 0.04, 0.06), 0, p.topY + 0.005, p.zMax + 0.02);
  addToBucket(cyanBucket, new THREE.BoxGeometry(5.5, 0.04, 0.04), 0, p.topY - 0.1, p.zMax + 0.03);

  // Industrial double-bar back safety railing strictly INSIDE gantry columns
  const railZ = p.zMin + 0.25;
  addToBucket(steelBucket, new THREE.BoxGeometry(8.9, 0.06, 0.06), 0, p.topY + 0.94, railZ);
  addToBucket(steelBucket, new THREE.BoxGeometry(8.9, 0.04, 0.04), 0, p.topY + 0.48, railZ);
  for (let rx = -4.4; rx <= 4.4; rx += 2.2) {
    addToBucket(steelBucket, new THREE.BoxGeometry(0.075, 0.94, 0.075), rx, p.topY + 0.47, railZ);
    addToBucket(amberBucket, new THREE.BoxGeometry(0.11, 0.035, 0.11), rx, p.topY + 0.02, railZ);
  }

  // 2. Rampa (Ramp wedge on west side)
  const r = COURSE.ramp;
  const rW = r.xMax - r.xMin;
  const rLen = r.zMax - r.zMin;
  const rampShape = new THREE.Shape();
  rampShape.moveTo(0, 0);
  rampShape.lineTo(rLen, 0);
  rampShape.lineTo(rLen, r.topY);
  rampShape.closePath();
  const rampGeo = new THREE.ExtrudeGeometry(rampShape, { depth: rW, bevelEnabled: false });
  addToBucket(concreteBucket, rampGeo, r.xMin, 0, r.zMax, 0, Math.PI / 2, 0);

  const slopeLen = Math.hypot(rLen, r.topY);
  const slopeAngle = Math.atan2(r.topY, rLen);
  const curbMidY = r.topY / 2 + 0.04;
  const curbMidZ = (r.zMin + r.zMax) / 2;
  addToBucket(steelBucket, new THREE.BoxGeometry(0.08, 0.1, slopeLen), r.xMin + 0.04, curbMidY, curbMidZ, slopeAngle, 0, 0);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.08, 0.1, slopeLen), r.xMax - 0.04, curbMidY, curbMidZ, slopeAngle, 0, 0);

  const rampTop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(rW - 0.16, slopeLen)), rampMat);
  rampTop.rotation.x = -Math.PI / 2 + slopeAngle;
  rampTop.position.set((r.xMin + r.xMax) / 2, r.topY / 2 + 0.012, (r.zMin + r.zMax) / 2);
  rampTop.receiveShadow = true;
  group.add(rampTop);

  // 3. Schody (7 discrete steps strictly matching sampleGround() heights & bounds)
  const s = COURSE.stairs;
  const sW = s.xMax - s.xMin;
  const sLen = s.zMax - s.zMin;
  const stepDepth = sLen / s.steps;
  const stepHeight = s.topY / s.steps;
  const sCX = (s.xMin + s.xMax) / 2;

  for (let i = 0; i < s.steps; i++) {
    const h = (i + 1) * stepHeight;
    const zCenter = s.zMax - (i + 0.5) * stepDepth;
    addToBucket(
      i % 2 === 0 ? concreteLightBucket : concreteBucket,
      new THREE.BoxGeometry(sW - 0.08, h, stepDepth),
      sCX,
      h / 2,
      zCenter
    );
    addToBucket(
      amberBucket,
      new THREE.BoxGeometry(sW - 0.12, 0.025, 0.045),
      sCX,
      h - 0.008,
      zCenter + stepDepth / 2 - 0.022
    );
  }
  addToBucket(steelBucket, new THREE.BoxGeometry(0.08, 0.12, slopeLen), s.xMin + 0.04, s.topY / 2 + 0.04, curbMidZ, slopeAngle, 0, 0);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.08, 0.12, slopeLen), s.xMax - 0.04, s.topY / 2 + 0.04, curbMidZ, slopeAngle, 0, 0);

  // 4. Ovládací tlačítko (-2.8, 0, 2.0) — Original Console Kiosk + pressable buttonCap
  const kiosk = createConsoleKiosk(propRes, pal);
  kiosk.position.set(-2.8, 0, 2.0);
  group.add(kiosk);

  const buttonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.26,
      metalness: 0.22,
      emissive: 0xb45309,
      emissiveIntensity: 0.8,
    })
  );
  const buttonCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.072, 0.082, 0.055, 14)), buttonMat);
  buttonCap.position.set(-2.65, 0.96, 2.13);
  buttonCap.rotation.x = 0.24;
  group.add(buttonCap);

  // 5. Páka rampy (2.8, 0, 2.0) — Original Industrial Lever Station + articulated leverPivot
  const leverStation = createLeverStation(propRes, pal);
  leverStation.position.set(2.8, 0, 2.0);
  group.add(leverStation);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(2.8, 0.72, 2.0);
  const leverShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.36, 10)), pal.steelMid);
  leverShaft.position.y = 0.18;
  leverShaft.castShadow = true;
  leverPivot.add(leverShaft);
  const leverTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.26,
      metalness: 0.22,
      emissive: 0xb45309,
      emissiveIntensity: 0.75,
    })
  );
  const leverHandle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.064, 12, 10)), leverTipMat);
  leverHandle.position.y = 0.38;
  leverHandle.castShadow = true;
  leverPivot.add(leverHandle);
  group.add(leverPivot);

  // 6. Testovací bedna (0, 0, -3.2) — Original Tactical Cargo Crate
  const pickupCrate = new THREE.Group();
  pickupCrate.name = 'PickupCrate';
  const pickupHomePos = new THREE.Vector3(0, 0.26, -3.2);
  pickupCrate.position.copy(pickupHomePos);
  pickupCrate.add(createCargoCrate(propRes, pal));
  group.add(pickupCrate);

  // 7. Římsa plošiny (Grab bar brackets & amber bar centered on zMax=-6.0)
  addToBucket(steelBucket, new THREE.BoxGeometry(0.09, 0.14, 0.18), -0.74, p.topY - 0.18, p.zMax + 0.07);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.09, 0.14, 0.18), 0.74, p.topY - 0.18, p.zMax + 0.07);
  addToBucket(amberBucket, new THREE.CylinderGeometry(0.034, 0.034, 1.62, 10), 0, p.topY - 0.18, p.zMax + 0.15, 0, 0, Math.PI / 2);

  // 8. Brána skluzu (-5.8, 0, -0.7)
  addToBucket(steelBucket, new THREE.CylinderGeometry(0.14, 0.2, 0.1, 8), -5.8 - 0.88, 0.05, -0.7);
  addToBucket(steelBucket, new THREE.CylinderGeometry(0.14, 0.2, 0.1, 8), -5.8 + 0.88, 0.05, -0.7);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.13, 1.24, 0.13), -5.8 - 0.88, 0.62, -0.7);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.13, 1.24, 0.13), -5.8 + 0.88, 0.62, -0.7);
  addToBucket(amberBucket, new THREE.BoxGeometry(1.94, 0.18, 0.22), -5.8, 1.12, -0.7);
  addToBucket(steelBucket, new THREE.BoxGeometry(1.98, 0.05, 0.24), -5.8, 1.22, -0.7);
  addToBucket(cyanBucket, new THREE.BoxGeometry(1.62, 0.03, 0.04), -5.8, 1.02, -0.58);

  // 9. Boxovací trenažér (4.9, 0, 0.65) — Original weighted cast-iron ring base + spring-mounted dummy
  addToBucket(steelBucket, new THREE.CylinderGeometry(0.42, 0.48, 0.12, 16), 4.9, 0.06, 0.65);

  const dummyPivot = new THREE.Group();
  dummyPivot.position.set(4.9, 0.12, 0.65);
  dummyPivot.add(createCombatDummy(propRes, pal));
  group.add(dummyPivot);

  // 10. Podložka pádu / vstávání (-2.2, 0, 4.5)
  const padBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.06, 1.5)), padMat);
  padBody.position.set(-2.2, 0.03, 4.5);
  padBody.receiveShadow = true;
  group.add(padBody);
  addToBucket(amberBucket, new THREE.BoxGeometry(1.66, 0.032, 1.66), -2.2, 0.016, 4.5);
  addToBucket(cyanBucket, new THREE.BoxGeometry(1.12, 0.012, 0.03), -2.2, 0.062, 4.5 - 0.52);
  addToBucket(cyanBucket, new THREE.BoxGeometry(1.12, 0.012, 0.03), -2.2, 0.062, 4.5 + 0.52);

  // 11. All 8 floor proximity rings merged into ONE draw call
  const interactCoords: Array<[number, number]> = [
    [-2.8, 2.0],
    [0.0, -3.2],
    [2.8, 2.0],
    [6.5, -1.35],
    [0.0, -5.65],
    [-5.8, -0.7],
    [4.9, 0.65],
    [-2.2, 4.5],
  ];
  for (let i = 0; i < interactCoords.length; i++) {
    const [ix, iz] = interactCoords[i];
    addToBucket(promptRingBucket, new THREE.RingGeometry(0.76, 0.82, 24), ix, 0.016, iz, -Math.PI / 2, 0, 0);
  }
  const promptRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Flush static architectural buckets (6 draw calls total)
  flushBucket(concreteBucket, concreteMat, group, geometries, true, true);
  flushBucket(concreteLightBucket, concreteLightMat, group, geometries, true, true);
  flushBucket(steelBucket, steelMat, group, geometries, true, true);
  flushBucket(amberBucket, amberTrimMat, group, geometries, false, false);
  flushBucket(cyanBucket, cyanGlowMat, group, geometries, false, false);
  flushBucket(promptRingBucket, promptRingMat, group, geometries, false, false);

  // Overhead mocap sensor gantry arch — flush at back corners (±4.85, z=-8.75), height 3.55m
  const gantrySteelMat = trackMat(steelMat.clone());
  const gantryLightMat = trackMat(concreteLightMat.clone());
  const gantryAmberMat = trackMat(amberTrimMat.clone());
  const gantryCyanMat = trackMat(cyanGlowMat.clone());

  const gH = 3.55;
  const gX = 4.85;
  const gZ = p.zMin + 0.25;
  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.42, gH, 0.42));
  const pillarBaseGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.2, 0.62));

  const pillarL = new THREE.Mesh(pillarGeo, gantrySteelMat);
  pillarL.position.set(-gX, p.topY + gH / 2, gZ);
  pillarL.castShadow = true;
  group.add(pillarL);

  const pillarBaseL = new THREE.Mesh(pillarBaseGeo, gantryLightMat);
  pillarBaseL.position.set(-gX, p.topY + 0.1, gZ);
  group.add(pillarBaseL);

  const pillarR = new THREE.Mesh(pillarGeo, gantrySteelMat);
  pillarR.position.set(gX, p.topY + gH / 2, gZ);
  pillarR.castShadow = true;
  group.add(pillarR);

  const pillarBaseR = new THREE.Mesh(pillarBaseGeo, gantryLightMat);
  pillarBaseR.position.set(gX, p.topY + 0.1, gZ);
  group.add(pillarBaseR);

  const crossBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(gX * 2 + 0.6, 0.46, 0.56)), gantryLightMat);
  crossBeam.position.set(0, p.topY + gH + 0.2, gZ);
  crossBeam.castShadow = true;
  group.add(crossBeam);

  const beamCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(gX * 2 + 0.8, 0.12, 0.66)), gantrySteelMat);
  beamCap.position.set(0, p.topY + gH + 0.48, gZ);
  group.add(beamCap);

  const beamAccent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 0.08, 0.6)), gantryAmberMat);
  beamAccent.position.set(0, p.topY + gH - 0.02, gZ);
  group.add(beamAccent);

  const podGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.2, 0.3));
  const lensGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 10));
  lensGeo.rotateX(Math.PI / 2);
  for (const px of [-2.8, 0, 2.8]) {
    const pod = new THREE.Mesh(podGeo, gantrySteelMat);
    pod.position.set(px, p.topY + gH - 0.16, gZ + 0.16);
    group.add(pod);
    const lens = new THREE.Mesh(lensGeo, gantryCyanMat);
    lens.position.set(px, p.topY + gH - 0.16, gZ + 0.32);
    group.add(lens);
  }

  // Framed steel airlock doorway (COURSE.doorWall.width=2.4 => x=5.3..7.7, cleanly clears stairs xMax=5.2)
  const dw = COURSE.doorWall;
  const wallGroup = new THREE.Group();
  wallGroup.position.set(dw.x, 0, dw.z);

  const jambW = (dw.width - dw.openingHalfWidth * 2) / 2;
  const wallH = 2.6;
  const wallD = 0.32;
  const doorH = 2.15;

  const doorConcreteMat = trackMat(concreteMat.clone());
  const doorSteelMat = trackMat(steelMat.clone());
  const doorLightMat = trackMat(concreteLightMat.clone());
  const doorAmberMat = trackMat(amberTrimMat.clone());
  const doorCyanMat = trackMat(cyanGlowMat.clone());

  const jambGeo = trackGeo(new THREE.BoxGeometry(jambW, wallH, wallD));
  const jambL = new THREE.Mesh(jambGeo, doorConcreteMat);
  jambL.position.set(-(dw.openingHalfWidth + jambW / 2), wallH / 2, 0);
  jambL.castShadow = true;
  jambL.receiveShadow = true;
  wallGroup.add(jambL);

  const jambR = new THREE.Mesh(jambGeo, doorConcreteMat);
  jambR.position.set(dw.openingHalfWidth + jambW / 2, wallH / 2, 0);
  jambR.castShadow = true;
  jambR.receiveShadow = true;
  wallGroup.add(jambR);

  const headerH = wallH - doorH;
  const header = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dw.openingHalfWidth * 2 + 0.02, headerH, wallD)),
    doorConcreteMat
  );
  header.position.set(0, doorH + headerH / 2, 0);
  header.castShadow = true;
  wallGroup.add(header);

  const frameTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dw.openingHalfWidth * 2 + 0.16, 0.09, wallD + 0.06)),
    doorSteelMat
  );
  frameTop.position.set(0, doorH + 0.02, 0);
  wallGroup.add(frameTop);

  const statusBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.9, 0.055, wallD + 0.08)),
    doorCyanMat
  );
  statusBar.position.set(0, wallH - 0.16, 0);
  wallGroup.add(statusBar);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(-dw.openingHalfWidth + 0.02, 0, 0);
  const doorW = dw.openingHalfWidth * 2 - 0.04;
  const doorLeaf = createAirlockDoorPanel(propRes, doorW, doorH);
  doorPivot.add(doorLeaf.group);
  wallGroup.add(doorPivot);
  group.add(wallGroup);

  const occluders: OccluderHandle[] = [
    {
      center: new THREE.Vector3(-gX, p.topY + gH * 0.5, gZ),
      radius: 1.65,
      materials: [gantrySteelMat, gantryLightMat, gantryAmberMat, gantryCyanMat],
      opacity: 1,
    },
    {
      center: new THREE.Vector3(gX, p.topY + gH * 0.5, gZ),
      radius: 1.65,
      materials: [gantrySteelMat, gantryLightMat, gantryAmberMat, gantryCyanMat],
      opacity: 1,
    },
    {
      center: new THREE.Vector3(dw.x, 1.35, dw.z),
      radius: 1.55,
      materials: [doorConcreteMat, doorSteelMat, doorLightMat, doorAmberMat, doorCyanMat, ...doorLeaf.materials],
      opacity: 1,
    },
  ];

  // --- SYNCHRONOUS ORIGINAL PROCEDURAL EXTERIOR PROPS (framing perimeter, zero overlap) ---
  const propsGroup = new THREE.Group();
  propsGroup.name = 'ProceduralExteriorProps';
  group.add(propsGroup);

  // 4 Corner Proving-Ground Light Towers (aimed inward toward arena center)
  const lampPlacements: Array<[number, number, number]> = [
    [-11.8, -11.8, Math.PI * 0.25],
    [11.8, -11.8, -Math.PI * 0.25],
    [-11.8, 11.8, Math.PI * 0.75],
    [11.8, 11.8, -Math.PI * 0.75],
  ];
  for (const [lx, lz, yaw] of lampPlacements) {
    const lamp = createStreetLamp(propRes, pal);
    lamp.position.set(lx, 0, lz);
    lamp.rotation.y = yaw;
    propsGroup.add(lamp);
  }

  // Industrial Pressurized Storage Tanks outside west & north perimeter
  const tankSpots: Array<[number, number, number, number]> = [
    [-14.2, -5.5, 2.25, 0.4],
    [-14.2, -2.5, 1.9, 1.2],
    [8.5, -14.0, 2.45, 0],
  ];
  for (const [tx, tz, h, yaw] of tankSpots) {
    const tank = createStorageTank(propRes, pal, h);
    tank.position.set(tx, 0, tz);
    tank.rotation.y = yaw;
    propsGroup.add(tank);
  }

  // HVAC Dual-Fan Condenser Units outside east & north perimeter
  const hvacSpots: Array<[number, number, number]> = [
    [13.8, -4.5, -Math.PI / 2],
    [13.8, -1.8, -Math.PI / 2],
    [-9.2, -13.6, 0],
  ];
  for (const [ax, az, yaw] of hvacSpots) {
    const hvac = createHvacUnit(propRes, pal);
    hvac.position.set(ax, 0, az);
    hvac.rotation.y = yaw;
    propsGroup.add(hvac);
  }

  // Calibration Chamber Pod landmark beside north platform
  const pod = createCalibrationPod(propRes, pal);
  pod.position.set(-8.6, 0, -10.0);
  pod.rotation.y = 0.25;
  propsGroup.add(pod);

  return {
    group,
    doorPivot,
    leverPivot,
    dummyPivot,
    buttonCap,
    buttonMat,
    leverTipMat,
    pickupCrate,
    pickupHomePos,
    occluders,
    disposables: { geometries, materials, textures },
  };
}
