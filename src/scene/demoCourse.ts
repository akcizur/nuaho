import * as THREE from 'three';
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
 * Constructs the full DemoScene.unity obstacle suite:
 * flat studio grid floor, ramp, stairs, raised platform/ledge, architectural backdrop landmark,
 * push-button console, pull lever, pickup crate, and framed hinged door.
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

  // Floor (extended beyond play zone for natural horizon blend)
  const { map: floorMap, roughnessMap: floorRough } = createStudioFloorTexture(maxAnisotropy);
  trackTex(floorMap);
  trackTex(floorRough);

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorMap,
      roughnessMap: floorRough,
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(96, 96)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle calibration ring under spawn center (offset +0.015 to avoid z-fighting)
  const ringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.65,
      metalness: 0.15,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const spawnRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.1, 1.16, 48)), ringMat);
  spawnRing.rotation.x = -Math.PI / 2;
  spawnRing.position.set(0, 0.015, 3.2);
  group.add(spawnRing);

  // Structural materials
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b8b9d,
      roughness: 0.84,
      metalness: 0.06,
    })
  );
  const concreteLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa8b8,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.36,
      metalness: 0.82,
    })
  );
  const amberTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.4,
      metalness: 0.25,
    })
  );
  const rampTex = trackTex(createRampStripeTexture(maxAnisotropy));
  const rampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rampTex,
      roughness: 0.78,
      metalness: 0.08,
    })
  );

  // 1. Zvednutá plošina (Raised platform)
  const p = COURSE.platform;
  const platW = p.xMax - p.xMin;
  const platD = p.zMax - p.zMin;
  const platMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(platW, p.topY, platD)), concreteMat);
  platMesh.position.set((p.xMin + p.xMax) / 2, p.topY / 2, (p.zMin + p.zMax) / 2);
  platMesh.castShadow = true;
  platMesh.receiveShadow = true;
  group.add(platMesh);

  // Top deck slab lip + amber ledge edge indicator
  const deckCap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(platW + 0.14, 0.08, platD + 0.14)),
    concreteLightMat
  );
  deckCap.position.set((p.xMin + p.xMax) / 2, p.topY - 0.03, (p.zMin + p.zMax) / 2);
  deckCap.castShadow = true;
  deckCap.receiveShadow = true;
  group.add(deckCap);

  const ledgeStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.6, 0.045, 0.08)),
    amberTrimMat
  );
  ledgeStrip.position.set(0, p.topY + 0.012, p.zMax + 0.03);
  group.add(ledgeStrip);

  // Tall architectural studio gantry landmark behind the platform (own materials for smooth occlusion fade)
  const gantrySteelMat = trackMat(steelMat.clone());
  const gantryLightMat = trackMat(concreteLightMat.clone());
  const gantryAmberMat = trackMat(amberTrimMat.clone());
  gantrySteelMat.transparent = false;
  gantryLightMat.transparent = false;
  gantryAmberMat.transparent = false;

  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.45, 5.4, 0.45));
  const pillarL = new THREE.Mesh(pillarGeo, gantrySteelMat);
  pillarL.position.set(-4.6, 2.7 + p.topY - 0.05, -8.55);
  pillarL.castShadow = true;
  group.add(pillarL);

  const pillarR = new THREE.Mesh(pillarGeo, gantrySteelMat);
  pillarR.position.set(4.6, 2.7 + p.topY - 0.05, -8.55);
  pillarR.castShadow = true;
  group.add(pillarR);

  const crossBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.8, 0.52, 0.58)), gantryLightMat);
  crossBeam.position.set(0, 5.4 + p.topY - 0.05, -8.55);
  crossBeam.castShadow = true;
  group.add(crossBeam);

  const beamAccent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.08, 0.62)), gantryAmberMat);
  beamAccent.position.set(0, 5.18 + p.topY - 0.05, -8.55);
  group.add(beamAccent);

  // Subtle horizontal railing on back edge of raised platform
  const backRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(platW - 0.6, 0.06, 0.06)), steelMat);
  backRail.position.set(0, p.topY + 0.95, p.zMin + 0.25);
  group.add(backRail);

  for (let rx = -4.2; rx <= 4.2; rx += 2.1) {
    const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.95, 0.06)), steelMat);
    post.position.set(rx, p.topY + 0.475, p.zMin + 0.25);
    group.add(post);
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

  const rampExtrude = trackGeo(
    new THREE.ExtrudeGeometry(rampShape, {
      depth: rW,
      bevelEnabled: false,
    })
  );
  // Rotate so x -> -z (south=0, north=topY)
  rampExtrude.rotateY(Math.PI / 2);
  const rampWedge = new THREE.Mesh(rampExtrude, concreteMat);
  rampWedge.position.set(r.xMin, 0, r.zMax);
  rampWedge.castShadow = true;
  rampWedge.receiveShadow = true;
  group.add(rampWedge);

  // Top textured ramp tread plane flush along slope
  const slopeLen = Math.hypot(rLen, r.topY);
  const slopeAngle = Math.atan2(r.topY, rLen);
  const rampTop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(rW - 0.02, slopeLen)), rampMat);
  rampTop.rotation.x = -Math.PI / 2 + slopeAngle;
  rampTop.position.set((r.xMin + r.xMax) / 2, r.topY / 2 + 0.014, (r.zMin + r.zMax) / 2);
  rampTop.receiveShadow = true;
  group.add(rampTop);

  // 3. Schody (Stairs on east side)
  const s = COURSE.stairs;
  const sW = s.xMax - s.xMin;
  const sLen = s.zMax - s.zMin;
  const stepDepth = sLen / s.steps;
  const stepHeight = s.topY / s.steps;

  for (let i = 0; i < s.steps; i++) {
    const h = (i + 1) * stepHeight;
    const zCenter = s.zMax - (i + 0.5) * stepDepth;
    const stepMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(sW, h, stepDepth + 0.01)),
      i % 2 === 0 ? concreteLightMat : concreteMat
    );
    stepMesh.position.set((s.xMin + s.xMax) / 2, h / 2, zCenter);
    stepMesh.castShadow = true;
    stepMesh.receiveShadow = true;
    group.add(stepMesh);

    // Subtle amber nosing lip
    const nose = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(sW, 0.026, 0.045)), amberTrimMat);
    nose.position.set((s.xMin + s.xMax) / 2, h - 0.008, zCenter + stepDepth / 2 - 0.02);
    group.add(nose);
  }

  // 4. Ovládací tlačítko (Push button console, west-front)
  const btnGroup = new THREE.Group();
  btnGroup.position.set(-2.8, 0, 2.0);
  const btnBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 16)), steelMat);
  btnBase.position.y = 0.07;
  btnBase.castShadow = true;
  btnGroup.add(btnBase);

  const btnColumn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.88, 0.18)), concreteLightMat);
  btnColumn.position.y = 0.54;
  btnColumn.castShadow = true;
  btnGroup.add(btnColumn);

  const btnHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.12, 0.34)), steelMat);
  btnHead.position.y = 1.0;
  btnHead.rotation.x = 0.28;
  btnHead.castShadow = true;
  btnGroup.add(btnHead);

  const buttonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.32,
      metalness: 0.25,
      emissive: 0x92400e,
      emissiveIntensity: 0.35,
    })
  );
  const buttonCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.105, 0.08, 20)), buttonMat);
  buttonCap.position.set(0, 1.08, 0.02);
  buttonCap.rotation.x = 0.28;
  btnGroup.add(buttonCap);
  group.add(btnGroup);

  // 5. Páka rampy (Pull lever station, east-front)
  const leverGroup = new THREE.Group();
  leverGroup.position.set(2.8, 0, 2.0);
  const leverPedestal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.86, 0.36)), steelMat);
  leverPedestal.position.y = 0.43;
  leverPedestal.castShadow = true;
  leverGroup.add(leverPedestal);

  const leverSlot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.06, 0.28)), concreteMat);
  leverSlot.position.y = 0.87;
  leverGroup.add(leverSlot);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(0, 0.86, 0);
  const leverShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.48, 12)), concreteLightMat);
  leverShaft.position.y = 0.24;
  leverPivot.add(leverShaft);

  const leverTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.35,
      metalness: 0.25,
    })
  );
  const leverHandle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 14, 12)), leverTipMat);
  leverHandle.position.y = 0.49;
  leverPivot.add(leverHandle);
  leverGroup.add(leverPivot);
  group.add(leverGroup);

  // 6. Testovací bedna (Pickup crate sitting flush at center-north)
  const pickupCrate = new THREE.Group();
  pickupCrate.name = 'PickupCrate';
  const pickupHomePos = new THREE.Vector3(0, 0.24, -3.2);
  pickupCrate.position.copy(pickupHomePos);

  const crateBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.48, 0.48)), concreteLightMat);
  crateBody.castShadow = true;
  crateBody.receiveShadow = true;
  pickupCrate.add(crateBody);

  const crateFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.51, 0.08, 0.51)), steelMat);
  crateFrame.position.y = 0.16;
  pickupCrate.add(crateFrame);

  const crateBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.515, 0.07, 0.14)), amberTrimMat);
  crateBand.position.y = 0;
  pickupCrate.add(crateBand);
  group.add(pickupCrate);

  // 7. Dveře s rámem (Solid framed doorway — never a freestanding door)
  const dw = COURSE.doorWall;
  const wallGroup = new THREE.Group();
  wallGroup.position.set(dw.x, 0, dw.z);

  const jambW = (dw.width - dw.openingHalfWidth * 2) / 2;
  const wallH = 2.65;
  const wallD = 0.32;
  const doorH = 2.15;

  // Dedicated door wall materials so the doorway can fade smoothly when occluding the hero
  const doorConcreteMat = trackMat(concreteMat.clone());
  const doorSteelMat = trackMat(steelMat.clone());
  const doorLightMat = trackMat(concreteLightMat.clone());
  const doorAmberMat = trackMat(amberTrimMat.clone());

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

  const frameTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(dw.openingHalfWidth * 2 + 0.16, 0.09, wallD + 0.06)), doorSteelMat);
  frameTop.position.set(0, doorH + 0.02, 0);
  wallGroup.add(frameTop);

  // Hinged door pivot on left inner jamb
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-dw.openingHalfWidth + 0.02, 0, 0);
  const doorW = dw.openingHalfWidth * 2 - 0.04;
  const doorPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(doorW, doorH - 0.04, 0.09)),
    doorSteelMat
  );
  doorPanel.position.set(doorW / 2, (doorH - 0.04) / 2, 0);
  doorPanel.castShadow = true;
  doorPanel.receiveShadow = true;
  doorPivot.add(doorPanel);

  // Inset door window/trim + brass handle
  const doorStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.15, 0.11)), doorLightMat);
  doorStrip.position.set(doorW * 0.5, 1.25, 0);
  doorPivot.add(doorStrip);

  const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.04, 0.22)), doorAmberMat);
  handle.position.set(doorW - 0.22, 1.02, 0);
  doorPivot.add(handle);

  wallGroup.add(doorPivot);
  group.add(wallGroup);

  // 8. Římsa plošiny (Climb Ledge grab bar mounted flush on front face of platform)
  const ledgeBracketGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.14, 0.18));
  const ledgeBrL = new THREE.Mesh(ledgeBracketGeo, steelMat);
  ledgeBrL.position.set(-0.72, p.topY - 0.18, p.zMax + 0.08);
  group.add(ledgeBrL);
  const ledgeBrR = new THREE.Mesh(ledgeBracketGeo, steelMat);
  ledgeBrR.position.set(0.72, p.topY - 0.18, p.zMax + 0.08);
  group.add(ledgeBrR);
  const ledgeBar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.56, 14)),
    amberTrimMat
  );
  ledgeBar.rotation.z = Math.PI / 2;
  ledgeBar.position.set(0, p.topY - 0.18, p.zMax + 0.16);
  group.add(ledgeBar);

  // 9. Brána skluzu (Low overhead Slide gate at west-mid zone)
  const slideGroup = new THREE.Group();
  slideGroup.position.set(-5.8, 0, -0.7);
  const slidePostGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.25, 0.14));
  const spL = new THREE.Mesh(slidePostGeo, steelMat);
  spL.position.set(-0.85, 0.625, 0);
  spL.castShadow = true;
  slideGroup.add(spL);
  const spR = new THREE.Mesh(slidePostGeo, steelMat);
  spR.position.set(0.85, 0.625, 0);
  spR.castShadow = true;
  slideGroup.add(spR);
  const slideCross = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.2, 0.2)), amberTrimMat);
  slideCross.position.set(0, 1.12, 0);
  slideCross.castShadow = true;
  slideGroup.add(slideCross);
  const slideStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.92, 0.05, 0.22)), steelMat);
  slideStripe.position.set(0, 1.22, 0);
  slideGroup.add(slideStripe);
  group.add(slideGroup);

  // 10. Boxovací trenažér (Spring-recoiling Combat training dummy)
  const dummyGroup = new THREE.Group();
  dummyGroup.position.set(4.9, 0, 0.65);
  const dummyBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.42, 0.14, 18)), steelMat);
  dummyBase.position.y = 0.07;
  dummyBase.castShadow = true;
  dummyGroup.add(dummyBase);

  const dummyPivot = new THREE.Group();
  dummyPivot.position.set(0, 0.14, 0);
  const dummyStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.07, 0.56, 12)), concreteMat);
  dummyStem.position.y = 0.28;
  dummyPivot.add(dummyStem);

  const dummyBag = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.2, 0.88, 16)), concreteMat);
  dummyBag.position.y = 0.96;
  dummyBag.castShadow = true;
  dummyPivot.add(dummyBag);

  const dummyBand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.228, 0.228, 0.14, 16)), amberTrimMat);
  dummyBand.position.y = 1.12;
  dummyPivot.add(dummyBand);

  const dummyCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), steelMat);
  dummyCap.position.y = 1.4;
  dummyPivot.add(dummyCap);

  dummyGroup.add(dummyPivot);
  group.add(dummyGroup);

  // 11. Podložka pádu / vstávání (Flush beveled test pad at west-south zone)
  const padGroup = new THREE.Group();
  padGroup.position.set(-2.2, 0, 4.5);
  const padMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.72,
      metalness: 0.1,
    })
  );
  const padBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.06, 1.5)), padMat);
  padBody.position.y = 0.03;
  padBody.receiveShadow = true;
  padGroup.add(padBody);
  const padBorder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 0.035, 1.62)), amberTrimMat);
  padBorder.position.y = 0.018;
  padGroup.add(padBorder);
  group.add(padGroup);

  // Subtle floor proximity rings under every interaction station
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
  const promptRingGeo = trackGeo(new THREE.RingGeometry(0.74, 0.8, 32));
  const promptRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  for (const [ix, iz] of interactCoords) {
    const rMesh = new THREE.Mesh(promptRingGeo, promptRingMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(ix, 0.016, iz);
    group.add(rMesh);
  }

  const occluders: OccluderHandle[] = [
    {
      center: new THREE.Vector3(-4.6, 3.8, -8.55),
      radius: 1.85,
      materials: [gantrySteelMat, gantryLightMat, gantryAmberMat],
      opacity: 1,
    },
    {
      center: new THREE.Vector3(4.6, 3.8, -8.55),
      radius: 1.85,
      materials: [gantrySteelMat, gantryLightMat, gantryAmberMat],
      opacity: 1,
    },
    {
      center: new THREE.Vector3(dw.x, 1.35, dw.z),
      radius: 1.65,
      materials: [doorConcreteMat, doorSteelMat, doorLightMat, doorAmberMat],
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
