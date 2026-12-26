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
 * High-contrast pearl-titanium & carbon athletic 7.5-head humanoid prototype.
 * Designed to pop cleanly against the twilight-slate industrial proving ground
 * from all 4 isometric camera angles while sharing L/R limb geometries and using
 * MeshStandardMaterial exclusively (zero physical-shader clearcoat overhead).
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

  // Pearl-titanium outer armor shells (reads crisply against dark slate floor)
  const armorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.38,
      metalness: 0.24,
    })
  );
  // Carbon graphite inner frame / tactical undersuit
  const carbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.62,
      metalness: 0.34,
    })
  );
  // Brushed gunmetal mechanical joint bearings
  const jointMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.22,
      metalness: 0.9,
    })
  );
  // High-vis amber tactical accents
  const amberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.32,
      metalness: 0.28,
      emissive: 0xb45309,
      emissiveIntensity: 0.42,
    })
  );
  // Glossy dark visor bezel
  const visorBezelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x09111d,
      roughness: 0.12,
      metalness: 0.88,
    })
  );
  // Glowing cyan optical visor & dorsal telemetry spine
  const opticCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.2,
      metalness: 0.1,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
    })
  );

  // Only primary structural body segments cast/receive shadows (skips tiny accent strips)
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

  const pelvisGeo = trackGeo(new THREE.CapsuleGeometry(0.115, 0.12, 4, 10));
  pelvisGeo.rotateZ(Math.PI / 2);
  const pelvis = cast(new THREE.Mesh(pelvisGeo, carbonMat));
  pelvis.scale.set(1.0, 0.86, 0.84);
  hips.add(pelvis);

  const belt = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.145, 0.135, 0.05, 12)), armorMat), false);
  belt.position.set(0, 0.068, 0);
  belt.scale.set(1.08, 1, 0.76);
  hips.add(belt);

  const beltFront = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.038, 0.028)), amberMat), false);
  beltFront.position.set(0, 0.068, -0.114);
  hips.add(beltFront);

  // Spine (Lumbar)
  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.1, 0);
  hips.add(spine);

  const abdomen = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.124, 0.114, 0.172, 12)), carbonMat));
  abdomen.position.set(0, 0.085, 0);
  abdomen.scale.set(1.06, 1, 0.75);
  spine.add(abdomen);

  // Subtle ribbed side plates on abdomen
  const abPlateGeo = trackGeo(new THREE.BoxGeometry(0.048, 0.1, 0.032));
  const abPlateL = cast(new THREE.Mesh(abPlateGeo, armorMat), false);
  abPlateL.position.set(-0.085, 0.095, -0.072);
  abPlateL.rotation.y = 0.42;
  spine.add(abPlateL);
  const abPlateR = cast(new THREE.Mesh(abPlateGeo, armorMat), false);
  abPlateR.position.set(0.085, 0.095, -0.072);
  abPlateR.rotation.y = -0.42;
  spine.add(abPlateR);

  // Ribcage / Chest (athletic V-taper)
  const chest = new THREE.Group();
  chest.name = 'Chest';
  chest.position.set(0, 0.18, 0);
  spine.add(chest);

  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.122, 0.01),
    new THREE.Vector2(0.142, 0.09),
    new THREE.Vector2(0.174, 0.21),
    new THREE.Vector2(0.162, 0.285),
    new THREE.Vector2(0.086, 0.305),
    new THREE.Vector2(0.01, 0.308),
  ];
  const torso = cast(new THREE.Mesh(trackGeo(new THREE.LatheGeometry(torsoPts, 14)), armorMat));
  torso.scale.set(1.16, 1.0, 0.69);
  chest.add(torso);

  const pecGeo = trackGeo(new THREE.BoxGeometry(0.142, 0.112, 0.048));
  const pecL = cast(new THREE.Mesh(pecGeo, carbonMat), false);
  pecL.position.set(-0.078, 0.205, -0.105);
  pecL.rotation.set(-0.12, 0.16, 0);
  chest.add(pecL);

  const pecR = cast(new THREE.Mesh(pecGeo, carbonMat), false);
  pecR.position.set(0.078, 0.205, -0.105);
  pecR.rotation.set(-0.12, -0.16, 0);
  chest.add(pecR);

  const sternum = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.155, 0.024)), amberMat), false);
  sternum.position.set(0, 0.175, -0.128);
  chest.add(sternum);

  const chestCore = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.022, 0.016)), opticCyanMat), false);
  chestCore.position.set(0, 0.218, -0.136);
  chest.add(chestCore);

  const dorsalPack = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.175, 0.225, 0.072)), carbonMat));
  dorsalPack.position.set(0, 0.165, 0.114);
  chest.add(dorsalPack);

  const spineFin = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.19, 0.024)), jointMat), false);
  spineFin.position.set(0, 0.165, 0.149);
  chest.add(spineFin);

  const spineLight = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.16, 0.014)), opticCyanMat), false);
  spineLight.position.set(0, 0.165, 0.16);
  chest.add(spineLight);

  // Neck & Head
  const neck = new THREE.Group();
  neck.name = 'Neck';
  neck.position.set(0, 0.305, 0);
  chest.add(neck);

  const neckCyl = cast(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.068, 0.105, 10)), jointMat), false);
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
    new THREE.Vector2(0.099, 0.135),
    new THREE.Vector2(0.089, 0.195),
    new THREE.Vector2(0.056, 0.228),
    new THREE.Vector2(0.01, 0.236),
  ];
  const headMesh = cast(new THREE.Mesh(trackGeo(new THREE.LatheGeometry(craniumPts, 14)), armorMat));
  headMesh.scale.set(0.95, 1.0, 1.08);
  head.add(headMesh);

  const visor = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.06, 0.068)), visorBezelMat), false);
  visor.position.set(0, 0.125, -0.078);
  head.add(visor);

  const visorOptic = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.134, 0.02, 0.018)), opticCyanMat), false);
  visorOptic.position.set(0, 0.125, -0.112);
  head.add(visorOptic);

  const headCrest = cast(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.026, 0.15)), carbonMat), false);
  headCrest.position.set(0, 0.226, 0.005);
  head.add(headCrest);

  const earPodGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 8));
  earPodGeo.rotateZ(Math.PI / 2);
  const earL = cast(new THREE.Mesh(earPodGeo, amberMat), false);
  earL.position.set(-0.094, 0.122, -0.01);
  head.add(earL);
  const earR = cast(new THREE.Mesh(earPodGeo, amberMat), false);
  earR.position.set(0.094, 0.122, -0.01);
  head.add(earR);

  // Carry socket forward of chest (-Z) for Pick Up crate interaction
  const carrySocket = new THREE.Group();
  carrySocket.name = 'CarrySocket';
  carrySocket.position.set(0, 0.05, -0.44);
  chest.add(carrySocket);

  // Shared Arm geometries (reused by both Left and Right arms)
  const clavBarGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.13, 8));
  clavBarGeo.rotateZ(Math.PI / 2);
  const deltoidBallGeo = trackGeo(new THREE.SphereGeometry(0.068, 10, 8));
  const pauldronGeo = trackGeo(new THREE.SphereGeometry(0.08, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.045, 0.205, 4, 8));
  const elbowBallGeo = trackGeo(new THREE.SphereGeometry(0.043, 8, 6));
  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.046, 0.036, 0.235, 8));
  const wristGeo = trackGeo(new THREE.SphereGeometry(0.031, 8, 6));
  const palmGeo = trackGeo(new THREE.BoxGeometry(0.066, 0.088, 0.04));
  const knuckleGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.022, 0.044));

  const buildArm = (side: -1 | 1) => {
    const label = side < 0 ? 'L' : 'R';

    const clavicle = new THREE.Group();
    clavicle.name = `Clavicle_${label}`;
    clavicle.position.set(side * 0.068, 0.265, 0);
    chest.add(clavicle);

    const clavBar = cast(new THREE.Mesh(clavBarGeo, jointMat), false);
    clavBar.position.set(side * 0.072, 0, 0);
    clavicle.add(clavBar);

    const shoulder = new THREE.Group();
    shoulder.name = `Shoulder_${label}`;
    shoulder.position.set(side * 0.148, -0.015, 0);
    clavicle.add(shoulder);

    shoulder.add(cast(new THREE.Mesh(deltoidBallGeo, jointMat), false));

    const pauldron = cast(new THREE.Mesh(pauldronGeo, armorMat), false);
    pauldron.position.set(side * 0.012, 0.012, 0);
    pauldron.rotation.z = -side * 0.45;
    shoulder.add(pauldron);

    const upperArm = cast(new THREE.Mesh(upperArmGeo, carbonMat));
    upperArm.position.set(0, -0.145, 0);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.name = `Elbow_${label}`;
    elbow.position.set(0, -0.285, 0);
    shoulder.add(elbow);

    elbow.add(cast(new THREE.Mesh(elbowBallGeo, jointMat), false));

    const forearm = cast(new THREE.Mesh(forearmGeo, armorMat));
    forearm.position.set(0, -0.128, 0);
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.name = `Hand_${label}`;
    hand.position.set(0, -0.255, 0);
    elbow.add(hand);

    hand.add(cast(new THREE.Mesh(wristGeo, jointMat), false));

    const palm = cast(new THREE.Mesh(palmGeo, carbonMat), false);
    palm.position.set(0, -0.045, 0);
    hand.add(palm);

    const knuckle = cast(new THREE.Mesh(knuckleGeo, amberMat), false);
    knuckle.position.set(0, -0.02, -0.004);
    hand.add(knuckle);

    return { clavicle, shoulder, elbow, hand };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Shared Leg geometries (reused by both Left and Right legs)
  const hipBallGeo = trackGeo(new THREE.SphereGeometry(0.072, 10, 8));
  const thighGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.056, 0.405, 10));
  const kneeBallGeo = trackGeo(new THREE.SphereGeometry(0.054, 8, 6));
  const patellaGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.092, 0.038));
  const calfPts = [
    new THREE.Vector2(0.041, -0.425),
    new THREE.Vector2(0.047, -0.32),
    new THREE.Vector2(0.06, -0.17),
    new THREE.Vector2(0.063, -0.09),
    new THREE.Vector2(0.052, -0.025),
    new THREE.Vector2(0.048, 0.0),
  ];
  const calfGeo = trackGeo(new THREE.LatheGeometry(calfPts, 10));
  const shinStripGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.175, 0.02));
  const ankleBallGeo = trackGeo(new THREE.SphereGeometry(0.04, 8, 6));
  const heelGeo = trackGeo(new THREE.BoxGeometry(0.096, 0.054, 0.11));
  const toeGeo = trackGeo(new THREE.BoxGeometry(0.102, 0.044, 0.128));
  const toeCapGeo = trackGeo(new THREE.BoxGeometry(0.098, 0.018, 0.024));
  const soleGeo = trackGeo(new THREE.BoxGeometry(0.106, 0.016, 0.236));

  const buildLeg = (side: -1 | 1) => {
    const label = side < 0 ? 'L' : 'R';
    const hip = new THREE.Group();
    hip.name = `Hip_${label}`;
    hip.position.set(side * 0.115, -0.04, 0);
    hips.add(hip);

    hip.add(cast(new THREE.Mesh(hipBallGeo, jointMat), false));

    const thigh = cast(new THREE.Mesh(thighGeo, armorMat));
    thigh.position.set(0, -0.218, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.name = `Knee_${label}`;
    knee.position.set(0, -0.435, 0);
    hip.add(knee);

    knee.add(cast(new THREE.Mesh(kneeBallGeo, jointMat), false));

    const patella = cast(new THREE.Mesh(patellaGeo, carbonMat), false);
    patella.position.set(0, -0.005, -0.046);
    knee.add(patella);

    const calf = cast(new THREE.Mesh(calfGeo, carbonMat));
    calf.scale.set(0.95, 1.0, 1.08);
    knee.add(calf);

    const shinStrip = cast(new THREE.Mesh(shinStripGeo, amberMat), false);
    shinStrip.position.set(0, -0.18, -0.057);
    knee.add(shinStrip);

    const foot = new THREE.Group();
    foot.name = `Foot_${label}`;
    foot.position.set(0, -0.425, 0);
    knee.add(foot);

    foot.add(cast(new THREE.Mesh(ankleBallGeo, jointMat), false));

    const heel = cast(new THREE.Mesh(heelGeo, armorMat));
    heel.position.set(0, -0.026, 0.012);
    foot.add(heel);

    const toe = cast(new THREE.Mesh(toeGeo, carbonMat));
    toe.position.set(0, -0.032, -0.098);
    foot.add(toe);

    const toeCap = cast(new THREE.Mesh(toeCapGeo, amberMat), false);
    toeCap.position.set(0, -0.03, -0.156);
    foot.add(toeCap);

    const sole = cast(new THREE.Mesh(soleGeo, jointMat), false);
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
