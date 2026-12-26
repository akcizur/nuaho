import * as THREE from 'three';

export interface PropResources {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

function makeTracker(res: PropResources) {
  return {
    geo<T extends THREE.BufferGeometry>(g: T): T {
      res.geometries.push(g);
      return g;
    },
    mat<T extends THREE.Material>(m: T): T {
      res.materials.push(m);
      return m;
    },
  };
}

function shadow(mesh: THREE.Mesh, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

export interface SharedPropPalette {
  steelDark: THREE.MeshStandardMaterial;
  steelMid: THREE.MeshStandardMaterial;
  slatePanel: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  amber: THREE.MeshStandardMaterial;
  cyanGlow: THREE.MeshStandardMaterial;
  warmLamp: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  canvasHeavy: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshStandardMaterial;
}

export function createPropPalette(res: PropResources): SharedPropPalette {
  const t = makeTracker(res);
  return {
    steelDark: t.mat(new THREE.MeshStandardMaterial({ color: 0x1e2835, roughness: 0.36, metalness: 0.82 })),
    steelMid: t.mat(new THREE.MeshStandardMaterial({ color: 0x62738a, roughness: 0.34, metalness: 0.78 })),
    slatePanel: t.mat(new THREE.MeshStandardMaterial({ color: 0x3a4759, roughness: 0.62, metalness: 0.28 })),
    rubber: t.mat(new THREE.MeshStandardMaterial({ color: 0x181f28, roughness: 0.9, metalness: 0.05 })),
    amber: t.mat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.36,
        metalness: 0.24,
        emissive: 0x92400e,
        emissiveIntensity: 0.38,
      })
    ),
    cyanGlow: t.mat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        roughness: 0.22,
        metalness: 0.1,
        emissive: 0x0284c7,
        emissiveIntensity: 1.25,
      })
    ),
    warmLamp: t.mat(
      new THREE.MeshStandardMaterial({
        color: 0xfff3d6,
        roughness: 0.2,
        metalness: 0.05,
        emissive: 0xffd28a,
        emissiveIntensity: 1.65,
      })
    ),
    copper: t.mat(new THREE.MeshStandardMaterial({ color: 0xa66b47, roughness: 0.35, metalness: 0.82 })),
    canvasHeavy: t.mat(new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.88, metalness: 0.06 })),
    glassDark: t.mat(
      new THREE.MeshStandardMaterial({
        color: 0x0d1b2a,
        roughness: 0.12,
        metalness: 0.85,
        transparent: true,
        opacity: 0.72,
      })
    ),
  };
}

/**
 * 1. Original diagnostic button console kiosk (bottom grounded at y = 0).
 */
export function createConsoleKiosk(res: PropResources, pal: SharedPropPalette) {
  const t = makeTracker(res);
  const group = new THREE.Group();
  group.name = 'ConsoleKiosk';

  // Chamfered steel base plate with corner anchor pads
  const base = shadow(new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.38, 0.44, 0.09, 8)), pal.steelDark));
  base.position.y = 0.045;
  group.add(base);

  const collar = shadow(new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.28, 0.32, 0.05, 8)), pal.steelMid), false);
  collar.position.y = 0.115;
  group.add(collar);

  // Twin angled riser struts
  const strutGeo = t.geo(new THREE.BoxGeometry(0.11, 0.72, 0.16));
  for (const sx of [-0.14, 0.14]) {
    const strut = shadow(new THREE.Mesh(strutGeo, pal.steelDark));
    strut.position.set(sx, 0.46, -0.02);
    strut.rotation.x = 0.08;
    group.add(strut);
  }

  // Center armored conduit column
  const spine = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.14, 0.68, 0.14)), pal.slatePanel));
  spine.position.set(0, 0.44, -0.04);
  group.add(spine);

  // Amber diagnostic front trim strip
  const trim = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.06, 0.56, 0.03)), pal.amber);
  trim.position.set(0, 0.45, 0.05);
  group.add(trim);

  // Upper sloped control desk housing
  const desk = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.68, 0.18, 0.46)), pal.slatePanel));
  desk.position.set(0, 0.84, 0.04);
  desk.rotation.x = 0.24;
  group.add(desk);

  const deskFrame = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.72, 0.06, 0.5)), pal.steelDark), false);
  deskFrame.position.set(0, 0.77, 0.03);
  deskFrame.rotation.x = 0.24;
  group.add(deskFrame);

  // Angled monitor bezel hood + glowing cyan screen + signal bar graphics
  const screenPivot = new THREE.Group();
  screenPivot.position.set(0, 1.07, -0.14);
  screenPivot.rotation.x = -0.32;
  group.add(screenPivot);

  const bezel = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.62, 0.36, 0.08)), pal.steelDark));
  screenPivot.add(bezel);

  const screen = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.54, 0.28, 0.02)), pal.cyanGlow);
  screen.position.z = 0.04;
  screenPivot.add(screen);

  // Dark UI waveform bars carved across screen for crisp non-flat read
  const barMat = t.mat(new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.4, metalness: 0.1 }));
  for (let i = 0; i < 4; i++) {
    const bw = i === 1 ? 0.16 : 0.08;
    const bh = 0.04 + (i % 3) * 0.055;
    const bar = new THREE.Mesh(t.geo(new THREE.BoxGeometry(bw, bh, 0.01)), barMat);
    bar.position.set(-0.18 + i * 0.12, -0.04 + bh * 0.5, 0.052);
    screenPivot.add(bar);
  }

  // Keypad keys deck on left side of desk
  const keyGeo = t.geo(new THREE.BoxGeometry(0.055, 0.022, 0.045));
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const k = new THREE.Mesh(keyGeo, pal.steelMid);
      k.position.set(-0.2 + c * 0.072, 0.94 - r * 0.02, 0.06 + r * 0.07);
      k.rotation.x = 0.24;
      group.add(k);
    }
  }

  return group;
}

/**
 * 2. Original industrial lever actuator station (bottom grounded at y = 0).
 */
export function createLeverStation(res: PropResources, pal: SharedPropPalette) {
  const t = makeTracker(res);
  const group = new THREE.Group();
  group.name = 'LeverStation';

  // Bolted flange base
  const flange = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.68, 0.07, 0.56)), pal.steelDark));
  flange.position.y = 0.035;
  group.add(flange);

  // Heavy steel cabinet body
  const body = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.54, 0.56, 0.44)), pal.slatePanel));
  body.position.y = 0.35;
  group.add(body);

  // Front recessed service door & hazard strip
  const door = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.4, 0.34, 0.03)), pal.steelDark), false);
  door.position.set(0, 0.3, 0.22);
  group.add(door);

  const hazard = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.52, 0.055, 0.025)), pal.amber);
  hazard.position.set(0, 0.54, 0.222);
  group.add(hazard);

  // Top slotted lever gearbox
  const gearbox = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.44, 0.14, 0.36)), pal.steelDark));
  gearbox.position.y = 0.68;
  group.add(gearbox);

  // Side armored curved conduit pipe
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.28, 0.08, 0),
    new THREE.Vector3(0.36, 0.28, 0),
    new THREE.Vector3(0.36, 0.56, 0),
    new THREE.Vector3(0.26, 0.66, 0),
  ]);
  const pipe = shadow(new THREE.Mesh(t.geo(new THREE.TubeGeometry(pipeCurve, 12, 0.032, 8, false)), pal.copper), false);
  group.add(pipe);

  // Top side indicator light
  const led = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.08, 0.03, 0.03)), pal.cyanGlow);
  led.position.set(-0.14, 0.72, 0.18);
  group.add(led);

  return group;
}

/**
 * 3. Original tactical cargo pickup crate (centered at y = 0, height = 0.52m).
 */
export function createCargoCrate(res: PropResources, pal: SharedPropPalette) {
  const t = makeTracker(res);
  const group = new THREE.Group();
  group.name = 'CargoCrate';

  const core = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.54, 0.46, 0.54)), pal.slatePanel));
  group.add(core);

  // Top & bottom reinforced steel perimeter frames
  const rimGeo = t.geo(new THREE.BoxGeometry(0.58, 0.055, 0.58));
  const rimTop = shadow(new THREE.Mesh(rimGeo, pal.steelDark), false);
  rimTop.position.y = 0.23;
  group.add(rimTop);
  const rimBot = shadow(new THREE.Mesh(rimGeo, pal.steelDark), false);
  rimBot.position.y = -0.23;
  group.add(rimBot);

  // Corner bumper posts
  const cornerGeo = t.geo(new THREE.BoxGeometry(0.075, 0.52, 0.075));
  for (const sx of [-0.26, 0.26]) {
    for (const sz of [-0.26, 0.26]) {
      const post = shadow(new THREE.Mesh(cornerGeo, pal.steelDark), false);
      post.position.set(sx, 0, sz);
      group.add(post);
    }
  }

  // Amber cargo strap wrapping center
  const strap = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.59, 0.075, 0.14)), pal.amber);
  group.add(strap);

  // Side recessed carry handles
  const handleGeo = t.geo(new THREE.BoxGeometry(0.035, 0.045, 0.18));
  for (const sx of [-0.285, 0.285]) {
    const h = new THREE.Mesh(handleGeo, pal.steelMid);
    h.position.set(sx, 0.09, 0);
    group.add(h);
  }

  // Tiny cyan latch beacon on front
  const latch = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.11, 0.032, 0.025)), pal.cyanGlow);
  latch.position.set(0, 0.13, 0.285);
  group.add(latch);

  return group;
}

/**
 * 4. Original heavy bulkhead airlock door leaf (hinge edge at x=0, bottom at y=0).
 */
export function createAirlockDoorPanel(
  res: PropResources,
  doorW: number,
  doorH: number
): { group: THREE.Group; materials: THREE.MeshStandardMaterial[] } {
  const t = makeTracker(res);
  const panelMat = t.mat(new THREE.MeshStandardMaterial({ color: 0x354355, roughness: 0.48, metalness: 0.52 }));
  const frameMat = t.mat(new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.34, metalness: 0.84 }));
  const amberMat = t.mat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.34,
      metalness: 0.26,
      emissive: 0x92400e,
      emissiveIntensity: 0.35,
    })
  );
  const cyanMat = t.mat(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.24,
      metalness: 0.1,
      emissive: 0x0284c7,
      emissiveIntensity: 1.2,
    })
  );
  const glassMat = t.mat(
    new THREE.MeshStandardMaterial({
      color: 0x0f2537,
      roughness: 0.12,
      metalness: 0.86,
      transparent: true,
      opacity: 0.72,
    })
  );

  const group = new THREE.Group();
  group.name = 'AirlockDoorLeaf';
  const h = doorH - 0.04;

  // Main door leaf slab
  const leaf = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(doorW, h, 0.1)), panelMat));
  leaf.position.set(doorW / 2, h / 2, 0);
  group.add(leaf);

  // Horizontal structural reinforcement ribs
  const ribGeo = t.geo(new THREE.BoxGeometry(doorW - 0.1, 0.09, 0.135));
  for (const ry of [0.22, 0.92, h - 0.2]) {
    const rib = shadow(new THREE.Mesh(ribGeo, frameMat), false);
    rib.position.set(doorW / 2, ry, 0);
    group.add(rib);
  }

  // Amber kick-plate hazard stripe
  const stripe = new THREE.Mesh(t.geo(new THREE.BoxGeometry(doorW - 0.14, 0.06, 0.14)), amberMat);
  stripe.position.set(doorW / 2, 0.36, 0);
  group.add(stripe);

  // Armored observation porthole bezel + dark glass
  const portBezel = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.42, 0.36, 0.145)), frameMat), false);
  portBezel.position.set(doorW * 0.5, 1.48, 0);
  group.add(portBezel);

  const portGlass = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.32, 0.26, 0.155)), glassMat);
  portGlass.position.set(doorW * 0.5, 1.48, 0);
  group.add(portGlass);

  // Vertical lock status LED strip & dual push handles
  const led = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.036, 0.42, 0.135)), cyanMat);
  led.position.set(doorW - 0.14, 1.15, 0);
  group.add(led);

  const handleGeo = t.geo(new THREE.BoxGeometry(0.18, 0.038, 0.24));
  const handle = new THREE.Mesh(handleGeo, frameMat);
  handle.position.set(doorW - 0.26, 1.0, 0);
  group.add(handle);

  return { group, materials: [panelMat, frameMat, amberMat, cyanMat, glassMat] };
}

/**
 * 5. Original shock-mounted combat training dummy (pivot bottom at y = 0).
 */
export function createCombatDummy(res: PropResources, pal: SharedPropPalette) {
  const t = makeTracker(res);
  const group = new THREE.Group();
  group.name = 'CombatDummy';

  // Heavy stacked coil spring rings above base
  const coilGeo = t.geo(new THREE.TorusGeometry(0.105, 0.022, 8, 16));
  coilGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const ring = shadow(new THREE.Mesh(coilGeo, pal.steelMid), false);
    ring.position.y = 0.04 + i * 0.045;
    group.add(ring);
  }

  // Steel support shaft
  const shaft = shadow(new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.055, 0.075, 0.36, 10)), pal.steelDark));
  shaft.position.y = 0.26;
  group.add(shaft);

  // Anatomically tapered heavy kevlar torso bag (LatheGeometry)
  const torsoPts = [
    new THREE.Vector2(0.01, 0.36),
    new THREE.Vector2(0.18, 0.39),
    new THREE.Vector2(0.225, 0.62),
    new THREE.Vector2(0.26, 0.94),
    new THREE.Vector2(0.24, 1.12),
    new THREE.Vector2(0.135, 1.2),
    new THREE.Vector2(0.01, 1.21),
  ];
  const torso = shadow(new THREE.Mesh(t.geo(new THREE.LatheGeometry(torsoPts, 14)), pal.canvasHeavy));
  torso.scale.set(1.06, 1.0, 0.88);
  group.add(torso);

  // High-visibility amber strike target bands around torso
  const bandGeo = t.geo(new THREE.CylinderGeometry(0.246, 0.236, 0.095, 14));
  const chestBand = new THREE.Mesh(bandGeo, pal.amber);
  chestBand.position.y = 0.88;
  chestBand.scale.set(1.07, 1, 0.89);
  group.add(chestBand);

  const beltBand = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.205, 0.195, 0.06, 14)), pal.rubber);
  beltBand.position.y = 0.56;
  beltBand.scale.set(1.07, 1, 0.89);
  group.add(beltBand);

  // Head target dome
  const neck = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.075, 0.095, 0.12, 10)), pal.rubber);
  neck.position.y = 1.25;
  group.add(neck);

  const head = shadow(new THREE.Mesh(t.geo(new THREE.SphereGeometry(0.145, 14, 12)), pal.canvasHeavy));
  head.position.y = 1.44;
  head.scale.set(0.95, 1.12, 0.98);
  group.add(head);

  const headTarget = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.144, 0.146, 0.044, 14)), pal.amber);
  headTarget.position.set(0, 1.47, 0);
  headTarget.scale.set(0.96, 1.0, 0.99);
  group.add(headTarget);

  return group;
}

/**
 * 6. Original proving-ground perimeter light tower (bottom grounded at y = 0, height ~3.45m).
 */
export function createStreetLamp(res: PropResources, pal: SharedPropPalette) {
  const t = makeTracker(res);
  const group = new THREE.Group();
  group.name = 'StreetLamp';

  // Octagonal concrete plinth
  const plinth = shadow(new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.24, 0.3, 0.28, 8)), pal.slatePanel));
  plinth.position.y = 0.14;
  group.add(plinth);

  // Tapered dark steel mast + reinforcing collar rings
  const mast = shadow(new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.055, 0.088, 2.75, 10)), pal.steelDark));
  mast.position.y = 1.64;
  group.add(mast);

  for (const ry of [0.36, 1.6, 2.75]) {
    const collar = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 10)), pal.steelMid);
    collar.position.y = ry;
    group.add(collar);
  }

  // Curved gooseneck arm extending forward (+Z)
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.95, 0),
    new THREE.Vector3(0, 3.36, 0.18),
    new THREE.Vector3(0, 3.42, 0.62),
    new THREE.Vector3(0, 3.28, 0.95),
  ]);
  const arm = shadow(new THREE.Mesh(t.geo(new THREE.TubeGeometry(armCurve, 14, 0.04, 8, false)), pal.steelDark));
  group.add(arm);

  // Beveled luminaire head & warm-white LED diffuser lens
  const hood = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.32, 0.11, 0.52)), pal.steelDark), false);
  hood.position.set(0, 3.24, 1.02);
  hood.rotation.x = 0.2;
  group.add(hood);

  const lens = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.24, 0.035, 0.4)), pal.warmLamp);
  lens.position.set(0, 3.18, 1.02);
  lens.rotation.x = 0.2;
  group.add(lens);

  return group;
}

/**
 * 7. Original pressurized vertical industrial storage tank (bottom grounded at y = 0).
 */
export function createStorageTank(res: PropResources, pal: SharedPropPalette, height = 2.25) {
  const t = makeTracker(res);
  const group = new THREE.Group();
  group.name = 'StorageTank';
  const s = height / 2.25;

  // Tripod steel support legs with footpads
  const legGeo = t.geo(new THREE.BoxGeometry(0.11, 0.55, 0.11));
  const footGeo = t.geo(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 8));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const lx = Math.cos(a) * 0.52;
    const lz = Math.sin(a) * 0.52;
    const leg = shadow(new THREE.Mesh(legGeo, pal.steelDark));
    leg.position.set(lx, 0.275, lz);
    group.add(leg);
    const ft = new THREE.Mesh(footGeo, pal.steelMid);
    ft.position.set(lx, 0.025, lz);
    group.add(ft);
  }

  // Domed cylindrical pressure vessel (LatheGeometry)
  const vesselPts = [
    new THREE.Vector2(0.01, 0.36),
    new THREE.Vector2(0.36, 0.42),
    new THREE.Vector2(0.62, 0.62),
    new THREE.Vector2(0.62, 1.66),
    new THREE.Vector2(0.38, 1.92),
    new THREE.Vector2(0.16, 1.98),
    new THREE.Vector2(0.01, 2.0),
  ];
  const vessel = shadow(new THREE.Mesh(t.geo(new THREE.LatheGeometry(vesselPts, 16)), pal.slatePanel));
  group.add(vessel);

  // Amber hazard pressure band & steel clamp rings
  const band = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.635, 0.635, 0.22, 16)), pal.amber);
  band.position.y = 1.24;
  group.add(band);

  for (const ry of [0.76, 1.56]) {
    const clampRing = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.642, 0.642, 0.055, 16)), pal.steelDark);
    clampRing.position.y = ry;
    group.add(clampRing);
  }

  // Top valve manifold & side copper transfer pipe
  const valve = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.1, 0.14, 0.24, 10)), pal.steelMid);
  valve.position.y = 2.08;
  group.add(valve);

  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 2.08, 0),
    new THREE.Vector3(0.72, 2.06, 0),
    new THREE.Vector3(0.78, 1.4, 0),
    new THREE.Vector3(0.72, 0.25, 0),
    new THREE.Vector3(0.66, 0.04, 0),
  ]);
  const pipe = shadow(new THREE.Mesh(t.geo(new THREE.TubeGeometry(pipeCurve, 16, 0.042, 8, false)), pal.copper), false);
  group.add(pipe);

  group.scale.setScalar(s);
  return group;
}

/**
 * 8. Original industrial HVAC dual-fan condenser unit (bottom grounded at y = 0).
 */
export function createHvacUnit(res: PropResources, pal: SharedPropPalette) {
  const t = makeTracker(res);
  const group = new THREE.Group();
  group.name = 'HvacUnit';

  // Mounting skids
  const skidGeo = t.geo(new THREE.BoxGeometry(1.75, 0.12, 0.16));
  for (const sz of [-0.34, 0.34]) {
    const skid = shadow(new THREE.Mesh(skidGeo, pal.steelDark));
    skid.position.set(0, 0.06, sz);
    group.add(skid);
  }

  // Louvered cabinet chassis
  const body = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(1.68, 1.24, 0.78)), pal.slatePanel));
  body.position.y = 0.74;
  group.add(body);

  // Protective top cap rim
  const cap = shadow(new THREE.Mesh(t.geo(new THREE.BoxGeometry(1.74, 0.08, 0.84)), pal.steelDark), false);
  cap.position.y = 1.38;
  group.add(cap);

  // Dual recessed circular fan shrouds & angled blades on front face (+Z)
  const shroudGeo = t.geo(new THREE.TorusGeometry(0.32, 0.045, 8, 18));
  const backingGeo = t.geo(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16));
  backingGeo.rotateX(Math.PI / 2);
  const bladeGeo = t.geo(new THREE.BoxGeometry(0.54, 0.09, 0.02));
  for (const fx of [-0.4, 0.4]) {
    const shroud = new THREE.Mesh(shroudGeo, pal.steelDark);
    shroud.position.set(fx, 0.76, 0.4);
    group.add(shroud);

    const backing = new THREE.Mesh(backingGeo, pal.rubber);
    backing.position.set(fx, 0.76, 0.38);
    group.add(backing);

    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(bladeGeo, pal.steelMid);
      blade.position.set(fx, 0.76, 0.405);
      blade.rotation.z = (b * Math.PI) / 3;
      group.add(blade);
    }
  }

  // Side copper coolant manifold loop & small amber label plate
  const tubeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.84, 0.32, -0.15),
    new THREE.Vector3(0.98, 0.32, -0.15),
    new THREE.Vector3(0.98, 0.96, 0.15),
    new THREE.Vector3(0.84, 0.96, 0.15),
  ]);
  const tube = new THREE.Mesh(t.geo(new THREE.TubeGeometry(tubeCurve, 12, 0.036, 8, false)), pal.copper);
  group.add(tube);

  const badge = new THREE.Mesh(t.geo(new THREE.BoxGeometry(0.28, 0.07, 0.02)), pal.amber);
  badge.position.set(0, 1.22, 0.4);
  group.add(badge);

  return group;
}

/**
 * 9. Original calibration chamber pod landmark (bottom grounded at y = 0, height ~3.05m).
 */
export function createCalibrationPod(res: PropResources, pal: SharedPropPalette) {
  const t = makeTracker(res);
  const group = new THREE.Group();
  group.name = 'CalibrationPod';

  // Stepped circular plinth
  const base1 = shadow(new THREE.Mesh(t.geo(new THREE.CylinderGeometry(1.02, 1.14, 0.18, 12)), pal.steelDark));
  base1.position.y = 0.09;
  group.add(base1);

  const base2 = shadow(new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.84, 0.92, 0.24, 12)), pal.slatePanel));
  base2.position.y = 0.3;
  group.add(base2);

  // Cyan lower telemetry glow ring
  const glowRing = new THREE.Mesh(t.geo(new THREE.TorusGeometry(0.76, 0.035, 8, 24)), pal.cyanGlow);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.44;
  group.add(glowRing);

  // 4 structural buttress ribs framing chamber
  const ribGeo = t.geo(new THREE.BoxGeometry(0.14, 2.28, 0.22));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const rib = shadow(new THREE.Mesh(ribGeo, pal.steelDark));
    rib.position.set(Math.cos(a) * 0.72, 1.54, Math.sin(a) * 0.72);
    rib.rotation.y = -a + Math.PI / 2;
    group.add(rib);
  }

  // Translucent dark-cyan acrylic chamber tube + central sensor pylon
  const glass = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.62, 0.62, 2.02, 16)), pal.glassDark);
  glass.position.y = 1.46;
  group.add(glass);

  const core = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.11, 0.14, 1.68, 10)), pal.steelMid);
  core.position.y = 1.4;
  group.add(core);

  const coreBeacon = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.06, 0.06, 0.92, 8)), pal.cyanGlow);
  coreBeacon.position.y = 1.46;
  group.add(coreBeacon);

  // Domed steel roof cap with top amber beacon
  const capPts = [
    new THREE.Vector2(0.01, 3.0),
    new THREE.Vector2(0.28, 2.94),
    new THREE.Vector2(0.68, 2.74),
    new THREE.Vector2(0.88, 2.52),
    new THREE.Vector2(0.01, 2.48),
  ];
  const cap = shadow(new THREE.Mesh(t.geo(new THREE.LatheGeometry(capPts, 16)), pal.steelDark));
  group.add(cap);

  const topLight = new THREE.Mesh(t.geo(new THREE.CylinderGeometry(0.085, 0.11, 0.14, 10)), pal.amber);
  topLight.position.y = 3.04;
  group.add(topLight);

  return group;
}
