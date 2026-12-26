import * as THREE from 'three';

export interface HumanoidRig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  clavicleL: THREE.Group;
  clavicleR: THREE.Group;
  shoulderL: THREE.Group;
  elbowL: THREE.Group;
  handL: THREE.Group;
  shoulderR: THREE.Group;
  elbowR: THREE.Group;
  handR: THREE.Group;
  hipL: THREE.Group;
  kneeL: THREE.Group;
  footL: THREE.Group;
  hipR: THREE.Group;
  kneeR: THREE.Group;
  footR: THREE.Group;
  carrySocket: THREE.Group;
  baseHipsY: number;
  materials: THREE.Material[];
  geometries: THREE.BufferGeometry[];
}

/**
 * Original 100% procedurally sculpted realistic-proportion human character (~1.78m, 7.5 heads).
 * Warm natural skin tone face/neck/ears/forearms/hands, sculpted dark-brown hair & facial features,
 * fitted slate-blue athletic jacket with stand collar & rolled sleeves, tailored charcoal trousers
 * with brown leather belt & steel buckle, and athletic sneakers seated strictly at y = 0.000m.
 *
 * Right-handed local convention: +X right, +Y up, -Z forward.
 * Shares L/R limb geometries and uses MeshStandardMaterial exclusively.
 */
export function createHumanoidRig(): HumanoidRig {
  const root = new THREE.Group();
  root.name = 'HumanoidCharacter';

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

  // Warm natural skin (face, neck, ears, forearms, hands)
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2b18d,
      roughness: 0.64,
      metalness: 0.02,
    })
  );
  // Sculpted dark-brown hair & eyebrows
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f2118,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  // Eye sclera & iris
  const scleraMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.35,
      metalness: 0.02,
    })
  );
  const irisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.22,
      metalness: 0.08,
    })
  );
  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2806d,
      roughness: 0.68,
      metalness: 0.01,
    })
  );

  // Fitted athletic jacket / henley (slate-steel blue pops clearly against dark basalt floor)
  const jacketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b6991,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const jacketTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x223b54,
      roughness: 0.74,
      metalness: 0.08,
    })
  );
  // Crisp off-white undershirt visible at collar
  const undershirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  // Subtle warm sand shoulder/chest accent
  const sandAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9a06b,
      roughness: 0.65,
      metalness: 0.06,
    })
  );

  // Tailored charcoal-slate trousers
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f3845,
      roughness: 0.86,
      metalness: 0.03,
    })
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3a21,
      roughness: 0.52,
      metalness: 0.08,
    })
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.86,
    })
  );

  // Athletic sneakers (crisp readable silhouette from all 4 iso angles)
  const shoeUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe5e9f0,
      roughness: 0.72,
      metalness: 0.04,
    })
  );
  const shoeAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.68,
      metalness: 0.08,
    })
  );
  const shoeSoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.84,
      metalness: 0.02,
    })
  );

  const cast = (mesh: THREE.Mesh, shadow = true) => {
    if (shadow) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    return mesh;
  };

  // Exact vertical stack to ground:
  // hips (0.96) + hip.y (-0.04) + knee.y (-0.435) + foot.y (-0.425) + soleBottom (-0.060) = 0.000
  const baseHipsY = 0.96;
  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.set(0, baseHipsY, 0);
  root.add(hips);

  // Pelvis / tailored trousers seat
  const pelvisGeo = trackGeo(new THREE.CapsuleGeometry(0.112, 0.118, 5, 12));
  pelvisGeo.rotateZ(Math.PI / 2);
  const pelvis = cast(new THREE.Mesh(pelvisGeo, pantsMat));
  pelvis.scale.set(1.02, 0.88, 0.86);
  hips.add(pelvis);

  // Leather belt & steel buckle
  const belt = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.144, 0.138, 0.046, 14)), leatherMat), false);
  belt.position.set(0, 0.066, 0);
  belt.scale.set(1.08, 1, 0.78);
  hips.add(belt);

  const buckle = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.038, 0.022)), metalMat), false);
  buckle.position.set(0, 0.066, -0.114);
  hips.add(buckle);

  // Spine (waist / lower jacket)
  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.1, 0);
  hips.add(spine);

  const waistPts = [
    new THREE.Vector2(0.132, -0.015),
    new THREE.Vector2(0.128, 0.04),
    new THREE.Vector2(0.122, 0.115),
    new THREE.Vector2(0.128, 0.18),
  ];
  const abdomen = cast(new THREE.Mesh(trackGeo(new THREE.LatheGeometry(waistPts, 14)), jacketMat));
  abdomen.scale.set(1.08, 1, 0.78);
  spine.add(abdomen);

  // Lower jacket hem trim
  const hem = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.136, 0.138, 0.026, 14)), jacketTrimMat), false);
  hem.position.set(0, -0.008, 0);
  hem.scale.set(1.08, 1, 0.78);
  spine.add(hem);

  // Chest (natural athletic torso proportions)
  const chest = new THREE.Group();
  chest.name = 'Chest';
  chest.position.set(0, 0.175, 0);
  spine.add(chest);

  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.126, 0.008),
    new THREE.Vector2(0.144, 0.095),
    new THREE.Vector2(0.168, 0.21),
    new THREE.Vector2(0.156, 0.285),
    new THREE.Vector2(0.088, 0.308),
    new THREE.Vector2(0.01, 0.312),
  ];
  const torso = cast(new THREE.Mesh(trackGeo(new THREE.LatheGeometry(torsoPts, 16)), jacketMat));
  torso.scale.set(1.16, 1.0, 0.72);
  chest.add(torso);

  // Crisp center zipper placket & collar opening
  const placket = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.3, 0.016)), jacketTrimMat), false);
  placket.position.set(0, 0.15, -0.118);
  chest.add(placket);

  const zipper = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.007, 0.28, 0.018)), metalMat), false);
  zipper.position.set(0, 0.145, -0.122);
  chest.add(zipper);

  // Undershirt V-neck peek
  const shirtNeck = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.04, 12)), undershirtMat), false);
  shirtNeck.position.set(0, 0.295, -0.012);
  chest.add(shirtNeck);

  // Stand jacket collar
  const collar = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.082, 0.092, 0.056, 14, 1, true)), jacketTrimMat), false);
  collar.position.set(0, 0.302, 0.004);
  chest.add(collar);

  // Subtle shoulder yoke stripe & chest pocket flap for crisp figure read
  const pocket = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.016, 0.018)), sandAccentMat), false);
  pocket.position.set(-0.078, 0.205, -0.112);
  pocket.rotation.y = 0.18;
  chest.add(pocket);

  const backYoke = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.29, 0.02, 0.018)), jacketTrimMat), false);
  backYoke.position.set(0, 0.235, 0.118);
  chest.add(backYoke);

  // Neck & sculpted human head
  const neck = new THREE.Group();
  neck.name = 'Neck';
  neck.position.set(0, 0.305, 0);
  chest.add(neck);

  const neckCyl = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.062, 0.105, 12)), skinMat), false);
  neckCyl.position.set(0, 0.048, -0.004);
  neck.add(neckCyl);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.095, 0);
  neck.add(head);

  // Anatomically tapered human head profile (chin -> jaw -> cheeks -> forehead -> crown)
  const craniumPts = [
    new THREE.Vector2(0.01, -0.004),
    new THREE.Vector2(0.042, 0.006),
    new THREE.Vector2(0.072, 0.042),
    new THREE.Vector2(0.088, 0.095),
    new THREE.Vector2(0.094, 0.145),
    new THREE.Vector2(0.088, 0.196),
    new THREE.Vector2(0.062, 0.232),
    new THREE.Vector2(0.01, 0.242),
  ];
  const headMesh = cast(new THREE.Mesh(trackGeo(new THREE.LatheGeometry(craniumPts, 16)), skinMat));
  headMesh.scale.set(0.92, 1.0, 1.06);
  head.add(headMesh);

  // Sculpted nose bridge & tip
  const nose = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.044, 0.032)), skinMat), false);
  nose.position.set(0, 0.104, -0.096);
  nose.rotation.x = 0.26;
  head.add(nose);

  // Subtle ears
  const earGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 8));
  const earL = cast(new THREE.Mesh(earGeo, skinMat), false);
  earL.position.set(-0.086, 0.116, -0.006);
  earL.scale.set(0.55, 1.18, 0.85);
  head.add(earL);

  const earR = cast(new THREE.Mesh(earGeo, skinMat), false);
  earR.position.set(0.086, 0.116, -0.006);
  earR.scale.set(0.55, 1.18, 0.85);
  head.add(earR);

  // Eyes (sclera + iris) & eyebrows
  const eyeWhiteGeo = trackGeo(new THREE.SphereGeometry(0.013, 8, 8));
  const irisGeo = trackGeo(new THREE.SphereGeometry(0.0075, 8, 8));
  const browGeo = trackGeo(new THREE.BoxGeometry(0.034, 0.009, 0.014));
  for (const sx of [-1, 1] as const) {
    const ew = cast(new THREE.Mesh(eyeWhiteGeo, scleraMat), false);
    ew.position.set(sx * 0.031, 0.126, -0.085);
    head.add(ew);

    const ir = cast(new THREE.Mesh(irisGeo, irisMat), false);
    ir.position.set(sx * 0.031, 0.126, -0.094);
    head.add(ir);

    const br = cast(new THREE.Mesh(browGeo, hairMat), false);
    br.position.set(sx * 0.032, 0.146, -0.088);
    br.rotation.z = -sx * 0.08;
    head.add(br);
  }

  // Subtle natural lips
  const mouth = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.009, 0.012)), lipMat), false);
  mouth.position.set(0, 0.068, -0.086);
  head.add(mouth);

  // Sculpted dark-brown hair (crown cap + swept front fringe + tapered back nape + sideburns)
  const hairCap = cast(
    new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.098, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54)),
      hairMat
    )
  );
  hairCap.position.set(0, 0.148, 0.006);
  hairCap.scale.set(0.95, 1.0, 1.08);
  head.add(hairCap);

  const hairBack = cast(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.091, 12, 10)), hairMat));
  hairBack.position.set(0, 0.132, 0.034);
  hairBack.scale.set(0.96, 1.06, 0.82);
  head.add(hairBack);

  const hairFringe = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.118, 0.034, 0.056)), hairMat), false);
  hairFringe.position.set(0.008, 0.194, -0.072);
  hairFringe.rotation.set(0.28, -0.08, -0.14);
  head.add(hairFringe);

  const sideburnGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.052, 0.036));
  const sbL = cast(new THREE.Mesh(sideburnGeo, hairMat), false);
  sbL.position.set(-0.08, 0.14, -0.012);
  head.add(sbL);
  const sbR = cast(new THREE.Mesh(sideburnGeo, hairMat), false);
  sbR.position.set(0.08, 0.14, -0.012);
  head.add(sbR);

  // Carry socket forward of chest (-Z) for Pick Up crate interaction
  const carrySocket = new THREE.Group();
  carrySocket.name = 'CarrySocket';
  carrySocket.position.set(0, 0.04, -0.44);
  chest.add(carrySocket);

  // Shared Arm geometries (rolled jacket sleeves + natural skin forearms & hands)
  const shoulderCapGeo = trackGeo(new THREE.SphereGeometry(0.064, 12, 10));
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.047, 0.2, 5, 10));
  const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.053, 0.051, 0.042, 10));
  const elbowBallGeo = trackGeo(new THREE.SphereGeometry(0.042, 10, 8));
  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.041, 0.032, 0.225, 10));
  const watchBandGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.022, 10));
  const wristGeo = trackGeo(new THREE.SphereGeometry(0.029, 8, 8));
  const palmGeo = trackGeo(new THREE.BoxGeometry(0.062, 0.072, 0.032));
  const fingersGeo = trackGeo(new THREE.BoxGeometry(0.058, 0.04, 0.028));
  const thumbGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.038, 0.02));

  const buildArm = (side: -1 | 1) => {
    const label = side < 0 ? 'L' : 'R';

    const clavicle = new THREE.Group();
    clavicle.name = `Clavicle_${label}`;
    clavicle.position.set(side * 0.064, 0.26, 0);
    chest.add(clavicle);

    const shoulder = new THREE.Group();
    shoulder.name = `Shoulder_${label}`;
    shoulder.position.set(side * 0.144, -0.012, 0);
    clavicle.add(shoulder);

    shoulder.add(cast(new THREE.Mesh(shoulderCapGeo, jacketMat), false));

    const upperArm = cast(new THREE.Mesh(upperArmGeo, jacketMat));
    upperArm.position.set(0, -0.138, 0);
    shoulder.add(upperArm);

    // Rolled sleeve cuff just above elbow
    const cuff = cast(new THREE.Mesh(cuffGeo, jacketTrimMat), false);
    cuff.position.set(0, -0.258, 0);
    shoulder.add(cuff);

    const elbow = new THREE.Group();
    elbow.name = `Elbow_${label}`;
    elbow.position.set(0, -0.285, 0);
    shoulder.add(elbow);

    elbow.add(cast(new THREE.Mesh(elbowBallGeo, skinMat), false));

    const forearm = cast(new THREE.Mesh(forearmGeo, skinMat));
    forearm.position.set(0, -0.125, 0);
    elbow.add(forearm);

    // Subtle wristwatch on left wrist for human detail
    if (side < 0) {
      const watch = cast(new THREE.Mesh(watchBandGeo, leatherMat), false);
      watch.position.set(0, -0.215, 0);
      elbow.add(watch);
    }

    const hand = new THREE.Group();
    hand.name = `Hand_${label}`;
    hand.position.set(0, -0.252, 0);
    elbow.add(hand);

    hand.add(cast(new THREE.Mesh(wristGeo, skinMat), false));

    const palm = cast(new THREE.Mesh(palmGeo, skinMat), false);
    palm.position.set(0, -0.036, 0);
    hand.add(palm);

    const fingers = cast(new THREE.Mesh(fingersGeo, skinMat), false);
    fingers.position.set(0, -0.082, -0.005);
    fingers.rotation.x = 0.22;
    hand.add(fingers);

    const thumb = cast(new THREE.Mesh(thumbGeo, skinMat), false);
    thumb.position.set(-side * 0.034, -0.036, -0.012);
    thumb.rotation.z = side * 0.32;
    hand.add(thumb);

    return { clavicle, shoulder, elbow, hand };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Shared Leg geometries (tailored chinos + sculpted athletic sneakers)
  const hipBallGeo = trackGeo(new THREE.SphereGeometry(0.072, 10, 8));
  const thighPts = [
    new THREE.Vector2(0.056, -0.425),
    new THREE.Vector2(0.064, -0.28),
    new THREE.Vector2(0.076, -0.12),
    new THREE.Vector2(0.078, 0.0),
  ];
  const thighGeo = trackGeo(new THREE.LatheGeometry(thighPts, 12));
  const kneeBallGeo = trackGeo(new THREE.SphereGeometry(0.055, 10, 8));
  const calfPts = [
    new THREE.Vector2(0.044, -0.405),
    new THREE.Vector2(0.049, -0.3),
    new THREE.Vector2(0.061, -0.165),
    new THREE.Vector2(0.062, -0.08),
    new THREE.Vector2(0.054, 0.0),
  ];
  const calfGeo = trackGeo(new THREE.LatheGeometry(calfPts, 12));
  const sockGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.041, 0.046, 10));
  const ankleBallGeo = trackGeo(new THREE.SphereGeometry(0.04, 8, 6));
  const heelGeo = trackGeo(new THREE.BoxGeometry(0.094, 0.052, 0.112));
  const toeGeo = trackGeo(new THREE.BoxGeometry(0.098, 0.04, 0.126));
  const stripeGeo = trackGeo(new THREE.BoxGeometry(0.102, 0.018, 0.09));
  const heelTabGeo = trackGeo(new THREE.BoxGeometry(0.072, 0.022, 0.024));
  const soleGeo = trackGeo(new THREE.BoxGeometry(0.106, 0.018, 0.238));

  const buildLeg = (side: -1 | 1) => {
    const label = side < 0 ? 'L' : 'R';
    const hip = new THREE.Group();
    hip.name = `Hip_${label}`;
    hip.position.set(side * 0.108, -0.04, 0);
    hips.add(hip);

    hip.add(cast(new THREE.Mesh(hipBallGeo, pantsMat), false));

    const thigh = cast(new THREE.Mesh(thighGeo, pantsMat));
    thigh.scale.set(0.98, 1.0, 1.05);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.name = `Knee_${label}`;
    knee.position.set(0, -0.435, 0);
    hip.add(knee);

    knee.add(cast(new THREE.Mesh(kneeBallGeo, pantsMat), false));

    const calf = cast(new THREE.Mesh(calfGeo, pantsMat));
    calf.scale.set(0.96, 1.0, 1.06);
    knee.add(calf);

    const sock = cast(new THREE.Mesh(sockGeo, undershirtMat), false);
    sock.position.set(0, -0.415, 0);
    knee.add(sock);

    const foot = new THREE.Group();
    foot.name = `Foot_${label}`;
    foot.position.set(0, -0.425, 0);
    knee.add(foot);

    foot.add(cast(new THREE.Mesh(ankleBallGeo, shoeUpperMat), false));

    const heel = cast(new THREE.Mesh(heelGeo, shoeUpperMat));
    heel.position.set(0, -0.025, 0.012);
    foot.add(heel);

    const toe = cast(new THREE.Mesh(toeGeo, shoeUpperMat));
    toe.position.set(0, -0.031, -0.098);
    foot.add(toe);

    const sideStripe = cast(new THREE.Mesh(stripeGeo, shoeAccentMat), false);
    sideStripe.position.set(0, -0.028, -0.04);
    foot.add(sideStripe);

    const heelTab = cast(new THREE.Mesh(heelTabGeo, sandAccentMat), false);
    heelTab.position.set(0, -0.012, 0.064);
    foot.add(heelTab);

    // Exact bottom of sole: -0.051 - 0.018 / 2 = -0.060m => world Y = 0.000m when hips.y = 0.96m!
    const sole = cast(new THREE.Mesh(soleGeo, shoeSoleMat), false);
    sole.position.set(0, -0.051, -0.048);
    foot.add(sole);

    return { hip, knee, foot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    hips,
    spine,
    chest,
    neck,
    head,
    clavicleL: leftArm.clavicle,
    clavicleR: rightArm.clavicle,
    shoulderL: leftArm.shoulder,
    elbowL: leftArm.elbow,
    handL: leftArm.hand,
    shoulderR: rightArm.shoulder,
    elbowR: rightArm.elbow,
    handR: rightArm.hand,
    hipL: leftLeg.hip,
    kneeL: leftLeg.knee,
    footL: leftLeg.foot,
    hipR: rightLeg.hip,
    kneeR: rightLeg.knee,
    footR: rightLeg.foot,
    carrySocket,
    baseHipsY,
    materials,
    geometries,
  };
}
