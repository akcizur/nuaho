import * as THREE from 'three';

export function createStudioFloorTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  // Soft architectural drafting concrete base
  ctx.fillStyle = '#c4cdd7';
  ctx.fillRect(0, 0, size, size);

  // Subtle grain speckles for non-plastic tactile depth
  for (let i = 0; i < 2400; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    const dark = i % 2 === 0;
    ctx.fillStyle = dark ? 'rgba(15, 23, 42, 0.045)' : 'rgba(255, 255, 255, 0.04)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Minor sub-grid (every 0.5m when tile = 2m)
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.18)';
  ctx.lineWidth = 2;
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

  // Major 1m / 2m tile border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, size, size);

  // Tiny registration cross at tile corners
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(20, 0);
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 20);
  ctx.stroke();

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(24, 24);
  map.anisotropy = maxAnisotropy;

  // Matching roughness variation map
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#cfcfcf';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const px = Math.abs((Math.sin(i * 45.164) * 19234.12) % 1) * 256;
    const py = Math.abs((Math.sin(i * 93.989) * 38123.51) % 1) * 256;
    const shade = 185 + (i % 45);
    rctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    rctx.fillRect(px, py, 3, 3);
  }
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(24, 24);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

export function createRampStripeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b9c4d1';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal anti-slip grooves across ramp
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  for (let y = 0; y < 256; y += 24) {
    ctx.fillRect(16, y, 224, 4);
  }

  // Side amber drafting edge guides
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillRect(244, 0, 12, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(15, 23, 42, 0.48)');
  g.addColorStop(0.55, 'rgba(15, 23, 42, 0.18)');
  g.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
