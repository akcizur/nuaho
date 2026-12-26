import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COURSE } from '../core/locomotion';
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

/**
 * Normalizes a geometry and pushes it into a static merge bucket so dozens of
 * separate static boxes/cylinders/rings collapse into 1 draw call per material.
 */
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
  // Keep only position + normal so Box/Cylinder/Extrude/Ring merge cleanly without UV mismatches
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
 * Twilight Industrial Motion-Capture Proving Ground.
 * Preserves exact COURSE collision geometry & all 8 interactCoords while adding
 * a perimeter curb + corner beacon bollards, octagonal compass spawn pad, ribbed
 * monolith platform, twin mocap sensor gantry arch, steel-stringer stairs, hazard
 * chevron ramp rails, airlock doorway, kevlar dummy, and emissive cyan/amber strips.
 * Static geometry is merged per material into minimal draw calls.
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

  // Structural materials (single MeshStandardMaterial family, high-contrast dark industrial palette)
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
      emissiveIntensity: 0.38,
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

  // Merge buckets for static geometry
  const concreteBucket: THREE.BufferGeometry[] = [];
  const concreteLightBucket: THREE.BufferGeometry[] = [];
  const steelBucket: THREE.BufferGeometry[] = [];
  const amberBucket: THREE.BufferGeometry[] = [];
  const cyanBucket: THREE.BufferGeometry[] = [];
  const promptRingBucket: THREE.BufferGeometry[] = [];

  // 0. Perimeter deck curb + 4 corner amber beacon bollards framing the playable arena
  const bound = 12.15;
  const curbLen = bound * 2 + 0.5;
  const curbH = 0.22;
  const curbW = 0.38;
  addToBucket(concreteBucket, new THREE.BoxGeometry(curbLen, curbH, curbW), 0, curbH / 2, -bound);
  addToBucket(concreteBucket, new THREE.BoxGeometry(curbLen, curbH, curbW), 0, curbH / 2, bound);
  addToBucket(concreteBucket, new THREE.BoxGeometry(curbW, curbH, curbLen), -bound, curbH / 2, 0);
  addToBucket(concreteBucket, new THREE.BoxGeometry(curbW, curbH, curbLen), bound, curbH / 2, 0);

  // Steel inner lip along perimeter curb
  addToBucket(steelBucket, new THREE.BoxGeometry(bound * 2, 0.05, 0.08), 0, curbH + 0.01, -bound + 0.15);
  addToBucket(steelBucket, new THREE.BoxGeometry(bound * 2, 0.05, 0.08), 0, curbH + 0.01, bound - 0.15);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.08, 0.05, bound * 2), -bound + 0.15, curbH + 0.01, 0);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.08, 0.05, bound * 2), bound - 0.15, curbH + 0.01, 0);

  // Subtle dashed amber edge markers along all 4 sides
  for (let d = -8; d <= 8; d += 4) {
    addToBucket(amberBucket, new THREE.BoxGeometry(1.1, 0.035, 0.09), d, curbH + 0.018, -bound);
    addToBucket(amberBucket, new THREE.BoxGeometry(1.1, 0.035, 0.09), d, curbH + 0.018, bound);
    addToBucket(amberBucket, new THREE.BoxGeometry(0.09, 0.035, 1.1), -bound, curbH + 0.018, d);
    addToBucket(amberBucket, new THREE.BoxGeometry(0.09, 0.035, 1.1), bound, curbH + 0.018, d);
  }

  // 4 corner security bollards with glowing amber caps
  const corners: Array<[number, number]> = [
    [-bound, -bound],
    [bound, -bound],
    [-bound, bound],
    [bound, bound],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cz] = corners[i];
    addToBucket(steelBucket, new THREE.CylinderGeometry(0.18, 0.24, 0.92, 8), cx, 0.46, cz);
    addToBucket(concreteLightBucket, new THREE.CylinderGeometry(0.22, 0.22, 0.08, 8), cx, 0.9, cz);
    addToBucket(amberBucket, new THREE.CylinderGeometry(0.14, 0.14, 0.14, 8), cx, 1.0, cz);
    addToBucket(steelBucket, new THREE.CylinderGeometry(0.18, 0.18, 0.06, 8), cx, 1.1, cz);
  }

  // Central octagonal mocap compass pad at spawn (0, 0, 3.2) — rotateY keeps ring flat on XZ plane
  addToBucket(steelBucket, new THREE.RingGeometry(1.06, 1.24, 8), 0, 0.013, 3.2, -Math.PI / 2, Math.PI / 8, 0);
  addToBucket(cyanBucket, new THREE.RingGeometry(1.26, 1.32, 32), 0, 0.015, 3.2, -Math.PI / 2, 0, 0);
  // Cardinal tick bars around spawn ring
  addToBucket(amberBucket, new THREE.BoxGeometry(0.06, 0.018, 0.28), 0, 0.014, 3.2 - 1.48);
  addToBucket(amberBucket, new THREE.BoxGeometry(0.06, 0.018, 0.28), 0, 0.014, 3.2 + 1.48);
  addToBucket(amberBucket, new THREE.BoxGeometry(0.28, 0.018, 0.06), -1.48, 0.014, 3.2);
  addToBucket(amberBucket, new THREE.BoxGeometry(0.28, 0.018, 0.06), 1.48, 0.014, 3.2);

  // 1. Zvednutá plošina (Raised platform monolith)
  const p = COURSE.platform;
  const platW = p.xMax - p.xMin;
  const platD = p.zMax - p.zMin;
  const platCX = (p.xMin + p.xMax) / 2;
  const platCZ = (p.zMin + p.zMax) / 2;

  addToBucket(concreteBucket, new THREE.BoxGeometry(platW, p.topY, platD), platCX, p.topY / 2, platCZ);
  // Brushed metallic upper deck slab with slight overhang
  addToBucket(
    concreteLightBucket,
    new THREE.BoxGeometry(platW + 0.18, 0.09, platD + 0.18),
    platCX,
    p.topY - 0.04,
    platCZ
  );
  // Structural pilasters along front wall
  for (let px = -4.6; px <= 4.6; px += 2.3) {
    addToBucket(steelBucket, new THREE.BoxGeometry(0.24, p.topY - 0.08, 0.14), px, (p.topY - 0.08) / 2, p.zMax + 0.03);
  }
  // High-vis amber ledge trim across center climb zone
  addToBucket(amberBucket, new THREE.BoxGeometry(5.6, 0.048, 0.09), 0, p.topY + 0.01, p.zMax + 0.05);
  // Glowing cyan under-ledge telemetry strip
  addToBucket(cyanBucket, new THREE.BoxGeometry(platW - 0.5, 0.045, 0.04), platCX, p.topY - 0.11, p.zMax + 0.04);

  // Industrial double-bar back safety railing
  addToBucket(steelBucket, new THREE.BoxGeometry(platW - 0.4, 0.065, 0.065), 0, p.topY + 0.96, p.zMin + 0.25);
  addToBucket(steelBucket, new THREE.BoxGeometry(platW - 0.4, 0.04, 0.04), 0, p.topY + 0.5, p.zMin + 0.25);
  for (let rx = -4.8; rx <= 4.8; rx += 2.4) {
    addToBucket(steelBucket, new THREE.BoxGeometry(0.08, 0.96, 0.08), rx, p.topY + 0.48, p.zMin + 0.25);
    addToBucket(amberBucket, new THREE.BoxGeometry(0.11, 0.04, 0.11), rx, p.topY + 0.03, p.zMin + 0.25);
  }

  // 2. Rampa (Ramp wedge on west side with side curbs)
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

  // Sleek steel curb rails flanking the sloped ramp edges
  const slopeLen = Math.hypot(rLen, r.topY);
  const slopeAngle = Math.atan2(r.topY, rLen);
  const curbMidY = r.topY / 2 + 0.06;
  const curbMidZ = (r.zMin + r.zMax) / 2;
  addToBucket(steelBucket, new THREE.BoxGeometry(0.09, 0.14, slopeLen), r.xMin + 0.03, curbMidY, curbMidZ, slopeAngle, 0, 0);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.09, 0.14, slopeLen), r.xMax - 0.03, curbMidY, curbMidZ, slopeAngle, 0, 0);

  // Top textured ramp tread plane (kept separate for UV-mapped diamond-plate hazard chevron texture)
  const rampTop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(rW - 0.12, slopeLen)), rampMat);
  rampTop.rotation.x = -Math.PI / 2 + slopeAngle;
  rampTop.position.set((r.xMin + r.xMax) / 2, r.topY / 2 + 0.015, (r.zMin + r.zMax) / 2);
  rampTop.receiveShadow = true;
  group.add(rampTop);

  // 3. Schody (Stairs on east side with dark steel stringers & high-vis amber nosing)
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
      new THREE.BoxGeometry(sW - 0.04, h, stepDepth + 0.01),
      sCX,
      h / 2,
      zCenter
    );
    addToBucket(
      amberBucket,
      new THREE.BoxGeometry(sW - 0.06, 0.028, 0.048),
      sCX,
      h - 0.006,
      zCenter + stepDepth / 2 - 0.02
    );
  }
  // Outer steel stringer curb rails (clean slope parallel to stairs, flush with ground)
  addToBucket(steelBucket, new THREE.BoxGeometry(0.09, 0.13, slopeLen), s.xMin + 0.03, s.topY / 2 + 0.055, curbMidZ, slopeAngle, 0, 0);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.09, 0.13, slopeLen), s.xMax - 0.03, s.topY / 2 + 0.055, curbMidZ, slopeAngle, 0, 0);

  // 4. Ovládací tlačítko (Console kiosk — static pedestal merged, button cap stays dynamic)
  addToBucket(steelBucket, new THREE.CylinderGeometry(0.34, 0.42, 0.14, 8), -2.8, 0.07, 2.0);
  addToBucket(concreteLightBucket, new THREE.BoxGeometry(0.22, 0.88, 0.2), -2.8, 0.54, 2.0);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.42, 0.12, 0.38), -2.8, 1.0, 2.0, 0.28, 0, 0);
  addToBucket(cyanBucket, new THREE.BoxGeometry(0.34, 0.022, 0.022), -2.8, 1.06, 1.85, 0.28, 0, 0);

  const buttonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.28,
      metalness: 0.22,
      emissive: 0xb45309,
      emissiveIntensity: 0.72,
    })
  );
  const buttonCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.11, 0.085, 14)), buttonMat);
  buttonCap.position.set(-2.8, 1.08, 2.02);
  buttonCap.rotation.x = 0.28;
  group.add(buttonCap);

  // 5. Páka rampy (Industrial switchbox — static pedestal merged, pivot stays dynamic)
  addToBucket(steelBucket, new THREE.BoxGeometry(0.5, 0.86, 0.4), 2.8, 0.43, 2.0);
  addToBucket(concreteLightBucket, new THREE.BoxGeometry(0.38, 0.16, 0.44), 2.8, 0.62, 2.0);
  addToBucket(concreteBucket, new THREE.BoxGeometry(0.14, 0.08, 0.3), 2.8, 0.88, 2.0);
  addToBucket(cyanBucket, new THREE.BoxGeometry(0.24, 0.024, 0.024), 2.8, 0.62, 2.23);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(2.8, 0.86, 2.0);
  const leverShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.48, 8)), concreteLightMat);
  leverShaft.position.y = 0.24;
  leverPivot.add(leverShaft);

  const leverTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.28,
      metalness: 0.22,
      emissive: 0xb45309,
      emissiveIntensity: 0.65,
    })
  );
  const leverHandle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 10, 8)), leverTipMat);
  leverHandle.position.y = 0.49;
  leverPivot.add(leverHandle);
  group.add(leverPivot);

  // 6. Testovací bedna (Tactical cargo crate — dynamic)
  const pickupCrate = new THREE.Group();
  pickupCrate.name = 'PickupCrate';
  const pickupHomePos = new THREE.Vector3(0, 0.24, -3.2);
  pickupCrate.position.copy(pickupHomePos);

  const crateBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.46, 0.46)), concreteLightMat);
  crateBody.castShadow = true;
  crateBody.receiveShadow = true;
  pickupCrate.add(crateBody);
  const crateTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.07, 0.5)), steelMat);
  crateTop.position.y = 0.2;
  pickupCrate.add(crateTop);
  const crateBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.07, 0.5)), steelMat);
  crateBot.position.y = -0.2;
  pickupCrate.add(crateBot);
  const crateBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.49, 0.075, 0.14)), amberTrimMat);
  pickupCrate.add(crateBand);
  const crateLed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.025, 0.49)), cyanGlowMat);
  crateLed.position.y = 0.11;
  pickupCrate.add(crateLed);
  group.add(pickupCrate);

  // 7. Římsa plošiny (Grab bar brackets & knurled amber bar)
  addToBucket(steelBucket, new THREE.BoxGeometry(0.1, 0.16, 0.2), -0.74, p.topY - 0.18, p.zMax + 0.08);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.1, 0.16, 0.2), 0.74, p.topY - 0.18, p.zMax + 0.08);
  addToBucket(amberBucket, new THREE.CylinderGeometry(0.036, 0.036, 1.62, 10), 0, p.topY - 0.18, p.zMax + 0.17, 0, 0, Math.PI / 2);

  // 8. Brána skluzu (Reinforced slide clearance gate)
  addToBucket(steelBucket, new THREE.CylinderGeometry(0.15, 0.2, 0.12, 8), -5.8 - 0.88, 0.06, -0.7);
  addToBucket(steelBucket, new THREE.CylinderGeometry(0.15, 0.2, 0.12, 8), -5.8 + 0.88, 0.06, -0.7);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.14, 1.25, 0.14), -5.8 - 0.88, 0.625, -0.7);
  addToBucket(steelBucket, new THREE.BoxGeometry(0.14, 1.25, 0.14), -5.8 + 0.88, 0.625, -0.7);
  addToBucket(amberBucket, new THREE.BoxGeometry(1.94, 0.19, 0.22), -5.8, 1.12, -0.7);
  addToBucket(steelBucket, new THREE.BoxGeometry(1.98, 0.06, 0.24), -5.8, 1.23, -0.7);
  addToBucket(cyanBucket, new THREE.BoxGeometry(1.62, 0.03, 0.04), -5.8, 1.02, -0.58);

  // 9. Boxovací trenažér (Kevlar combat dummy)
  addToBucket(steelBucket, new THREE.CylinderGeometry(0.38, 0.45, 0.14, 12), 4.9, 0.07, 0.65);

  const dummyPivot = new THREE.Group();
  dummyPivot.position.set(4.9, 0.14, 0.65);
  const dummyStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.076, 0.56, 8)), steelMat);
  dummyStem.position.y = 0.28;
  dummyPivot.add(dummyStem);

  const dummyBag = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.225, 0.205, 0.88, 12)), concreteMat);
  dummyBag.position.y = 0.96;
  dummyBag.castShadow = true;
  dummyPivot.add(dummyBag);

  const dummyBand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.234, 0.234, 0.15, 12)), amberTrimMat);
  dummyBand.position.y = 1.12;
  dummyPivot.add(dummyBand);

  const dummySensor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.236, 0.236, 0.025, 12)), cyanGlowMat);
  dummySensor.position.y = 0.98;
  dummyPivot.add(dummySensor);

  const dummyCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.225, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)), steelMat);
  dummyCap.position.y = 1.4;
  dummyPivot.add(dummyCap);
  group.add(dummyPivot);

  // 10. Podložka pádu / vstávání (Quilted tactical landing mat)
  const padBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.065, 1.5)), padMat);
  padBody.position.set(-2.2, 0.032, 4.5);
  padBody.receiveShadow = true;
  group.add(padBody);
  addToBucket(amberBucket, new THREE.BoxGeometry(1.66, 0.035, 1.66), -2.2, 0.017, 4.5);
  addToBucket(cyanBucket, new THREE.BoxGeometry(1.12, 0.012, 0.03), -2.2, 0.066, 4.5 - 0.52);
  addToBucket(cyanBucket, new THREE.BoxGeometry(1.12, 0.012, 0.03), -2.2, 0.066, 4.5 + 0.52);

  // 11. All 8 floor proximity rings merged into ONE draw call!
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
    addToBucket(promptRingBucket, new THREE.RingGeometry(0.76, 0.82, 24), ix, 0.017, iz, -Math.PI / 2, 0, 0);
  }
  const promptRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Flush all static geometry buckets (6 draw calls total for the entire proving ground!)
  flushBucket(concreteBucket, concreteMat, group, geometries, true, true);
  flushBucket(concreteLightBucket, concreteLightMat, group, geometries, true, true);
  flushBucket(steelBucket, steelMat, group, geometries, true, true);
  flushBucket(amberBucket, amberTrimMat, group, geometries, false, false);
  flushBucket(cyanBucket, cyanGlowMat, group, geometries, false, false);
  flushBucket(promptRingBucket, promptRingMat, group, geometries, false, false);

  // Tall architectural mocap sensor gantry arch (isolated materials for smooth occlusion fade)
  const gantrySteelMat = trackMat(steelMat.clone());
  const gantryLightMat = trackMat(concreteLightMat.clone());
  const gantryAmberMat = trackMat(amberTrimMat.clone());
  const gantryCyanMat = trackMat(cyanGlowMat.clone());

  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.48, 5.4, 0.48));
  const pillarBaseGeo = trackGeo(new THREE.BoxGeometry(0.72, 0.24, 0.72));
  const pillarL = new THREE.Mesh(pillarGeo, gantrySteelMat);
  pillarL.position.set(-4.6, 2.7 + p.topY - 0.05, -8.55);
  pillarL.castShadow = true;
  group.add(pillarL);

  const pillarBaseL = new THREE.Mesh(pillarBaseGeo, gantryLightMat);
  pillarBaseL.position.set(-4.6, p.topY + 0.08, -8.55);
  group.add(pillarBaseL);

  const pillarR = new THREE.Mesh(pillarGeo, gantrySteelMat);
  pillarR.position.set(4.6, 2.7 + p.topY - 0.05, -8.55);
  pillarR.castShadow = true;
  group.add(pillarR);

  const pillarBaseR = new THREE.Mesh(pillarBaseGeo, gantryLightMat);
  pillarBaseR.position.set(4.6, p.topY + 0.08, -8.55);
  group.add(pillarBaseR);

  const crossBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.9, 0.54, 0.62)), gantryLightMat);
  crossBeam.position.set(0, 5.4 + p.topY - 0.05, -8.55);
  crossBeam.castShadow = true;
  group.add(crossBeam);

  const beamCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.1, 0.14, 0.72)), gantrySteelMat);
  beamCap.position.set(0, 5.72 + p.topY - 0.05, -8.55);
  group.add(beamCap);

  const beamAccent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.09, 0.66)), gantryAmberMat);
  beamAccent.position.set(0, 5.14 + p.topY - 0.05, -8.55);
  group.add(beamAccent);

  // 3 overhead mocap tracking camera pods with glowing cyan lens indicators
  const podGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.24, 0.34));
  const lensGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10));
  lensGeo.rotateX(Math.PI / 2);
  const podXs = [-2.8, 0, 2.8];
  for (let i = 0; i < podXs.length; i++) {
    const pod = new THREE.Mesh(podGeo, gantrySteelMat);
    pod.position.set(podXs[i], 4.94 + p.topY - 0.05, -8.35);
    group.add(pod);
    const lens = new THREE.Mesh(lensGeo, gantryCyanMat);
    lens.position.set(podXs[i], 4.94 + p.topY - 0.05, -8.16);
    group.add(lens);
  }

  // Framed steel airlock doorway (isolated materials for smooth occlusion fade)
  const dw = COURSE.doorWall;
  const wallGroup = new THREE.Group();
  wallGroup.position.set(dw.x, 0, dw.z);

  const jambW = (dw.width - dw.openingHalfWidth * 2) / 2;
  const wallH = 2.65;
  const wallD = 0.34;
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
    trackGeo(new THREE.BoxGeometry(dw.openingHalfWidth * 2 + 0.04, headerH, wallD)),
    doorConcreteMat
  );
  header.position.set(0, doorH + headerH / 2, 0);
  header.castShadow = true;
  wallGroup.add(header);

  const frameTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dw.openingHalfWidth * 2 + 0.22, 0.1, wallD + 0.08)),
    doorSteelMat
  );
  frameTop.position.set(0, doorH + 0.02, 0);
  wallGroup.add(frameTop);

  const statusBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.95, 0.06, wallD + 0.09)),
    doorCyanMat
  );
  statusBar.position.set(0, wallH - 0.16, 0);
  wallGroup.add(statusBar);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(-dw.openingHalfWidth + 0.02, 0, 0);
  const doorW = dw.openingHalfWidth * 2 - 0.04;
  const doorPanel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW, doorH - 0.04, 0.095)), doorSteelMat);
  doorPanel.position.set(doorW / 2, (doorH - 0.04) / 2, 0);
  doorPanel.castShadow = true;
  doorPanel.receiveShadow = true;
  doorPivot.add(doorPanel);

  const doorStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 1.22, 0.115)), doorLightMat);
  doorStrip.position.set(doorW * 0.5, 1.25, 0);
  doorPivot.add(doorStrip);

  const doorSlit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.85, 0.125)), doorCyanMat);
  doorSlit.position.set(doorW * 0.5, 1.25, 0);
  doorPivot.add(doorSlit);

  const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.045, 0.24)), doorAmberMat);
  handle.position.set(doorW - 0.22, 1.02, 0);
  doorPivot.add(handle);

  wallGroup.add(doorPivot);
  group.add(wallGroup);

  const occluders: OccluderHandle[] = [
    {
      center: new THREE.Vector3(-4.6, 3.8, -8.55),
      radius: 1.85,
      materials: [gantrySteelMat, gantryLightMat, gantryAmberMat, gantryCyanMat],
      opacity: 1,
    },
    {
      center: new THREE.Vector3(4.6, 3.8, -8.55),
      radius: 1.85,
      materials: [gantrySteelMat, gantryLightMat, gantryAmberMat, gantryCyanMat],
      opacity: 1,
    },
    {
      center: new THREE.Vector3(dw.x, 1.35, dw.z),
      radius: 1.65,
      materials: [doorConcreteMat, doorSteelMat, doorLightMat, doorAmberMat, doorCyanMat],
      opacity: 1,
    },
  ];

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
