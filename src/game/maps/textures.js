import * as THREE from 'three';

// Small textures drawn in code. The large surfaces are image files: see surfaces.js.

export function paint(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  return canvas;
}

export function toTexture(canvas, { color = true } = {}) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function speckle(ctx, size, amount, strength) {
  for (let i = 0; i < amount; i += 1) {
    const shade = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${Math.random() * strength})`;
    const dot = 1 + Math.random() * 2;
    ctx.fillRect(Math.random() * size, Math.random() * size, dot, dot);
  }
}

// Turns a grayscale height picture into a normal map, so flat walls catch light like rough ones.
export function normalFromHeight(canvas, strength) {
  const { width: size } = canvas;
  const source = canvas.getContext('2d').getImageData(0, 0, size, size).data;
  const height = (x, y) => source[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  const output = new ImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (height(x - 1, y) - height(x + 1, y)) * strength;
      const dy = (height(x, y + 1) - height(x, y - 1)) * strength;
      const length = Math.hypot(dx, dy, 1);
      const index = (y * size + x) * 4;
      output.data[index] = (dx / length) * 127 + 128;
      output.data[index + 1] = (dy / length) * 127 + 128;
      output.data[index + 2] = (1 / length) * 127 + 128;
      output.data[index + 3] = 255;
    }
  }
  const result = document.createElement('canvas');
  result.width = size;
  result.height = size;
  result.getContext('2d').putImageData(output, 0, 0);
  return toTexture(result, { color: false });
}

// Soft stains. Drawn at every wrapped position so the texture tiles without seams.
export function stains(ctx, size, amount, strength) {
  for (let i = 0; i < amount; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = size * (0.06 + Math.random() * 0.16);
    const shade = Math.random() > 0.45 ? 0 : 255;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const gradient = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
        gradient.addColorStop(0, `rgba(${shade},${shade},${shade},${strength})`);
        gradient.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
      }
    }
  }
}

// Direction toward the sun. The sky, the sunlight and the haze all use it.
export const SUN = [-0.5, 0.5, 0.71];

export function hazardTexture() {
  return toTexture(paint(128, (ctx, size) => {
    ctx.fillStyle = '#d6a21e';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#1c1c1c';
    for (const x of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(x, size);
      ctx.lineTo(x + size / 2, size);
      ctx.lineTo(x + size * 1.5, 0);
      ctx.lineTo(x + size, 0);
      ctx.fill();
    }
    speckle(ctx, size, 900, 0.3);
  }));
}

// Woven cloth: fine crossing threads
export function weaveNormal() {
  return normalFromHeight(paint(256, (ctx, size) => {
    const threads = 32;
    const step = size / threads;
    for (let row = 0; row < threads; row += 1) {
      for (let column = 0; column < threads; column += 1) {
        ctx.fillStyle = (row + column) % 2 ? '#c0c0c0' : '#5a5a5a';
        ctx.fillRect(column * step, row * step, step - 1, step - 1);
      }
    }
    speckle(ctx, size, 3000, 0.3);
  }), 1.4);
}

export function signTexture(text) {
  const canvas = document.createElement('canvas');
  const wide = text.length > 3;
  canvas.width = wide ? 1024 : 256;
  canvas.height = wide ? 180 : 256;
  const ctx = canvas.getContext('2d');
  ctx.font = `400 ${wide ? 160 : 200}px "Saira Stencil One", "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(238,234,222,0.92)';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 8);
  // Worn paint
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.8})`;
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 1 + Math.random() * 5, 1 + Math.random() * 3);
  }
  const texture = toTexture(canvas);
  texture.userData.aspect = canvas.height / canvas.width;
  return texture;
}

// Dirt, tyre marks and grime around objects for the ground of one map, drawn to scale
export function groundDetail({ halfX, halfZ, blocks }) {
  const scale = 26; // pixels per metre
  const canvas = document.createElement('canvas');
  canvas.width = halfX * 2 * scale;
  canvas.height = halfZ * 2 * scale;
  const ctx = canvas.getContext('2d');
  const far = canvas.width * 4;
  // Only the blurred shadow of each shape lands on the canvas: the shape itself is drawn outside it
  for (const [blur, alpha] of [[14, 0.35]]) {
    ctx.shadowBlur = blur;
    ctx.shadowColor = `rgba(0,0,0,${alpha})`;
    ctx.shadowOffsetX = far;
    for (const { x, y, z, size: [w, h, d], hidden } of blocks) {
      if (y > 0.7 || h < 0.3 || hidden || Math.abs(x) > halfX + 2 || Math.abs(z) > halfZ + 2) continue;
      ctx.fillRect((x - w / 2 + halfX) * scale - far, (z - d / 2 + halfZ) * scale, w * scale, d * scale);
    }
  }
  ctx.shadowColor = 'transparent';
  // Tyre tracks and oil
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i += 1) {
    const y = Math.random() * canvas.height;
    for (const gap of [0, 1.7 * scale]) {
      ctx.strokeStyle = 'rgba(12,11,10,0.17)';
      ctx.lineWidth = 0.28 * scale;
      ctx.beginPath();
      ctx.moveTo(0, y + gap);
      ctx.bezierCurveTo(canvas.width * 0.3, y + gap + 60 - i * 14, canvas.width * 0.6, y + gap - 90 + i * 20, canvas.width, y + gap + 20);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 60; i += 1) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const radius = (0.2 + Math.random() * 1.1) * scale;
    const spot = ctx.createRadialGradient(x, y, 0, x, y, radius);
    spot.addColorStop(0, `rgba(10,9,8,${0.15 + Math.random() * 0.3})`);
    spot.addColorStop(1, 'rgba(10,9,8,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  return toTexture(canvas);
}

// White = wet. dry = an area without puddles: [x, z, width, depth] in metres
export function puddleTexture({ halfX, halfZ, dry }) {
  return toTexture(paint(1024, (ctx, size) => {
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 20; i += 1) {
      const x = 90 + Math.random() * (size - 180);
      const y = 90 + Math.random() * (size - 180);
      for (let lobe = 0; lobe < 9; lobe += 1) {
        const lx = x + (Math.random() - 0.5) * 80;
        const ly = y + (Math.random() - 0.5) * 44;
        const radius = 12 + Math.random() * 30;
        const spot = ctx.createRadialGradient(lx, ly, radius * 0.6, lx, ly, radius);
        spot.addColorStop(0, 'rgba(215,215,215,1)');
        spot.addColorStop(1, 'rgba(215,215,215,0)');
        ctx.fillStyle = spot;
        ctx.fillRect(lx - radius, ly - radius, radius * 2, radius * 2);
      }
    }
    if (dry) {
      const [x, z, width, depth] = dry;
      ctx.fillStyle = 'black';
      ctx.fillRect(((x + halfX) / (halfX * 2)) * size, ((z + halfZ) / (halfZ * 2)) * size, (width / (halfX * 2)) * size, (depth / (halfZ * 2)) * size);
    }
  }), { color: false });
}

// A vertical fade with streaks, for sunbeams
export function beamTexture() {
  return toTexture(paint(128, (ctx, size) => {
    const fade = ctx.createLinearGradient(0, 0, 0, size);
    fade.addColorStop(0, 'rgba(255,255,255,0.85)');
    fade.addColorStop(0.7, 'rgba(255,255,255,0.35)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i += 1) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.35})`;
      ctx.fillRect(Math.random() * size, 0, 2 + Math.random() * 9, size);
    }
    for (const [from, to] of [[0, 22], [size, size - 22]]) {
      const side = ctx.createLinearGradient(from, 0, to, 0);
      side.addColorStop(0, 'rgba(0,0,0,1)');
      side.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = side;
      ctx.fillRect(0, 0, size, size);
    }
  }), { color: false });
}
