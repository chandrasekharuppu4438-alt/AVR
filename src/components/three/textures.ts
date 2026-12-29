import * as THREE from 'three';

export function createAsphaltTexture(maxAnisotropy: number, vertical = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1E232B';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt mineral grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 26 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle kerbside shoulders
  ctx.fillStyle = '#333B46';
  if (vertical) {
    ctx.fillRect(0, 0, 18, 512);
    ctx.fillRect(494, 0, 18, 512);
    ctx.fillStyle = '#C9A45C';
    ctx.globalAlpha = 0.65;
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(253, y, 6, 30);
    }
  } else {
    ctx.fillRect(0, 0, 512, 18);
    ctx.fillRect(0, 494, 512, 18);
    ctx.fillStyle = '#C9A45C';
    ctx.globalAlpha = 0.65;
    for (let x = 16; x < 512; x += 64) {
      ctx.fillRect(x, 253, 30, 6);
    }
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createTurfTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18241C';
  ctx.fillRect(0, 0, 512, 512);

  // Lawn mowing bands
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(38, 60, 44, 0.25)' : 'rgba(18, 28, 22, 0.25)';
    ctx.fillRect(i * 64, 0, 64, 512);
  }

  // Organic turf speckle
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const g = 34 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${Math.floor(g * 0.68)}, ${g}, ${Math.floor(g * 0.72)})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createTravertineTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#C9C1B2';
  ctx.fillRect(0, 0, 512, 512);

  // Architectural stone grid joints
  ctx.strokeStyle = 'rgba(72, 66, 58, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle tonal stone tile variance
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const alpha = Math.random() * 0.08;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,250,240,${alpha})` : `rgba(80,72,62,${alpha})`;
      ctx.fillRect(c * 64 + 1, r * 64 + 1, 62, 62);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createPlotLabelTexture(
  plotNumber: string,
  areaSqYd: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 160);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = '600 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plotNumber, 128, 68);

  ctx.fillStyle = 'rgba(244, 241, 234, 0.72)';
  ctx.font = '500 28px "JetBrains Mono", monospace';
  ctx.fillText(`${areaSqYd} yd²`, 128, 122);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}
