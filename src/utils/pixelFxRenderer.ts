import type { PixelFxPreset } from '../types/studio';

function hash2d(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function renderPixelFxLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  preset: PixelFxPreset,
  accentHex: string,
  pixelSize = 8,
  opacity = 0.72
): void {
  if (preset === 'none') return;

  ctx.save();
  ctx.globalAlpha = opacity;

  const cols = Math.max(12, Math.floor(width / pixelSize));
  const rows = Math.max(8, Math.floor(height / pixelSize));

  if (preset === 'fire') {
    const palette = ['#450a0a', '#991b1b', '#ea580c', '#f59e0b', '#fef08a'];
    for (let x = 0; x < cols; x++) {
      const wave = Math.sin(x * 0.35 + t * 5.5) * 2.2 + Math.cos(x * 0.7 - t * 3.8) * 1.4;
      const flameHeight = Math.floor(rows * 0.28 + wave + hash2d(x, Math.floor(t * 14), 3) * 4);
      for (let y = 0; y < flameHeight; y++) {
        const py = rows - 1 - y;
        const ratio = y / Math.max(1, flameHeight);
        const jitter = hash2d(x, py + Math.floor(t * 18), 9);
        if (ratio > 0.65 && jitter < 0.45) continue;
        const cIdx = Math.min(
          palette.length - 1,
          Math.max(0, Math.floor((1 - ratio) * palette.length))
        );
        ctx.fillStyle = palette[cIdx];
        ctx.fillRect(x * pixelSize, py * pixelSize, pixelSize - 1, pixelSize - 1);
      }
    }
  } else if (preset === 'plasma') {
    for (let y = 0; y < rows; y += 2) {
      for (let x = 0; x < cols; x += 2) {
        const v =
          Math.sin(x * 0.14 + t * 2.1) +
          Math.sin(y * 0.16 - t * 1.8) +
          Math.sin((x + y) * 0.1 + t * 1.4);
        if (v > 0.7) {
          ctx.fillStyle = v > 1.6 ? '#f8fafc' : accentHex;
          ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize * 1.5, pixelSize * 1.5);
        }
      }
    }
  } else if (preset === 'magic_burst') {
    const cx = cols / 2;
    const cy = rows / 2;
    const count = 42;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + t * 0.6;
      const cycle = ((t * 0.85 + i * 0.09) % 1);
      const dist = cycle * Math.min(cols, rows) * 0.52;
      const px = Math.floor(cx + Math.cos(angle) * dist);
      const py = Math.floor(cy + Math.sin(angle) * dist);
      const size = cycle < 0.4 ? pixelSize * 1.5 : pixelSize;
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : accentHex;
      ctx.fillRect(px * pixelSize, py * pixelSize, size, size);
    }
  } else if (preset === 'shockwave') {
    const cx = cols / 2;
    const cy = rows / 2;
    const maxR = Math.hypot(cx, cy) * 0.85;
    const ringR = ((t * 0.7) % 1) * maxR;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const d = Math.hypot(x - cx, y - cy);
        const diff = Math.abs(d - ringR);
        if (diff < 1.8) {
          ctx.fillStyle = diff < 0.8 ? '#ffffff' : accentHex;
          ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize - 1, pixelSize - 1);
        }
      }
    }
  } else if (preset === 'cyber_rain') {
    const streaks = Math.floor(cols * 0.65);
    for (let i = 0; i < streaks; i++) {
      const col = Math.floor(hash2d(i, 1, 17) * cols);
      const speed = 10 + hash2d(i, 2, 19) * 14;
      const headY = Math.floor((t * speed + hash2d(i, 3, 23) * rows) % (rows + 8));
      for (let tail = 0; tail < 6; tail++) {
        const py = headY - tail;
        if (py >= 0 && py < rows) {
          ctx.fillStyle = tail === 0 ? '#ffffff' : accentHex;
          ctx.globalAlpha = opacity * (1 - tail / 6);
          ctx.fillRect(col * pixelSize, py * pixelSize, pixelSize - 2, pixelSize - 1);
        }
      }
    }
  } else if (preset === 'starfield') {
    const stars = 64;
    const cx = width / 2;
    const cy = height / 2;
    for (let i = 0; i < stars; i++) {
      const angle = hash2d(i, 4, 31) * Math.PI * 2;
      const progress = (t * (0.4 + hash2d(i, 5, 37) * 0.8) + hash2d(i, 6, 41)) % 1;
      const dist = progress * Math.max(width, height) * 0.65;
      const sx = Math.floor((cx + Math.cos(angle) * dist) / pixelSize) * pixelSize;
      const sy = Math.floor((cy + Math.sin(angle) * dist) / pixelSize) * pixelSize;
      const sz = progress > 0.6 ? pixelSize : Math.max(3, Math.floor(pixelSize * 0.6));
      ctx.fillStyle = progress > 0.75 ? '#ffffff' : accentHex;
      ctx.fillRect(sx, sy, sz, sz);
    }
  } else if (preset === 'portal') {
    const cx = cols / 2;
    const cy = rows / 2;
    for (let i = 0; i < 80; i++) {
      const arm = i % 3;
      const baseAngle = (i / 80) * Math.PI * 6 + t * 2.5 + (arm * Math.PI * 2) / 3;
      const radius = 2 + (i / 80) * Math.min(cols, rows) * 0.36;
      const px = Math.floor(cx + Math.cos(baseAngle) * radius);
      const py = Math.floor(cy + Math.sin(baseAngle) * radius);
      ctx.fillStyle = i % 4 === 0 ? '#f8fafc' : accentHex;
      ctx.fillRect(px * pixelSize, py * pixelSize, pixelSize - 1, pixelSize - 1);
    }
  } else if (preset === 'crt_scan') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    for (let y = 0; y < height; y += 4) {
      ctx.fillRect(0, y, width, 1.5);
    }
    const bandY = ((t * 90) % (height + 80)) - 40;
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = opacity * 0.14;
    ctx.fillRect(0, bandY, width, 28);
  }

  ctx.restore();
}
