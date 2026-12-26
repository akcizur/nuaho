import * as THREE from 'three';

/**
 * Resolution-optimized procedural PBR textures for the Twilight Industrial
 * Motion-Capture Proving Ground (256/128/64, anisotropy <= 4, mipmapped).
 */
export function createStudioFloorTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const aniso = Math.min(4, Math.max(1, maxAnisotropy));
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  // Deep machined basalt concrete base
  ctx.fillStyle = '#252e3a';
  ctx.fillRect(0, 0, size, size);

  // Subtle tonal slab variation across 4 quadrants
  const quads: Array<[number, number, string]> = [
    [0, 0, 'rgba(255, 255, 255, 0.018)'],
    [size / 2, 0, 'rgba(0, 0, 0, 0.04)'],
    [0, size / 2, 'rgba(0, 0, 0, 0.03)'],
    [size / 2, size / 2, 'rgba(255, 255, 255, 0.012)'],
  ];
  for (let i = 0; i < quads.length; i++) {
    const [qx, qy, fill] = quads[i];
    ctx.fillStyle = fill;
    ctx.fillRect(qx, qy, size / 2, size / 2);
  }

  // Fine basalt aggregate speckle
  for (let i = 0; i < 900; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(148, 163, 184, 0.055)'
        : i % 2 === 0
          ? 'rgba(15, 23, 42, 0.14)'
          : 'rgba(226, 232, 240, 0.035)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Recessed minor sub-grid seams
  ctx.strokeStyle = 'rgba(10, 15, 24, 0.42)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const p = (size / 4) * i;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Subtle lit bevel next to center seams
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(size / 2 + 1.5, 0);
  ctx.lineTo(size / 2 + 1.5, size);
  ctx.moveTo(0, size / 2 + 1.5);
  ctx.lineTo(size, size / 2 + 1.5);
  ctx.stroke();

  // Major tile expansion joint border
  ctx.strokeStyle = 'rgba(6, 10, 18, 0.72)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, size, size);

  // Subtle inner hairline frame
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(2.5, 2.5, size - 5, size - 5);

  // Crisp amber mocap corner fiducial L-ticks
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, 0);
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 14);
  ctx.stroke();

  // Tiny cyan calibration dot at tile center
  ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.fillRect(size / 2 - 1.5, size / 2 - 1.5, 3, 3);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(24, 24);
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = aniso;

  // Matching satin-concrete roughness map so warm key & cyan rim catch subtle sheen
  const rSize = 128;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = rSize;
  roughCanvas.height = rSize;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#9e9e9e';
  rctx.fillRect(0, 0, rSize, rSize);

  // Glossy worn patch in tile center, rougher near expansion seams
  const rg = rctx.createRadialGradient(rSize / 2, rSize / 2, 10, rSize / 2, rSize / 2, rSize * 0.65);
  rg.addColorStop(0, '#888888');
  rg.addColorStop(1, '#bcbcbc');
  rctx.fillStyle = rg;
  rctx.fillRect(0, 0, rSize, rSize);

  for (let i = 0; i < 360; i++) {
    const px = Math.abs((Math.sin(i * 45.164) * 19234.12) % 1) * rSize;
    const py = Math.abs((Math.sin(i * 93.989) * 38123.51) % 1) * rSize;
    const shade = 132 + (i % 64);
    rctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    rctx.fillRect(px, py, 2, 2);
  }
  rctx.strokeStyle = '#e5e5e5';
  rctx.lineWidth = 2;
  rctx.strokeRect(0, 0, rSize, rSize);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(24, 24);
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.generateMipmaps = true;
  roughnessMap.anisotropy = aniso;

  return { map, roughnessMap };
}

export function createRampStripeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Dark industrial steel deck base
  ctx.fillStyle = '#313d4d';
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal non-slip tread ribs
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  for (let y = 0; y < size; y += 8) {
    ctx.fillRect(10, y, size - 20, 2);
  }
  ctx.fillStyle = 'rgba(203, 213, 225, 0.14)';
  for (let y = 2; y < size; y += 8) {
    ctx.fillRect(10, y, size - 20, 1);
  }

  // Center directional chevron ticks pointing up the ramp
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let y = 22; y < size; y += 34) {
    ctx.beginPath();
    ctx.moveTo(size * 0.36, y + 8);
    ctx.lineTo(size * 0.5, y - 4);
    ctx.lineTo(size * 0.64, y + 8);
    ctx.stroke();
  }

  // High-vis amber hazard chevron side rails
  const railW = 9;
  ctx.save();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, railW, size);
  ctx.fillRect(size - railW, 0, railW, size);
  ctx.fillStyle = '#111827';
  for (let y = -size; y < size * 2; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(railW, y + 7);
    ctx.lineTo(railW, y + 14);
    ctx.lineTo(0, y + 7);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(size - railW, y);
    ctx.lineTo(size, y + 7);
    ctx.lineTo(size, y + 14);
    ctx.lineTo(size - railW, y + 7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 3, half, half, half);
  g.addColorStop(0, 'rgba(2, 6, 14, 0.72)');
  g.addColorStop(0.55, 'rgba(2, 6, 14, 0.28)');
  g.addColorStop(1, 'rgba(2, 6, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
