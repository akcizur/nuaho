import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  age: number;
  life: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  gravity: number;
}

const POOL_SIZE = 56;
const _mat = new THREE.Matrix4();
const _hiddenMat = new THREE.Matrix4().compose(
  new THREE.Vector3(0, -10, 0),
  new THREE.Quaternion(),
  new THREE.Vector3(0, 0, 0)
);
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly slots: ParticleSlot[] = [];
  private cursor = 0;
  private activeCount = 0;

  constructor() {
    this.geometry = new THREE.IcosahedronGeometry(0.065, 0);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, POOL_SIZE);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < POOL_SIZE; i++) {
      this.slots.push({
        active: false,
        age: 0,
        life: 0.4,
        px: 0,
        py: -10,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        gravity: 4,
      });
      this.mesh.setMatrixAt(i, _hiddenMat);
      _color.setHex(0xe2e8f0);
      this.mesh.setColorAt(i, _color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    hexColor: number,
    speed = 2.0,
    life = 0.45,
    size = 1.0,
    gravity = 5.5
  ): void {
    _color.setHex(hexColor);
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % POOL_SIZE;
      const slot = this.slots[idx];
      if (!slot.active) this.activeCount += 1;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.75);
      slot.active = true;
      slot.age = 0;
      slot.life = life * (0.75 + Math.random() * 0.5);
      slot.px = x + (Math.random() - 0.5) * 0.14;
      slot.py = y + Math.random() * 0.08;
      slot.pz = z + (Math.random() - 0.5) * 0.14;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = speed * (0.45 + Math.random() * 0.7);
      slot.vz = Math.sin(angle) * spd;
      slot.size = size * (0.7 + Math.random() * 0.65);
      slot.gravity = gravity;
      this.mesh.setColorAt(idx, _color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number): void {
    if (this.activeCount === 0) return;
    let dirty = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      dirty = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.activeCount -= 1;
        this.mesh.setMatrixAt(i, _hiddenMat);
        continue;
      }
      s.vy -= s.gravity * dt;
      s.px += s.vx * dt;
      s.py += s.vy * dt;
      s.pz += s.vz * dt;
      if (s.py < 0.02) {
        s.py = 0.02;
        s.vy *= -0.25;
        s.vx *= 0.65;
        s.vz *= 0.65;
      }
      const sc = s.size * (1 - s.age / s.life);
      _pos.set(s.px, s.py, s.pz);
      _scale.set(sc, sc, sc);
      _mat.compose(_pos, _quat, _scale);
      this.mesh.setMatrixAt(i, _mat);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
