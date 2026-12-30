import type { AssetKey } from './types';

export const ASSET_PATHS: Record<AssetKey, string> = {
  exterior: '/assets/aistudio/Gemini_Generated_Image_08013ecd42537c14_2a19a4cd.jpeg',
  passenger: '/assets/aistudio/Screenshot_26-12-2026_162833_aistudio.google.com_f08c9c9c.jpeg',
  lounge: '/assets/aistudio/Gemini_Generated_Image_796e193ce9a7b034_b2ee8832.jpeg',
  sleeper: '/assets/aistudio/Gemini_Generated_Image_51b255419110633f_b9491a6d.jpeg',
  haunted: '/assets/aistudio/Gemini_Generated_Image_b1553b74299fea4c_7402f6ae.jpeg',
  engine: '/assets/aistudio/Gemini_Generated_Image_c31d7e3ec1eebe35_fbf1e60f.jpeg',
  cab: '/assets/aistudio/Gemini_Generated_Image_2462da2f680757ba_cf25f69a.jpeg',
};

export interface LoadedAssets {
  images: Partial<Record<AssetKey, HTMLImageElement>>;
  /** Phone-optimized compressed 960x540 darkened far-layer canvases (0 runtime filter cost). */
  compressed: Partial<Record<AssetKey, HTMLCanvasElement>>;
  ready: boolean;
}

// Pre-downscale & darken each backdrop once on load so phones hold a locked 60fps
function createCompressedBackdrop(img: HTMLImageElement): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = 960;
  off.height = 540;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const scale = Math.max(off.width / img.naturalWidth, off.height / img.naturalHeight) * 1.04;
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  const dx = (off.width - drawW) / 2;
  const dy = (off.height - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(img, dx, dy, drawW, drawH);

  // Subtle uniform darkening so the player, monster, and props stand out crisply
  ctx.fillStyle = 'rgba(6, 8, 12, 0.36)';
  ctx.fillRect(0, 0, off.width, off.height);

  // Soft edge vignette baked into the compressed layer
  const grad = ctx.createRadialGradient(
    off.width * 0.5,
    off.height * 0.46,
    off.width * 0.24,
    off.width * 0.5,
    off.height * 0.5,
    off.width * 0.7
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(4, 5, 8, 0.62)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, off.width, off.height);

  return off;
}

export function loadGameAssets(): Promise<LoadedAssets> {
  const assets: LoadedAssets = {
    images: {},
    compressed: {},
    ready: false,
  };

  const entries = Object.entries(ASSET_PATHS) as [AssetKey, string][];

  return new Promise((resolve) => {
    let remaining = entries.length;
    const finishOne = () => {
      remaining -= 1;
      if (remaining <= 0) {
        assets.ready = true;
        resolve(assets);
      }
    };

    for (const [key, src] of entries) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        assets.images[key] = img;
        try {
          assets.compressed[key] = createCompressedBackdrop(img);
        } catch {
          // Fallback to raw image
        }
        finishOne();
      };
      img.onerror = () => {
        finishOne();
      };
      img.src = src;
    }
  });
}
