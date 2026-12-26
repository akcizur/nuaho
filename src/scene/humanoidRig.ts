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
 * Athletic 7.5-head articulated humanoid mannequin inspired by Mixamo Y-Bot
 * and Unity Robot Kyle. Sculpted with tapered CapsuleGeometry & LatheGeometry
 * profiles, functional clavicles, brushed titanium ball joints, matte graphite
 * armor shells, and directional amber alignment accents.
 *
 * Right-handed local convention: +X right, +Y up, -Z forward.
 * Foot sole rests exactly at y = 0.000m when hips.position.y === baseHipsY (0.96m).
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

  // PBR palette with clear roughness/metalness contrast between adjacent parts
  const primaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x24303e, // Deep slate graphite shell
      roughness: 0.68,
      metalness: 0.14,
    })
  );
  const secondaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x415166, // Satin cool slate plates
      roughness: 0.54,
      metalness: 0.24,
    })
  );
  const jointMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1, // Brushed titanium joints
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706, // Studio amber directional alignment
      roughness: 0.32,
      metalness: 0.32,
      emissive: 0x803f03,
      emissiveIntensity: 0.24,
    })
  );
  const visorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      roughness: 0.12,
      metalness: 0.72,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  const cast = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Exact vertical stack to ground:
  // hips (0.96) + hip.y (-0.04) + knee.y (-0.435) + foot.y (-0.425) + soleBottom (-0.060) = 0.000
  const baseHipsY = 0.96;
  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.set(0, baseHipsY, 0);
  root.add(hips);

  // Sculpted pelvis using beveled profile (rounded hips look organic like Y-Bot)
  const pelvisGeo = trackGeo(new THREE.CapsuleGeometry(0.115, 0.12, 8, 16));
  pelvisGeo.rotateZ(Math.PI / 2);
  const pelvis = cast(new THREE.Mesh(pelvisGeo, primaryMat));
  pelvis.scale.set(1.0, 0.86, 0.84);
  hips.add(pelvis);

  const belt = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.145, 0.135, 0.048, 18)), secondaryMat));
  belt.position.set(0, 0.068, 0);
  belt.scale.set(1.08, 1, 0.76);
  hips.add(belt);

  const beltFront = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.036, 0.025)), accentMat));
  beltFront.position.set(0, 0.068, -0.112);
  hips.add(beltFront);

  // Spine (Lumbar)
  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.1, 0);
  hips.add(spine);

  const abdomen = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.125, 0.115, 0.17, 16)), secondaryMat));
  abdomen.position.set(0, 0.085, 0);
  abdomen.scale.set(1.06, 1, 0.75);
  spine.add(abdomen);

  // Ribcage / Chest (Sculpted athletic V-taper via LatheGeometry)
  const chest = new THREE.Group();
  chest.name = 'Chest';
  chest.position.set(0, 0.18, 0);
  spine.add(chest);

  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.122, 0.01),
    new THREE.Vector2(0.142, 0.09),
    new THREE.Vector2(0.172, 0.21),
    new THREE.Vector2(0.16, 0.285),
    new THREE.Vector2(0.085, 0.305),
    new THREE.Vector2(0.01, 0.308),
  ];
  const torsoLathe = trackGeo(new THREE.LatheGeometry(torsoPts, 20));
  const torso = cast(new THREE.Mesh(torsoLathe, primaryMat));
  torso.scale.set(1.16, 1.0, 0.68);
  chest.add(torso);

  // Sculpted pectoral armor plates (forward -Z)
  const pecGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.11, 0.048));
  const pecL = cast(new THREE.Mesh(pecGeo, secondaryMat));
  pecL.position.set(-0.078, 0.205, -0.105);
  pecL.rotation.set(-0.12, 0.16, 0);
  chest.add(pecL);

  const pecR = cast(new THREE.Mesh(pecGeo, secondaryMat));
  pecR.position.set(0.078, 0.205, -0.105);
  pecR.rotation.set(-0.12, -0.16, 0);
  chest.add(pecR);

  // Forward amber sternum line
  const sternum = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.15, 0.022)), accentMat));
  sternum.position.set(0, 0.175, -0.125);
  chest.add(sternum);

  // Sleek spinal dorsal core on back (+Z)
  const dorsalPack = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.22, 0.068)), secondaryMat));
  dorsalPack.position.set(0, 0.165, 0.112);
  chest.add(dorsalPack);

  const spineFin = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.18, 0.025)), jointMat));
  spineFin.position.set(0, 0.165, 0.148);
  chest.add(spineFin);

  // Neck & Head
  const neck = new THREE.Group();
  neck.name = 'Neck';
  neck.position.set(0, 0.305, 0);
  chest.add(neck);

  const neckCyl = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.068, 0.105, 14)), jointMat));
  neckCyl.position.set(0, 0.045, 0);
  neck.add(neckCyl);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.095, 0);
  neck.add(head);

  const craniumPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.068, 0.018),
    new THREE.Vector2(0.088, 0.07),
    new THREE.Vector2(0.098, 0.135),
    new THREE.Vector2(0.088, 0.195),
    new THREE.Vector2(0.055, 0.228),
    new THREE.Vector2(0.01, 0.236),
  ];
  const headMesh = cast(new THREE.Mesh(trackGeo(new THREE.LatheGeometry(craniumPts, 20)), primaryMat));
  headMesh.scale.set(0.95, 1.0, 1.08);
  head.add(headMesh);

  // Curved visor wrap pointing cleanly forward (-Z)
  const visor = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.156, 0.058, 0.065)), visorMat));
  visor.position.set(0, 0.125, -0.078);
  head.add(visor);

  const visorStrip = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.128, 0.014, 0.018)), accentMat));
  visorStrip.position.set(0, 0.125, -0.112);
  head.add(visorStrip);

  const headCrest = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.026, 0.14)), jointMat));
  headCrest.position.set(0, 0.225, 0.0);
  head.add(headCrest);

  // Carry socket forward of chest (-Z) for Pick Up crate interaction
  const carrySocket = new THREE.Group();
  carrySocket.name = 'CarrySocket';
  carrySocket.position.set(0, 0.05, -0.44);
  chest.add(carrySocket);

  // Functional Clavicles + Articulated Arms
  const buildArm = (side: -1 | 1) => {
    const label = side < 0 ? 'L' : 'R';

    const clavicle = new THREE.Group();
    clavicle.name = `Clavicle_${label}`;
    clavicle.position.set(side * 0.068, 0.265, 0);
    chest.add(clavicle);

    const clavBar = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.13, 10)), jointMat));
    clavBar.rotation.z = Math.PI / 2;
    clavBar.position.set(side * 0.072, 0, 0);
    clavicle.add(clavBar);

    const shoulder = new THREE.Group();
    shoulder.name = `Shoulder_${label}`;
    shoulder.position.set(side * 0.148, -0.015, 0);
    clavicle.add(shoulder);

    const deltoidBall = cast(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 14, 12)), jointMat));
    shoulder.add(deltoidBall);

    const pauldron = cast(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.078, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), secondaryMat));
    pauldron.position.set(side * 0.012, 0.012, 0);
    pauldron.rotation.z = -side * 0.45;
    shoulder.add(pauldron);

    const upperArm = cast(new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.045, 0.205, 6, 12)), primaryMat));
    upperArm.position.set(0, -0.145, 0);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.name = `Elbow_${label}`;
    elbow.position.set(0, -0.285, 0);
    shoulder.add(elbow);

    const elbowBall = cast(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.043, 12, 10)), jointMat));
    elbow.add(elbowBall);

    const forearm = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.044, 0.036, 0.235, 12)), secondaryMat));
    forearm.position.set(0, -0.128, 0);
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.name = `Hand_${label}`;
    hand.position.set(0, -0.255, 0);
    elbow.add(hand);

    const wrist = cast(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.031, 10, 8)), jointMat));
    hand.add(wrist);

    const palm = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.066, 0.088, 0.04)), primaryMat));
    palm.position.set(0, -0.045, 0);
    hand.add(palm);

    const knuckle = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.02, 0.044)), accentMat));
    knuckle.position.set(0, -0.02, -0.004);
    hand.add(knuckle);

    return { clavicle, shoulder, elbow, hand };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Articulated Athletic Legs (exact total = 0.96m)
  const buildLeg = (side: -1 | 1) => {
    const label = side < 0 ? 'L' : 'R';
    const hip = new THREE.Group();
    hip.name = `Hip_${label}`;
    hip.position.set(side * 0.115, -0.04, 0);
    hips.add(hip);

    const hipBall = cast(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 14, 12)), jointMat));
    hip.add(hipBall);

    // Tapered thigh bridging hip ball to knee ball cleanly
    const thigh = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.056, 0.405, 14)), primaryMat));
    thigh.position.set(0, -0.218, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.name = `Knee_${label}`;
    knee.position.set(0, -0.435, 0);
    hip.add(knee);

    const kneeBall = cast(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.054, 12, 10)), jointMat));
    knee.add(kneeBall);

    // Kneecap pointing strictly forward (-Z) for crystal-clear bend inspection
    const patella = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.078, 0.09, 0.036)), secondaryMat));
    patella.position.set(0, -0.005, -0.045);
    knee.add(patella);

    // Sculpted calf taper bridging knee ball to ankle ball seamlessly
    const calfPts = [
      new THREE.Vector2(0.041, -0.425),
      new THREE.Vector2(0.046, -0.32),
      new THREE.Vector2(0.059, -0.17),
      new THREE.Vector2(0.062, -0.09),
      new THREE.Vector2(0.052, -0.025),
      new THREE.Vector2(0.048, 0.0),
    ];
    const calf = cast(new THREE.Mesh(trackGeo(new THREE.LatheGeometry(calfPts, 14)), secondaryMat));
    calf.scale.set(0.95, 1.0, 1.08);
    knee.add(calf);

    const shinStrip = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.17, 0.02)), accentMat));
    shinStrip.position.set(0, -0.18, -0.056);
    knee.add(shinStrip);

    const foot = new THREE.Group();
    foot.name = `Foot_${label}`;
    foot.position.set(0, -0.425, 0);
    knee.add(foot);

    const ankleBall = cast(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.04, 10, 8)), jointMat));
    foot.add(ankleBall);

    // Sculpted heel + forefoot boot pointing forward (-Z), sole bottom exactly at y = -0.060
    const heel = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.096, 0.054, 0.11)), primaryMat));
    heel.position.set(0, -0.026, 0.012);
    foot.add(heel);

    const toe = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.102, 0.044, 0.128)), secondaryMat));
    toe.position.set(0, -0.032, -0.098);
    foot.add(toe);

    const toeCap = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.098, 0.018, 0.024)), accentMat));
    toeCap.position.set(0, -0.03, -0.156);
    foot.add(toeCap);

    const sole = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.106, 0.016, 0.236)), jointMat));
    sole.position.set(0, -0.052, -0.048);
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
