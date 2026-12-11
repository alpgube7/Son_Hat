import * as THREE from 'three';
import type { BiomeType, LevelConfig } from './types';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Fast 3x3 Sobel filter turning a grayscale height canvas into a true RGB tangent-space Normal Map
function heightCanvasToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4,
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = (x + w) % w;
    const wy = (y + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      const nnz = nz * invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nnz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

// Ultra-fast direct ImageData micro-grain injection (10x faster than 20k fillRect calls!)
function injectFastGrain(
  diffCanvas: HTMLCanvasElement,
  heightCanvas: HTMLCanvasElement,
  diffAmp: number,
  heightAmp: number,
  seed = 1337,
): void {
  const w = diffCanvas.width;
  const h = diffCanvas.height;
  const dCtx = diffCanvas.getContext('2d')!;
  const hCtx = heightCanvas.getContext('2d')!;
  const dImg = dCtx.getImageData(0, 0, w, h);
  const hImg = hCtx.getImageData(0, 0, w, h);
  const dd = dImg.data;
  const hd = hImg.data;

  let s = seed | 0;
  const total = w * h;
  for (let i = 0; i < total; i++) {
    // Fast xorshift32 PRNG
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    const n = ((s & 0xffff) / 32768) - 1; // [-1, 1]
    const p = i * 4;
    if (diffAmp > 0) {
      const delta = n * diffAmp;
      dd[p] = Math.max(0, Math.min(255, dd[p] + delta));
      dd[p + 1] = Math.max(0, Math.min(255, dd[p + 1] + delta));
      dd[p + 2] = Math.max(0, Math.min(255, dd[p + 2] + delta));
    }
    if (heightAmp > 0) {
      const hv = Math.max(0, Math.min(255, hd[p] + n * heightAmp));
      hd[p] = hv;
      hd[p + 1] = hv;
      hd[p + 2] = hv;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
}

// Shared compact 256x256 brushed-alloy & armor panel normal map (~0.25 MB VRAM, reused on Player, Enemies & Boss!)
export function createArmorMicroNormalMap(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const ctx = heightCanvas.getContext('2d')!;

  ctx.fillStyle = 'rgb(132,132,132)';
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal brushed-alloy micro-scratches
  for (let i = 0; i < 320; i++) {
    const y = hash2(i * 4.31) * size;
    const x = hash2(i * 9.17) * size;
    const w = 18 + hash2(i * 2.13) * 62;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(165,165,165,0.28)' : 'rgba(98,98,98,0.28)';
    ctx.fillRect(x, y, w, 1.5);
  }

  // Crisp machined bevel panel seams & corner rivets
  ctx.strokeStyle = 'rgb(44,44,44)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, 112, 112);
  ctx.strokeRect(134, 10, 112, 112);
  ctx.strokeRect(10, 134, 236, 112);

  // Bright micro-chamfer highlights next to seams
  ctx.strokeStyle = 'rgb(188,188,188)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(13, 13, 106, 106);
  ctx.strokeRect(137, 13, 106, 106);
  ctx.strokeRect(13, 137, 230, 106);

  // Rivets
  ctx.fillStyle = 'rgb(198,198,198)';
  const rivets = [
    [20, 20], [112, 20], [20, 112], [112, 112],
    [144, 20], [236, 20], [144, 112], [236, 112],
    [20, 144], [236, 144], [20, 236], [236, 236],
  ];
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, 2.1);
  const tex = new THREE.CanvasTexture(normalCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

export function createAsphaltPBR(maxAnisotropy: number): PBRTextureSet {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const bCtx = heightCanvas.getContext('2d')!;

  // Realistic sunlit slate asphalt with natural aggregate variation & damp sheen patches
  dCtx.fillStyle = '#4B5260';
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(172, 172, 172)';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128, 128, 128)';
  bCtx.fillRect(0, 0, size, size);

  // Subtle mottled asphalt & glossy sheen patches (catches golden sunset specular along street!)
  for (let i = 0; i < 40; i++) {
    const px = hash2(i * 3.1) * size;
    const py = hash2(i * 7.3) * size;
    const rad = 28 + hash2(i * 11.7) * 62;
    const dark = i % 2 === 0;
    const g = dCtx.createRadialGradient(px, py, 4, px, py, rad);
    g.addColorStop(0, dark ? 'rgba(26, 32, 42, 0.2)' : 'rgba(116, 124, 138, 0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dCtx.fillStyle = g;
    dCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

    const rg = rCtx.createRadialGradient(px, py, 4, px, py, rad);
    rg.addColorStop(0, dark ? 'rgba(72, 72, 72, 0.56)' : 'rgba(216, 216, 216, 0.26)');
    rg.addColorStop(1, 'rgba(172, 172, 172, 0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }

  // Subtle micro-cracks in asphalt height map for realistic close-up normal relief
  bCtx.strokeStyle = 'rgb(52, 52, 52)';
  dCtx.strokeStyle = 'rgba(22, 26, 36, 0.28)';
  bCtx.lineWidth = 1.6;
  dCtx.lineWidth = 1.2;
  for (let c = 0; c < 10; c++) {
    let cx = hash2(c * 7.7) * size;
    let cy = hash2(c * 3.3) * size;
    bCtx.beginPath();
    dCtx.beginPath();
    bCtx.moveTo(cx, cy);
    dCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (hash2(c * 13 + s * 4.1) - 0.5) * 44;
      cy += (hash2(c * 9 + s * 6.7) - 0.5) * 44;
      bCtx.lineTo(cx, cy);
      dCtx.lineTo(cx, cy);
    }
    bCtx.stroke();
    dCtx.stroke();
  }

  // Subtle tire wear sheen lanes
  for (const cx of [125, 196, 316, 387]) {
    const grad = dCtx.createLinearGradient(cx - 45, 0, cx + 45, 0);
    grad.addColorStop(0, 'rgba(24, 28, 38, 0)');
    grad.addColorStop(0.5, 'rgba(24, 28, 38, 0.22)');
    grad.addColorStop(1, 'rgba(24, 28, 38, 0)');
    dCtx.fillStyle = grad;
    dCtx.fillRect(cx - 45, 0, 90, size);

    const rGrad = rCtx.createLinearGradient(cx - 40, 0, cx + 40, 0);
    rGrad.addColorStop(0, 'rgba(172, 172, 172, 0)');
    rGrad.addColorStop(0.5, 'rgba(92, 92, 92, 0.55)');
    rGrad.addColorStop(1, 'rgba(172, 172, 172, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(cx - 40, 0, 80, size);
  }

  // Gutter shading
  const leftEdge = dCtx.createLinearGradient(0, 0, 32, 0);
  leftEdge.addColorStop(0, 'rgba(16, 20, 30, 0.55)');
  leftEdge.addColorStop(1, 'rgba(16, 20, 30, 0)');
  dCtx.fillStyle = leftEdge;
  dCtx.fillRect(0, 0, 32, size);

  const rightEdge = dCtx.createLinearGradient(size, 0, size - 32, 0);
  rightEdge.addColorStop(0, 'rgba(16, 20, 30, 0.55)');
  rightEdge.addColorStop(1, 'rgba(16, 20, 30, 0)');
  dCtx.fillStyle = rightEdge;
  dCtx.fillRect(size - 32, 0, 32, size);

  // Dashed lane lines
  dCtx.fillStyle = 'rgba(232, 238, 248, 0.68)';
  rCtx.fillStyle = 'rgb(138, 138, 138)';
  for (let y = 13; y < size; y += 85) {
    dCtx.fillRect(131, y, 6, 43);
    dCtx.fillRect(375, y, 6, 43);
    rCtx.fillRect(131, y, 6, 43);
    rCtx.fillRect(375, y, 6, 43);
  }

  // Bold golden double-yellow center lines
  dCtx.fillStyle = '#F2B22C';
  dCtx.fillRect(246, 0, 7, size);
  dCtx.fillRect(259, 0, 7, size);
  rCtx.fillStyle = 'rgb(122, 122, 122)';
  rCtx.fillRect(246, 0, 7, size);
  rCtx.fillRect(259, 0, 7, size);

  // Fast mineral asphalt aggregate grain across entire surface
  injectFastGrain(diffCanvas, heightCanvas, 11, 24, 9101);

  const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, 2.3);

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 8.5);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  const map = configure(diffCanvas, true);
  const roughnessMap = configure(roughCanvas, false);
  const normalMap = configure(normalCanvas, false);
  return {
    map,
    roughnessMap,
    normalMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}

export function createSidewalkPBR(maxAnisotropy: number): PBRTextureSet {
  const size = 256;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const bCtx = heightCanvas.getContext('2d')!;

  dCtx.fillStyle = '#9AA3B2';
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(198, 198, 198)';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(138, 138, 138)';
  bCtx.fillRect(0, 0, size, size);

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const shade = (hash2(row * 7 + col * 13) - 0.5) * 14;
      dCtx.fillStyle =
        shade > 0 ? `rgba(255,255,255,${shade / 240})` : `rgba(18,24,34,${-shade / 210})`;
      dCtx.fillRect(col * 128 + 2, row * 64 + 2, 124, 60);
    }
  }

  dCtx.strokeStyle = 'rgba(46, 54, 68, 0.45)';
  bCtx.strokeStyle = 'rgb(42, 42, 42)';
  dCtx.lineWidth = 2.5;
  bCtx.lineWidth = 3;
  for (let y = 0; y <= size; y += 64) {
    dCtx.beginPath();
    dCtx.moveTo(0, y);
    dCtx.lineTo(size, y);
    dCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }
  for (let x = 0; x <= size; x += 128) {
    dCtx.beginPath();
    dCtx.moveTo(x, 0);
    dCtx.lineTo(x, size);
    dCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, size);
    bCtx.stroke();
  }

  injectFastGrain(diffCanvas, heightCanvas, 8, 14, 2107);
  const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, 2.2);

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 30);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  const map = configure(diffCanvas, true);
  const roughnessMap = configure(roughCanvas, false);
  const normalMap = configure(normalCanvas, false);
  return {
    map,
    roughnessMap,
    normalMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}

export function createBuildingConcretePBR(maxAnisotropy: number, baseHex: string): PBRTextureSet {
  const size = 256;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const bCtx = heightCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  dCtx.fillStyle = baseHex;
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(134,134,134)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(192,192,192)';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 32) {
    const ao = dCtx.createLinearGradient(0, y, 0, y + 8);
    ao.addColorStop(0, 'rgba(20, 28, 42, 0.24)');
    ao.addColorStop(1, 'rgba(20, 28, 42, 0)');
    dCtx.fillStyle = ao;
    dCtx.fillRect(0, y, size, 8);
    bCtx.fillStyle = 'rgb(62,62,62)';
    bCtx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 64) {
    dCtx.fillStyle = 'rgba(28, 36, 52, 0.16)';
    dCtx.fillRect(x, 0, 1.5, size);
    bCtx.fillStyle = 'rgb(80,80,80)';
    bCtx.fillRect(x, 0, 1.5, size);
  }

  injectFastGrain(diffCanvas, heightCanvas, 7, 13, 3319);
  const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, 2.0);

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 3);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  const map = configure(diffCanvas, true);
  const roughnessMap = configure(roughCanvas, false);
  const normalMap = configure(normalCanvas, false);
  return {
    map,
    roughnessMap,
    normalMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}

// Corrugated rolled metal storefront shutters with true tangent-space normal relief
export function createShutterTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 128;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dCtx = diff.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const bCtx = height.getContext('2d')!;

  dCtx.fillStyle = '#566275';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  const slatH = 8;
  for (let y = 0; y < size; y += slatH) {
    const g = dCtx.createLinearGradient(0, y, 0, y + slatH);
    g.addColorStop(0, '#3C4656');
    g.addColorStop(0.25, '#68768C');
    g.addColorStop(0.75, '#59667B');
    g.addColorStop(1, '#313947');
    dCtx.fillStyle = g;
    dCtx.fillRect(0, y, size, slatH);

    const bg = bCtx.createLinearGradient(0, y, 0, y + slatH);
    bg.addColorStop(0, 'rgb(36,36,36)');
    bg.addColorStop(0.3, 'rgb(220,220,220)');
    bg.addColorStop(0.8, 'rgb(155,155,155)');
    bg.addColorStop(1, 'rgb(28,28,28)');
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, y, size, slatH);
  }

  const normalCanvas = heightCanvasToNormalCanvas(height, 2.8);

  const map = new THREE.CanvasTexture(diff);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAnisotropy;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2, 2);
  normalMap.anisotropy = maxAnisotropy;

  return {
    map,
    normalMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
    },
  };
}

export function createArmorPanelPBR(
  maxAnisotropy: number,
  baseHex: string,
  seamAlpha = 0.22,
): PBRTextureSet {
  const size = 256;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const bCtx = heightCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  dCtx.fillStyle = baseHex;
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(132,132,132)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(118,118,118)';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 280; i++) {
    const y = hash2(i * 4.3) * size;
    const x = hash2(i * 9.7) * size;
    const w = 14 + hash2(i * 2.1) * 44;
    dCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(15,20,28,0.04)';
    dCtx.fillRect(x, y, w, 1.2);
    rCtx.fillStyle = i % 2 === 0 ? 'rgba(86,86,86,0.32)' : 'rgba(154,154,154,0.24)';
    rCtx.fillRect(x, y, w, 1.5);
  }

  dCtx.strokeStyle = `rgba(18, 22, 30, ${seamAlpha})`;
  dCtx.lineWidth = 2;
  bCtx.strokeStyle = 'rgb(52,52,52)';
  bCtx.lineWidth = 2.5;

  const rects = [
    [8, 8, 116, 116],
    [132, 8, 116, 116],
    [8, 132, 240, 116],
  ];
  for (const [rx, ry, rw, rh] of rects) {
    dCtx.strokeRect(rx, ry, rw, rh);
    bCtx.strokeRect(rx, ry, rw, rh);
    dCtx.fillStyle = 'rgba(255,255,255,0.09)';
    dCtx.fillRect(rx + 1, ry + 1, rw - 2, 2);
  }

  injectFastGrain(diffCanvas, heightCanvas, 5, 10, 4409);
  const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, 2.2);

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  const map = configure(diffCanvas, true);
  const roughnessMap = configure(roughCanvas, false);
  const normalMap = configure(normalCanvas, false);
  return {
    map,
    roughnessMap,
    normalMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}

export function createWindowGlassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#313C4E';
  ctx.fillRect(0, 0, 128, 128);

  const grad = ctx.createLinearGradient(0, 8, 128, 120);
  grad.addColorStop(0, '#5A7394');
  grad.addColorStop(0.45, '#3E526D');
  grad.addColorStop(0.6, '#849BB6');
  grad.addColorStop(1, '#2D3C52');
  ctx.fillStyle = grad;
  ctx.fillRect(8, 8, 112, 112);

  // Subtle golden sunset reflection along lower glass pane (matching Image 5!)
  const sunsetRef = ctx.createLinearGradient(0, 74, 0, 118);
  sunsetRef.addColorStop(0, 'rgba(255, 194, 122, 0.05)');
  sunsetRef.addColorStop(1, 'rgba(255, 174, 96, 0.42)');
  ctx.fillStyle = sunsetRef;
  ctx.fillRect(10, 72, 108, 46);

  ctx.fillStyle = '#364255';
  ctx.fillRect(61, 8, 6, 112);
  ctx.fillRect(8, 56, 112, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRelayRingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Crisp glowing concentric segmented cyan rings matching Image 5!
  const glow = ctx.createRadialGradient(c, c, 90, c, c, 250);
  glow.addColorStop(0, 'rgba(40, 224, 255, 0.06)');
  glow.addColorStop(0.42, 'rgba(40, 224, 255, 0.16)');
  glow.addColorStop(0.84, 'rgba(130, 240, 255, 0.72)');
  glow.addColorStop(0.92, 'rgba(40, 224, 255, 0.35)');
  glow.addColorStop(1, 'rgba(40, 224, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Outer segmented cyan ring
  ctx.strokeStyle = 'rgba(120, 244, 255, 0.98)';
  ctx.lineWidth = 9;
  for (let i = 0; i < 4; i++) {
    const a0 = (i * Math.PI) / 2 + 0.09;
    const a1 = ((i + 1) * Math.PI) / 2 - 0.09;
    ctx.beginPath();
    ctx.arc(c, c, 220, a0, a1);
    ctx.stroke();
  }

  // Mid segmented ring
  ctx.strokeStyle = 'rgba(84, 226, 255, 0.88)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 6; i++) {
    const a0 = (i * Math.PI * 2) / 6 + 0.12;
    const a1 = ((i + 1) * Math.PI * 2) / 6 - 0.14;
    ctx.beginPath();
    ctx.arc(c, c, 152, a0, a1);
    ctx.stroke();
  }

  // Inner tech ring
  ctx.strokeStyle = 'rgba(160, 246, 255, 0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, 92, 0, Math.PI * 2);
  ctx.stroke();

  // Four bold inward geometric chevron indicators (shape readability)
  ctx.fillStyle = 'rgba(220, 252, 255, 0.96)';
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -238);
    ctx.lineTo(-14, -214);
    ctx.lineTo(14, -214);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHorizonGlowTexture(hexCenter: string, hexMid: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  grad.addColorStop(0, hexCenter);
  grad.addColorStop(0.45, hexMid);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 16, 26, 0.75)');
  grad.addColorStop(0.5, 'rgba(12, 16, 26, 0.34)');
  grad.addColorStop(1, 'rgba(12, 16, 26, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSocketLabelTexture(label: 'A' | 'B', accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 256);

  const glow = ctx.createRadialGradient(128, 128, 70, 128, 128, 124);
  glow.addColorStop(0, 'rgba(42, 224, 255, 0.25)');
  glow.addColorStop(1, 'rgba(42, 224, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(14, 28, 46, 0.65)';
  ctx.beginPath();
  ctx.arc(128, 128, 94, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = accentHex;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -100);
    ctx.lineTo(-14, -80);
    ctx.lineTo(14, -80);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 104px "Oxanium", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Golden-hour sunset sky with soft peach/gold clouds & warm horizon matching Image 1 & 5
export function createSkyGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#6B95CC');
  grad.addColorStop(0.24, '#9ABCE4');
  grad.addColorStop(0.42, '#D7D8EB');
  grad.addColorStop(0.51, '#FAD0A8');
  grad.addColorStop(0.57, '#FFBA86');
  grad.addColorStop(0.64, '#E8B69C');
  grad.addColorStop(0.76, '#8F9BB4');
  grad.addColorStop(1.0, '#556278');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft painterly golden-peach sunset cloud bands across mid-sky
  for (let i = 0; i < 34; i++) {
    const cx = hash2(i * 5.7) * 1024;
    const cy = 160 + hash2(i * 9.3) * 115;
    const rx = 55 + hash2(i * 2.3) * 130;
    const ry = 10 + hash2(i * 7.1) * 20;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, i % 2 === 0 ? 'rgba(255, 214, 158, 0.55)' : 'rgba(255, 178, 132, 0.45)');
    cg.addColorStop(1, 'rgba(255, 190, 150, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Radiant golden sun glow slightly right of center horizon (matching Image 5!)
  const sunGlow = ctx.createRadialGradient(570, 278, 8, 570, 278, 220);
  sunGlow.addColorStop(0, 'rgba(255, 250, 224, 0.96)');
  sunGlow.addColorStop(0.18, 'rgba(255, 225, 168, 0.72)');
  sunGlow.addColorStop(0.52, 'rgba(255, 190, 136, 0.32)');
  sunGlow.addColorStop(1, 'rgba(255, 180, 130, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 1024, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Custom procedural sky dome textures tailored to each of the 11 distinct biomes
export function createCustomSkyTexture(sky: LevelConfig['sky']): THREE.CanvasTexture {
  if (sky.style === 'sunset') {
    return createSkyGradientTexture();
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, sky.top);
  grad.addColorStop(0.36, sky.mid);
  grad.addColorStop(0.55, sky.horizon);
  grad.addColorStop(0.75, sky.ground);
  grad.addColorStop(1.0, sky.ground);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  if (sky.style === 'night' || sky.style === 'space' || sky.style === 'aurora') {
    // Crisp starfield across upper hemisphere
    const starCount = sky.style === 'space' ? 520 : 260;
    for (let i = 0; i < starCount; i++) {
      const sx = hash2(i * 7.13) * 1024;
      const sy = hash2(i * 3.77) * 270;
      const sz = hash2(i * 11.3) > 0.85 ? 2.4 : 1.3;
      const alpha = 0.4 + hash2(i * 5.19) * 0.6;
      ctx.fillStyle =
        i % 7 === 0
          ? `rgba(170, 220, 255, ${alpha})`
          : i % 11 === 0
            ? `rgba(255, 224, 180, ${alpha})`
            : `rgba(255, 255, 255, ${alpha})`;
      ctx.fillRect(sx, sy, sz, sz);
    }
  }

  if (sky.style === 'space') {
    // Deep blue/violet cosmic nebula clouds
    for (let i = 0; i < 14; i++) {
      const nx = hash2(i * 9.1) * 1024;
      const ny = 60 + hash2(i * 4.3) * 190;
      const nr = 80 + hash2(i * 6.7) * 160;
      const ng = ctx.createRadialGradient(nx, ny, 8, nx, ny, nr);
      ng.addColorStop(
        0,
        i % 2 === 0 ? 'rgba(56, 130, 246, 0.22)' : 'rgba(139, 92, 246, 0.18)',
      );
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ng;
      ctx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
    }
  } else if (sky.style === 'aurora') {
    // Sweeping emerald-cyan & violet aurora borealis curtains
    for (let band = 0; band < 4; band++) {
      ctx.save();
      ctx.beginPath();
      const baseY = 95 + band * 34;
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= 1024; x += 32) {
        const wave = Math.sin(x * 0.011 + band * 1.4) * 26 + Math.cos(x * 0.023 - band) * 12;
        ctx.lineTo(x, baseY + wave);
      }
      ctx.lineWidth = 28 + band * 6;
      ctx.strokeStyle =
        band % 2 === 0 ? 'rgba(52, 240, 220, 0.28)' : 'rgba(192, 110, 255, 0.26)';
      ctx.stroke();
      ctx.lineWidth = 8;
      ctx.strokeStyle =
        band % 2 === 0 ? 'rgba(140, 255, 240, 0.48)' : 'rgba(232, 180, 255, 0.42)';
      ctx.stroke();
      ctx.restore();
    }
  } else if (sky.style === 'polar' || sky.style === 'sky' || sky.style === 'biodome') {
    // Soft high-altitude sunlit clouds
    for (let i = 0; i < 30; i++) {
      const cx = hash2(i * 4.7) * 1024;
      const cy = 110 + hash2(i * 8.1) * 150;
      const rx = 55 + hash2(i * 3.1) * 135;
      const ry = 14 + hash2(i * 5.9) * 24;
      const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      cg.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
      cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (sky.style === 'mars' || sky.style === 'desert') {
    // Sweeping dust bands + bright midday/desert sun glow
    for (let i = 0; i < 20; i++) {
      const cy = 175 + hash2(i * 6.3) * 100;
      const cx = hash2(i * 2.9) * 1024;
      const rx = 120 + hash2(i * 7.7) * 180;
      const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, rx);
      g.addColorStop(
        0,
        sky.style === 'mars' ? 'rgba(255, 178, 120, 0.34)' : 'rgba(255, 240, 195, 0.36)',
      );
      g.addColorStop(1, 'rgba(255,200,140,0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, 0.14);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (sky.style === 'volcanic') {
    // Billowing ash clouds backlit by molten lava horizon glow
    for (let i = 0; i < 28; i++) {
      const cx = hash2(i * 3.9) * 1024;
      const cy = 90 + hash2(i * 7.3) * 170;
      const r = 45 + hash2(i * 5.1) * 95;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(255, 110, 48, 0.28)' : 'rgba(26, 14, 14, 0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }

  // Horizon sun / moon / celestial glow (skip for enclosed underground tunnel)
  if (sky.style !== 'tunnel' && sky.style !== 'space') {
    const sunX = sky.style === 'night' ? 460 : 540;
    const sunY = sky.style === 'desert' ? 170 : 252;
    const sunRad = sky.style === 'night' ? 120 : 210;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, sunRad);
    sunGlow.addColorStop(0, sky.sunColor);
    sunGlow.addColorStop(0.22, 'rgba(255, 255, 255, 0.45)');
    sunGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, 1024, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

  // Procedural PBR floor textures tailored to every one of the 10 new biomes (512px VRAM-lean + true Sobel normalMap!)
export function createBiomeFloorPBR(biome: BiomeType, maxAnisotropy: number): PBRTextureSet {
  if (biome === 'street') {
    return createAsphaltPBR(maxAnisotropy);
  }

  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const bCtx = heightCanvas.getContext('2d')!;

  // Draw in a 1024 virtual coordinate space scaled cleanly to 512px -> 75% less VRAM with crisp vector anti-aliasing!
  dCtx.save();
  rCtx.save();
  bCtx.save();
  dCtx.scale(0.5, 0.5);
  rCtx.scale(0.5, 0.5);
  bCtx.scale(0.5, 0.5);
  const vSize = 1024;

  let repeatX = 1;
  let repeatY = 8;
  let grainDiff = 9;
  let grainHeight = 18;
  let normalStrength = 2.4;

  if (biome === 'arctic') {
    dCtx.fillStyle = '#DAEAF6';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(165, 165, 165)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, vSize, vSize);

    for (let i = 0; i < 36; i++) {
      const px = hash2(i * 5.1) * vSize;
      const py = hash2(i * 8.7) * vSize;
      const rad = 60 + hash2(i * 3.3) * 130;
      const g = dCtx.createRadialGradient(px, py, 8, px, py, rad);
      g.addColorStop(0, 'rgba(136, 202, 240, 0.6)');
      g.addColorStop(1, 'rgba(218, 234, 246, 0)');
      dCtx.fillStyle = g;
      dCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

      const rg = rCtx.createRadialGradient(px, py, 8, px, py, rad);
      rg.addColorStop(0, 'rgb(30, 30, 30)');
      rg.addColorStop(1, 'rgba(165, 165, 165, 0)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }

    dCtx.fillStyle = 'rgba(240, 148, 62, 0.58)';
    for (let y = 20; y < vSize; y += 160) {
      dCtx.fillRect(180, y, 12, 85);
      dCtx.fillRect(vSize - 192, y, 12, 85);
    }
    repeatX = 1;
    repeatY = 6;
    grainDiff = 10;
    grainHeight = 20;
  } else if (biome === 'canyon') {
    dCtx.fillStyle = '#A85134';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(218, 218, 218)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, vSize, vSize);

    for (let i = 0; i < 52; i++) {
      const px = hash2(i * 4.3) * vSize;
      const py = hash2(i * 7.1) * vSize;
      const rad = 50 + hash2(i * 2.7) * 140;
      const g = dCtx.createRadialGradient(px, py, 8, px, py, rad);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(120, 46, 26, 0.36)' : 'rgba(222, 134, 82, 0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dCtx.fillStyle = g;
      dCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }

    for (const cx of [310, 440, 584, 714]) {
      const tg = dCtx.createLinearGradient(cx - 50, 0, cx + 50, 0);
      tg.addColorStop(0, 'rgba(72, 28, 16, 0)');
      tg.addColorStop(0.5, 'rgba(72, 28, 16, 0.38)');
      tg.addColorStop(1, 'rgba(72, 28, 16, 0)');
      dCtx.fillStyle = tg;
      dCtx.fillRect(cx - 50, 0, 100, vSize);
    }
    repeatX = 1;
    repeatY = 6;
    grainDiff = 15;
    grainHeight = 28;
    normalStrength = 2.8;
  } else if (biome === 'harbor') {
    dCtx.fillStyle = '#2B3749';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(112, 112, 112)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, vSize, vSize);

    dCtx.strokeStyle = 'rgba(14, 20, 30, 0.58)';
    bCtx.strokeStyle = 'rgb(44, 44, 44)';
    dCtx.lineWidth = 4;
    bCtx.lineWidth = 6;
    for (let g = 0; g <= vSize; g += 256) {
      dCtx.beginPath();
      dCtx.moveTo(0, g);
      dCtx.lineTo(vSize, g);
      dCtx.stroke();
      dCtx.beginPath();
      dCtx.moveTo(g, 0);
      dCtx.lineTo(g, vSize);
      dCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, g);
      bCtx.lineTo(vSize, g);
      bCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(g, 0);
      bCtx.lineTo(g, vSize);
      bCtx.stroke();
    }

    for (let i = 0; i < 38; i++) {
      const px = hash2(i * 6.1) * vSize;
      const py = hash2(i * 3.7) * vSize;
      const rad = 55 + hash2(i * 9.2) * 115;
      const rg = rCtx.createRadialGradient(px, py, 6, px, py, rad);
      rg.addColorStop(0, 'rgb(16, 16, 16)');
      rg.addColorStop(1, 'rgba(112, 112, 112, 0)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

      const dg = dCtx.createRadialGradient(px, py, 6, px, py, rad);
      dg.addColorStop(0, 'rgba(16, 26, 40, 0.38)');
      dg.addColorStop(1, 'rgba(0,0,0,0)');
      dCtx.fillStyle = dg;
      dCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }

    dCtx.fillStyle = '#EAB308';
    dCtx.fillRect(26, 0, 26, vSize);
    dCtx.fillRect(vSize - 52, 0, 26, vSize);
    dCtx.fillStyle = '#18202D';
    for (let y = 0; y < vSize; y += 64) {
      dCtx.fillRect(26, y, 26, 26);
      dCtx.fillRect(vSize - 52, y, 26, 26);
    }
    repeatX = 1;
    repeatY = 6;
    grainDiff = 8;
    grainHeight = 14;
  } else if (biome === 'foundry') {
    dCtx.fillStyle = '#2B2B31';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(112, 112, 112)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(124, 124, 124)';
    bCtx.fillRect(0, 0, vSize, vSize);

    for (let y = 0; y < vSize; y += 128) {
      dCtx.fillStyle = '#202026';
      dCtx.fillRect(0, y, vSize, 10);
      bCtx.fillStyle = 'rgb(36, 36, 36)';
      bCtx.fillRect(0, y, vSize, 10);
    }
    for (let x = 0; x < vSize; x += 256) {
      dCtx.fillStyle = '#202026';
      dCtx.fillRect(x, 0, 10, vSize);
      bCtx.fillStyle = 'rgb(36, 36, 36)';
      bCtx.fillRect(x, 0, 10, vSize);
    }
    dCtx.fillStyle = 'rgba(140, 145, 160, 0.18)';
    bCtx.fillStyle = 'rgb(212, 212, 212)';
    for (let y = 24; y < vSize; y += 32) {
      for (let x = 24; x < vSize; x += 32) {
        dCtx.fillRect(x, y, 8, 4);
        bCtx.fillRect(x, y, 8, 4);
      }
    }
    dCtx.fillStyle = '#E85D04';
    dCtx.fillRect(40, 0, 18, vSize);
    dCtx.fillRect(vSize - 58, 0, 18, vSize);
    repeatX = 1;
    repeatY = 7;
    grainDiff = 7;
    grainHeight = 12;
    normalStrength = 2.6;
  } else if (biome === 'biodome') {
    dCtx.fillStyle = '#6F8274';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(192, 192, 192)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(138, 138, 138)';
    bCtx.fillRect(0, 0, vSize, vSize);

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 4; col++) {
        const shade = (hash2(row * 11 + col * 5) - 0.5) * 24;
        dCtx.fillStyle =
          shade > 0 ? `rgba(220,235,215,${shade / 180})` : `rgba(38,54,42,${-shade / 180})`;
        dCtx.fillRect(col * 256 + 6, row * 128 + 6, 244, 116);
      }
    }
    dCtx.strokeStyle = '#336646';
    dCtx.lineWidth = 10;
    bCtx.strokeStyle = 'rgb(48, 48, 48)';
    bCtx.lineWidth = 8;
    for (let y = 0; y <= vSize; y += 128) {
      dCtx.beginPath();
      dCtx.moveTo(0, y);
      dCtx.lineTo(vSize, y);
      dCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(vSize, y);
      bCtx.stroke();
    }
    for (let x = 0; x <= vSize; x += 256) {
      dCtx.beginPath();
      dCtx.moveTo(x, 0);
      dCtx.lineTo(x, vSize);
      dCtx.stroke();
    }
    for (let i = 0; i < 48; i++) {
      const px = hash2(i * 7.3) * vSize;
      const py = hash2(i * 3.9) * vSize;
      const rad = 32 + hash2(i * 11.1) * 90;
      const g = dCtx.createRadialGradient(px, py, 4, px, py, rad);
      g.addColorStop(0, 'rgba(46, 128, 74, 0.55)');
      g.addColorStop(1, 'rgba(46, 128, 74, 0)');
      dCtx.fillStyle = g;
      dCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    repeatX = 1;
    repeatY = 6;
  } else if (biome === 'skybridge') {
    dCtx.fillStyle = '#E5ECF5';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(76, 76, 76)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(134, 134, 134)';
    bCtx.fillRect(0, 0, vSize, vSize);

    dCtx.fillStyle = '#CBD9EC';
    dCtx.fillRect(310, 0, 404, vSize);

    dCtx.strokeStyle = 'rgba(100, 122, 152, 0.45)';
    dCtx.lineWidth = 4;
    bCtx.strokeStyle = 'rgb(56, 56, 56)';
    bCtx.lineWidth = 5;
    for (let y = 0; y <= vSize; y += 128) {
      dCtx.beginPath();
      dCtx.moveTo(0, y);
      dCtx.lineTo(vSize, y);
      dCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(vSize, y);
      bCtx.stroke();
    }
    dCtx.fillStyle = '#E5B238';
    dCtx.fillRect(286, 0, 18, vSize);
    dCtx.fillRect(720, 0, 18, vSize);
    dCtx.fillRect(504, 0, 16, vSize);
    repeatX = 1;
    repeatY = 7;
    grainDiff = 4;
    grainHeight = 8;
  } else if (biome === 'metro') {
    dCtx.fillStyle = '#313742';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(184, 184, 184)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(120, 120, 120)';
    bCtx.fillRect(0, 0, vSize, vSize);

    for (const bx of [210, 650]) {
      dCtx.fillStyle = '#252A33';
      dCtx.fillRect(bx - 120, 0, 240, vSize);
      dCtx.fillStyle = '#4B443E';
      bCtx.fillStyle = 'rgb(180, 180, 180)';
      for (let y = 0; y < vSize; y += 44) {
        dCtx.fillRect(bx - 96, y, 192, 18);
        bCtx.fillRect(bx - 96, y, 192, 18);
      }
      dCtx.fillStyle = '#A8B6C8';
      rCtx.fillStyle = 'rgb(44, 44, 44)';
      bCtx.fillStyle = 'rgb(245, 245, 245)';
      dCtx.fillRect(bx - 66, 0, 12, vSize);
      dCtx.fillRect(bx + 54, 0, 12, vSize);
      rCtx.fillRect(bx - 66, 0, 12, vSize);
      rCtx.fillRect(bx + 54, 0, 12, vSize);
      bCtx.fillRect(bx - 66, 0, 12, vSize);
      bCtx.fillRect(bx + 54, 0, 12, vSize);
    }
    dCtx.fillStyle = '#464F5E';
    dCtx.fillRect(420, 0, 184, vSize);
    dCtx.fillStyle = '#F59E0B';
    for (let y = 24; y < vSize; y += 128) {
      dCtx.fillRect(506, y, 12, 64);
    }
    repeatX = 1;
    repeatY = 8;
    grainDiff = 10;
    grainHeight = 20;
  } else if (biome === 'desert') {
    dCtx.fillStyle = '#D9B174';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(205, 205, 205)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(130, 130, 130)';
    bCtx.fillRect(0, 0, vSize, vSize);

    dCtx.strokeStyle = 'rgba(136, 94, 44, 0.45)';
    dCtx.lineWidth = 4;
    bCtx.strokeStyle = 'rgb(56, 56, 56)';
    bCtx.lineWidth = 5;
    for (let y = 0; y <= vSize; y += 128) {
      dCtx.beginPath();
      dCtx.moveTo(0, y);
      dCtx.lineTo(vSize, y);
      dCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(vSize, y);
      bCtx.stroke();
    }
    for (let x = 0; x <= vSize; x += 256) {
      dCtx.beginPath();
      dCtx.moveTo(x, 0);
      dCtx.lineTo(x, vSize);
      dCtx.stroke();
    }
    dCtx.fillStyle = '#C98F34';
    dCtx.fillRect(468, 0, 88, vSize);
    dCtx.fillStyle = '#F3CD72';
    dCtx.fillRect(480, 0, 10, vSize);
    dCtx.fillRect(534, 0, 10, vSize);

    for (let i = 0; i < 42; i++) {
      const px = hash2(i * 4.9) * vSize;
      const py = hash2(i * 9.1) * vSize;
      const rad = 50 + hash2(i * 3.1) * 120;
      const g = dCtx.createRadialGradient(px, py, 6, px, py, rad);
      g.addColorStop(0, 'rgba(244, 212, 152, 0.45)');
      g.addColorStop(1, 'rgba(244, 212, 152, 0)');
      dCtx.fillStyle = g;
      dCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    repeatX = 1;
    repeatY = 6;
    grainDiff = 12;
    grainHeight = 22;
  } else if (biome === 'orbital') {
    dCtx.fillStyle = '#253144';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(88, 88, 88)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, vSize, vSize);

    dCtx.strokeStyle = 'rgba(10, 16, 26, 0.72)';
    dCtx.lineWidth = 4;
    bCtx.strokeStyle = 'rgb(40, 40, 40)';
    bCtx.lineWidth = 5;
    for (let y = 0; y <= vSize; y += 128) {
      dCtx.beginPath();
      dCtx.moveTo(0, y);
      dCtx.lineTo(vSize, y);
      dCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(vSize, y);
      bCtx.stroke();
    }
    for (let x = 0; x <= vSize; x += 256) {
      dCtx.beginPath();
      dCtx.moveTo(x, 0);
      dCtx.lineTo(x, vSize);
      dCtx.stroke();
    }

    dCtx.strokeStyle = '#F59E0B';
    dCtx.lineWidth = 18;
    for (let y = 90; y < vSize; y += 256) {
      dCtx.beginPath();
      dCtx.moveTo(390, y + 60);
      dCtx.lineTo(512, y);
      dCtx.lineTo(634, y + 60);
      dCtx.stroke();
    }
    dCtx.fillStyle = '#38BDF8';
    dCtx.fillRect(216, 0, 14, vSize);
    dCtx.fillRect(vSize - 230, 0, 14, vSize);
    repeatX = 1;
    repeatY = 6;
    grainDiff = 6;
    grainHeight = 12;
  } else if (biome === 'labyrinth') {
    // High-contrast industrial military concrete grid tiles with tactical sector lines
    dCtx.fillStyle = '#2A3342';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(138, 138, 138)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, vSize, vSize);

    // Concrete slab seams
    dCtx.strokeStyle = 'rgba(14, 20, 30, 0.72)';
    dCtx.lineWidth = 4;
    bCtx.strokeStyle = 'rgb(42, 42, 42)';
    bCtx.lineWidth = 6;
    for (let g = 0; g <= vSize; g += 128) {
      dCtx.beginPath();
      dCtx.moveTo(0, g);
      dCtx.lineTo(vSize, g);
      dCtx.stroke();
      dCtx.beginPath();
      dCtx.moveTo(g, 0);
      dCtx.lineTo(g, vSize);
      dCtx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(0, g);
      bCtx.lineTo(vSize, g);
      bCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(g, 0);
      bCtx.lineTo(g, vSize);
      bCtx.stroke();
    }

    // Subtle weathered tactical lane markings
    dCtx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
    dCtx.lineWidth = 10;
    dCtx.strokeRect(24, 24, vSize - 48, vSize - 48);

    dCtx.fillStyle = 'rgba(56, 189, 248, 0.34)';
    dCtx.fillRect(504, 0, 16, vSize);
    dCtx.fillRect(0, 504, vSize, 16);

    repeatX = 6;
    repeatY = 8;
    grainDiff = 10;
    grainHeight = 20;
  } else {
    dCtx.fillStyle = '#1E1630';
    dCtx.fillRect(0, 0, vSize, vSize);
    rCtx.fillStyle = 'rgb(66, 66, 66)';
    rCtx.fillRect(0, 0, vSize, vSize);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, vSize, vSize);

    for (let i = 0; i < 24; i++) {
      let x = hash2(i * 4.1) * vSize;
      let y = hash2(i * 8.3) * vSize;
      dCtx.beginPath();
      dCtx.moveTo(x, y);
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (hash2(i * 13 + s * 3.7) - 0.5) * 180;
        y += (hash2(i * 7 + s * 5.9) - 0.5) * 180;
        dCtx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
      dCtx.strokeStyle = i % 2 === 0 ? 'rgba(192, 132, 252, 0.58)' : 'rgba(34, 211, 238, 0.48)';
      dCtx.lineWidth = 4;
      dCtx.stroke();
      bCtx.strokeStyle = 'rgb(34, 34, 34)';
      bCtx.lineWidth = 6;
      bCtx.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const px = hash2(i * 6.3) * vSize;
      const py = hash2(i * 2.9) * vSize;
      const w = 45 + hash2(i * 5.1) * 110;
      const h = 45 + hash2(i * 9.7) * 110;
      dCtx.fillStyle = i % 2 === 0 ? 'rgba(72, 46, 118, 0.22)' : 'rgba(14, 8, 26, 0.36)';
      dCtx.fillRect(px, py, w, h);
    }
    repeatX = 1;
    repeatY = 6;
    grainDiff = 8;
    grainHeight = 16;
  }

  dCtx.restore();
  rCtx.restore();
  bCtx.restore();

  injectFastGrain(diffCanvas, heightCanvas, grainDiff, grainHeight, 7001);
  const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, normalStrength);

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  const map = configure(diffCanvas, true);
  const roughnessMap = configure(roughCanvas, false);
  const normalMap = configure(normalCanvas, false);
  return {
    map,
    roughnessMap,
    normalMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}

