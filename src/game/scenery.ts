import type { LoadedAssets } from './assets';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './levels';
import type { LevelBlueprint, Player } from './types';

// Single reusable half-res offscreen lightmask (640x360) for locked 60fps on phones
let lightCanvas: HTMLCanvasElement | null = null;
let lightCtx: CanvasRenderingContext2D | null = null;
const LIGHT_W = 640;
const LIGHT_H = 360;

function getLightMask(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = LIGHT_W;
    lightCanvas.height = LIGHT_H;
    lightCtx = lightCanvas.getContext('2d');
  }
  if (!lightCtx) return null;
  return { canvas: lightCanvas, ctx: lightCtx };
}

// Deterministic dust motes & thin fog wisps (lightweight fixed pool, zero per-frame allocations)
interface DustMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
}

const DUST_POOL: DustMote[] = Array.from({ length: 48 }, (_, i) => ({
  x: ((i * 197.3) % CANVAS_WIDTH),
  y: 120 + ((i * 89.7) % 455),
  r: 1.1 + (i % 4) * 0.65,
  vx: -10 - (i % 5) * 4,
  vy: -3 + (i % 3) * 2.5,
  phase: i * 0.8,
}));

export function getLampPositions(level: LevelBlueprint, cameraX: number): number[] {
  const spacing = level.index === 2 ? 290 : 340;
  const start = -((cameraX * 0.84) % spacing);
  const xs: number[] = [];
  for (let x = start; x < CANVAS_WIDTH + spacing; x += spacing) {
    xs.push(x);
  }
  return xs;
}

/**
 * LAYER 1 — FAR LAYER (0.16x parallax)
 * Single uploaded screenshot per car, compressed & darkened, covering full screen behind the action.
 */
export function drawFarLayer(
  ctx: CanvasRenderingContext2D,
  level: LevelBlueprint,
  assets: LoadedAssets,
  cameraX: number
) {
  const backdrop = assets.compressed[level.bgPrimary] ?? assets.images[level.bgPrimary];
  const maxScroll = Math.max(1, level.worldWidth - CANVAS_WIDTH);
  const progress = Math.min(1, Math.max(0, cameraX / maxScroll));
  const panRange = 200;
  const offsetX = -progress * panRange;

  if (backdrop) {
    ctx.drawImage(backdrop, offsetX - 24, -14, CANVAS_WIDTH + panRange + 48, CANVAS_HEIGHT + 28);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, '#0C0F14');
    grad.addColorStop(1, '#1A1412');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  // Subtle car mood wash so interior props harmonize seamlessly with the photo
  ctx.fillStyle = level.tintColor;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

/**
 * LAYER 2 — WINDOW LAYER (Fast moving night landscape outside train glass)
 */
export function drawWindowLayer(
  ctx: CanvasRenderingContext2D,
  level: LevelBlueprint,
  cameraX: number,
  time: number,
  bossPhase: 1 | 2 | 3
) {
  // Station platform is outdoors — render distant moonlit treeline & drifting mist band
  if (level.index === 0) {
    drawStationSkyBand(ctx, cameraX, time);
    return;
  }

  const winTop = level.ceilingY + 42;
  const winH = level.index === 2 ? 156 : 186;
  const winW = level.index === 2 ? 176 : 228;
  const spacing = level.index === 2 ? 290 : 340;
  const offset = -((cameraX * 0.84) % spacing) + 46;

  // Build single clip region for all visible train windows (1 draw pass = mobile 60fps!)
  ctx.save();
  ctx.beginPath();
  for (let wx = offset - spacing; wx < CANVAS_WIDTH + spacing; wx += spacing) {
    ctx.rect(wx, winTop, winW, winH);
  }
  ctx.clip();

  // Night sky gradient behind the glass
  const skyGrad = ctx.createLinearGradient(0, winTop, 0, winTop + winH);
  skyGrad.addColorStop(0, '#050912');
  skyGrad.addColorStop(0.58, '#0D1829');
  skyGrad.addColorStop(1, '#121E2D');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, winTop, CANVAS_WIDTH, winH);

  // Pale drifting moon outside the windows
  const moonX = CANVAS_WIDTH - ((time * 9 + cameraX * 0.05) % (CANVAS_WIDTH + 220)) + 80;
  const moonY = winTop + 46;
  ctx.fillStyle = 'rgba(226, 236, 248, 0.24)';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(235, 242, 250, 0.78)';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 17, 0, Math.PI * 2);
  ctx.fill();

  const speedMult = level.index === 3 ? 1.35 + (bossPhase - 1) * 0.22 : 1.0;

  // Distant rolling night hills
  const hillShift = (time * 130 * speedMult) % 420;
  ctx.fillStyle = '#09111D';
  ctx.beginPath();
  ctx.moveTo(-420, winTop + winH);
  for (let hx = -hillShift - 420; hx < CANVAS_WIDTH + 420; hx += 210) {
    ctx.quadraticCurveTo(hx + 105, winTop + winH - 96, hx + 210, winTop + winH - 42);
  }
  ctx.lineTo(CANVAS_WIDTH + 420, winTop + winH);
  ctx.closePath();
  ctx.fill();

  // Distant passing amber signal/town lights streaking past in the dark
  const lightSpacing = 520;
  const lightShift = (time * 310 * speedMult) % lightSpacing;
  for (let lx = -lightShift; lx < CANVAS_WIDTH + lightSpacing; lx += lightSpacing) {
    const ly = winTop + winH - 52 - ((Math.floor(lx / 70) % 3) * 10);
    ctx.fillStyle = 'rgba(245, 190, 102, 0.65)';
    ctx.fillRect(lx, ly, 14, 3);
    ctx.fillStyle = 'rgba(245, 190, 102, 0.16)';
    ctx.beginPath();
    ctx.arc(lx + 7, ly + 1, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fast rushing dark conifer pine silhouettes close to the tracks!
  const treeSpacing = 128;
  const treeShift = (time * 580 * speedMult) % treeSpacing;
  ctx.fillStyle = '#04070C';
  for (let tx = -treeShift - treeSpacing; tx < CANVAS_WIDTH + treeSpacing; tx += treeSpacing) {
    const h = 88 + (Math.abs(Math.sin(tx * 0.03)) * 52);
    ctx.beginPath();
    ctx.moveTo(tx, winTop + winH);
    ctx.lineTo(tx + 24, winTop + winH - h);
    ctx.lineTo(tx + 48, winTop + winH);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle diagonal glass glare & wet rain beads on the panes
  ctx.strokeStyle = 'rgba(186, 208, 232, 0.14)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 18; i++) {
    const rx = ((i * 97 - time * 260) % (CANVAS_WIDTH + 100) + CANVAS_WIDTH + 100) % (CANVAS_WIDTH + 100) - 50;
    const ry = winTop + ((i * 43 + time * 190) % winH);
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 14, ry + 18);
    ctx.stroke();
  }

  ctx.restore();

  // Window brass/mahogany/iron architectural frames around each pane
  for (let wx = offset - spacing; wx < CANVAS_WIDTH + spacing; wx += spacing) {
    ctx.save();
    // Outer sash
    ctx.strokeStyle = level.index === 3 ? '#3A2A22' : '#3C2518';
    ctx.lineWidth = 10;
    ctx.strokeRect(wx - 4, winTop - 4, winW + 8, winH + 8);

    // Inner brass/copper trim
    ctx.strokeStyle = level.index === 3 ? '#7D4E35' : '#9E7840';
    ctx.lineWidth = 2;
    ctx.strokeRect(wx, winTop, winW, winH);

    // Subtle glass mullion bar & bottom sill
    ctx.fillStyle = level.index === 3 ? '#463126' : '#4C301E';
    ctx.fillRect(wx - 10, winTop + winH + 3, winW + 20, 10);
    ctx.fillStyle = level.index === 3 ? '#8C5B3C' : '#B58B4B';
    ctx.fillRect(wx - 10, winTop + winH + 3, winW + 20, 2);

    // Diagonal glass reflection strip
    ctx.fillStyle = 'rgba(210, 226, 244, 0.05)';
    ctx.beginPath();
    ctx.moveTo(wx + 18, winTop + winH);
    ctx.lineTo(wx + 66, winTop);
    ctx.lineTo(wx + 92, winTop);
    ctx.lineTo(wx + 44, winTop + winH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawStationSkyBand(ctx: CanvasRenderingContext2D, cameraX: number, time: number) {
  // Subtle drifting mist & distant railway signal lights along the foggy platform horizon
  ctx.save();
  const mistShift = (time * 22 + cameraX * 0.25) % 480;
  for (let mx = -mistShift; mx < CANVAS_WIDTH + 480; mx += 480) {
    const grad = ctx.createRadialGradient(mx + 240, 440, 30, mx + 240, 440, 250);
    grad.addColorStop(0, 'rgba(176, 196, 214, 0.11)');
    grad.addColorStop(1, 'rgba(176, 196, 214, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(mx - 10, 220, 500, 355);
  }
  ctx.restore();
}

/**
 * LAYER 3 — MIDDLE LAYER (0.84x interior props, car architecture, swaying ceiling lamps & floor reflections)
 */
export function drawMiddleInteriorLayer(
  ctx: CanvasRenderingContext2D,
  level: LevelBlueprint,
  cameraX: number,
  time: number,
  flickerValue: number,
  bossPhase: 1 | 2 | 3
) {
  const floorY = level.floorY;
  const ceilY = level.ceilingY;
  const propScroll = cameraX * 0.84;

  // Ceiling arch & wooden/iron cornice
  const ceilGrad = ctx.createLinearGradient(0, 0, 0, ceilY + 24);
  ceilGrad.addColorStop(0, '#060709');
  ceilGrad.addColorStop(0.84, level.index === 3 ? '#1A1311' : '#18110D');
  ceilGrad.addColorStop(1, 'rgba(10, 8, 7, 0)');
  ctx.fillStyle = ceilGrad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, ceilY + 24);

  ctx.fillStyle = level.index === 3 ? '#5E3B2B' : '#7D5E33';
  ctx.fillRect(0, ceilY - 6, CANVAS_WIDTH, 6);
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, ceilY, CANVAS_WIDTH, 3);

  // Car-specific interior props matched to each uploaded image's palette
  if (level.index === 0) {
    drawStationProps(ctx, propScroll, floorY, ceilY, time);
  } else if (level.index === 1) {
    drawLoungeProps(ctx, propScroll, floorY, ceilY, time, flickerValue);
  } else if (level.index === 2) {
    drawSleeperProps(ctx, propScroll, floorY, ceilY);
  } else {
    drawEngineProps(ctx, propScroll, floorY, ceilY, time, bossPhase);
  }

  // Floor plane + car-matched floor texture + overhead specular light reflections
  drawFloorWithReflections(ctx, level, cameraX, time, flickerValue, bossPhase);

  // Swaying, flickering ceiling lamps (anchored to 0.84x interior spacing)
  drawSwayingCeilingLamps(ctx, level, cameraX, time, flickerValue, bossPhase);
}

function drawStationProps(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  floorY: number,
  ceilY: number,
  time: number
) {
  const spacing = 460;
  const start = -(scrollX % spacing);
  ctx.save();
  for (let x = start; x < CANVAS_WIDTH + spacing; x += spacing) {
    // Cast-iron station canopy pillar
    ctx.fillStyle = '#181C23';
    ctx.fillRect(x, ceilY, 22, floorY - ceilY);
    ctx.fillStyle = '#333B47';
    ctx.fillRect(x + 3, ceilY, 4, floorY - ceilY);
    // Decorative iron bracket arch
    ctx.strokeStyle = '#2A313D';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 22, ceilY + 58);
    ctx.quadraticCurveTo(x + 62, ceilY + 12, x + 115, ceilY + 4);
    ctx.stroke();

    // Waiting bench in background
    ctx.fillStyle = '#221C19';
    ctx.fillRect(x + 110, floorY - 56, 130, 12);
    ctx.fillRect(x + 114, floorY - 36, 122, 10);
    ctx.fillStyle = '#14171D';
    ctx.fillRect(x + 122, floorY - 56, 8, 56);
    ctx.fillRect(x + 222, floorY - 56, 8, 56);

    // Vintage brass departure board ("NIGHTLINE 05")
    ctx.fillStyle = '#12151B';
    ctx.fillRect(x + 280, ceilY + 94, 126, 74);
    ctx.strokeStyle = '#9E7940';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 280, ceilY + 94, 126, 74);
    ctx.fillStyle = 'rgba(212, 163, 89, 0.72)';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText('NIGHTLINE 05', x + 295, ceilY + 122);
    ctx.fillStyle = 'rgba(200, 190, 175, 0.55)';
    ctx.fillText('00:05 · LAST CAR', x + 291, ceilY + 144);
  }

  // Soft steam drifting along the platform floor from the locomotive ahead
  const steamPulse = (Math.sin(time * 2.1) + 1) * 0.5;
  ctx.fillStyle = `rgba(195, 210, 224, ${0.05 + steamPulse * 0.04})`;
  ctx.fillRect(0, floorY - 26, CANVAS_WIDTH, 26);
  ctx.restore();
}

function drawLoungeProps(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  floorY: number,
  ceilY: number,
  time: number,
  flickerValue: number
) {
  const spacing = 340;
  const start = -(scrollX % spacing);
  ctx.save();

  // Lower mahogany wainscoting rail running the length of the car
  ctx.fillStyle = 'rgba(42, 22, 15, 0.72)';
  ctx.fillRect(0, floorY - 122, CANVAS_WIDTH, 122);
  ctx.fillStyle = '#9E773C';
  ctx.fillRect(0, floorY - 124, CANVAS_WIDTH, 3);

  for (let i = -1; i < Math.ceil(CANVAS_WIDTH / spacing) + 2; i++) {
    const x = start + i * spacing;
    const tileIdx = Math.floor((scrollX + x) / spacing);

    // Ornate wood pillar between windows
    ctx.fillStyle = '#2B1610';
    ctx.fillRect(x, ceilY, 38, floorY - ceilY);
    ctx.strokeStyle = 'rgba(186, 144, 78, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 6, ceilY + 16, 26, floorY - ceilY - 32);

    // Overhead brass luggage rack
    ctx.strokeStyle = '#A68042';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 48, ceilY + 26);
    ctx.lineTo(x + 268, ceilY + 26);
    ctx.stroke();
    // Subtle luggage suitcase resting on rack
    ctx.fillStyle = '#38251C';
    ctx.fillRect(x + 92, ceilY + 6, 56, 20);
    ctx.fillStyle = '#B88A44';
    ctx.fillRect(x + 104, ceilY + 6, 4, 20);
    ctx.fillRect(x + 132, ceilY + 6, 4, 20);

    if (tileIdx % 2 === 0) {
      // Marble-topped bar counter + glowing bottle shelf matching Lounge screenshot!
      const barX = x + 64;
      // Backlit bottle shelf
      ctx.fillStyle = 'rgba(218, 165, 86, 0.14)';
      ctx.fillRect(barX + 10, floorY - 196, 180, 62);
      ctx.fillStyle = '#734E29';
      ctx.fillRect(barX + 10, floorY - 140, 180, 5);
      // Silhouetted liquor bottles with warm amber glint
      for (let b = 0; b < 7; b++) {
        const bx = barX + 20 + b * 24;
        const bh = 22 + (b % 3) * 6;
        ctx.fillStyle = b % 2 === 0 ? '#5C2C18' : '#2C422B';
        ctx.fillRect(bx, floorY - 140 - bh, 11, bh);
        ctx.fillRect(bx + 3, floorY - 140 - bh - 8, 5, 8);
        ctx.fillStyle = 'rgba(246, 209, 134, 0.35)';
        ctx.fillRect(bx + 2, floorY - 140 - bh + 4, 2, bh - 8);
      }

      // Mahogany bar body & white marble top
      ctx.fillStyle = '#2E1812';
      ctx.fillRect(barX, floorY - 96, 202, 96);
      ctx.fillStyle = '#CFC8BC';
      ctx.fillRect(barX - 8, floorY - 104, 218, 10);
      ctx.fillStyle = '#B88A44';
      ctx.fillRect(barX + 10, floorY - 18, 182, 4);

      // Crimson velvet bar stools in front of counter
      for (let s = 0; s < 3; s++) {
        const sx = barX + 36 + s * 64;
        ctx.fillStyle = '#7D1D24';
        ctx.fillRect(sx - 14, floorY - 62, 28, 12);
        ctx.fillStyle = '#9C783F';
        ctx.fillRect(sx - 3, floorY - 50, 6, 46);
        ctx.fillRect(sx - 12, floorY - 6, 24, 4);
      }
    } else {
      // Crimson velvet lounge chairs + round marble bistro table + warm table lamp
      const tx = x + 165;
      // Left & right velvet chairs
      ctx.fillStyle = '#6B1A22';
      ctx.fillRect(tx - 78, floorY - 82, 34, 52);
      ctx.fillRect(tx - 78, floorY - 46, 44, 14);
      ctx.fillRect(tx + 44, floorY - 82, 34, 52);
      ctx.fillRect(tx + 34, floorY - 46, 44, 14);
      ctx.fillStyle = '#20130E';
      ctx.fillRect(tx - 74, floorY - 32, 6, 32);
      ctx.fillRect(tx + 68, floorY - 32, 6, 32);

      // Bistro table
      ctx.fillStyle = '#CFC8BC';
      ctx.fillRect(tx - 34, floorY - 68, 68, 7);
      ctx.fillStyle = '#2B1A14';
      ctx.fillRect(tx - 5, floorY - 61, 10, 61);
      ctx.fillRect(tx - 20, floorY - 6, 40, 6);

      // Tiny warm glowing brass table lamp
      const lampGlow = 0.45 * flickerValue * (0.9 + Math.sin(time * 6 + tx) * 0.1);
      ctx.fillStyle = '#B88A44';
      ctx.fillRect(tx - 2, floorY - 86, 4, 18);
      ctx.fillStyle = '#F7DCA1';
      ctx.beginPath();
      ctx.moveTo(tx - 11, floorY - 84);
      ctx.lineTo(tx + 11, floorY - 84);
      ctx.lineTo(tx + 7, floorY - 98);
      ctx.lineTo(tx - 7, floorY - 98);
      ctx.closePath();
      ctx.fill();

      const glow = ctx.createRadialGradient(tx, floorY - 88, 2, tx, floorY - 88, 48);
      glow.addColorStop(0, `rgba(246, 209, 134, ${lampGlow})`);
      glow.addColorStop(1, 'rgba(246, 209, 134, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(tx, floorY - 88, 48, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSleeperProps(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  floorY: number,
  ceilY: number
) {
  const spacing = 290;
  const start = -(scrollX % spacing);
  ctx.save();

  // Lower mahogany corridor dado paneling
  ctx.fillStyle = 'rgba(38, 20, 16, 0.78)';
  ctx.fillRect(0, floorY - 126, CANVAS_WIDTH, 126);
  ctx.fillStyle = '#8F6C38';
  ctx.fillRect(0, floorY - 128, CANVAS_WIDTH, 3);

  for (let i = -1; i < Math.ceil(CANVAS_WIDTH / spacing) + 2; i++) {
    const x = start + i * spacing;
    const roomNum = Math.abs(Math.floor((scrollX + x) / spacing) % 8) + 1;

    // Dark blue & gold diamond wallpaper panel between compartments (matches Sleeper screenshot!)
    ctx.fillStyle = '#141B29';
    ctx.fillRect(x, ceilY, 44, floorY - ceilY - 126);
    ctx.strokeStyle = 'rgba(184, 146, 82, 0.25)';
    ctx.lineWidth = 1;
    for (let dy = ceilY + 26; dy < floorY - 140; dy += 36) {
      ctx.beginPath();
      ctx.moveTo(x + 22, dy - 10);
      ctx.lineTo(x + 32, dy);
      ctx.lineTo(x + 22, dy + 10);
      ctx.lineTo(x + 12, dy);
      ctx.closePath();
      ctx.stroke();
    }

    // Tufted crimson velvet curtain column
    ctx.fillStyle = '#5E161E';
    ctx.fillRect(x + 244, ceilY, 34, floorY - ceilY);
    ctx.fillStyle = '#3D0D13';
    ctx.fillRect(x + 258, ceilY, 8, floorY - ceilY);

    // Recessed mahogany sleeper compartment door + bunk glimpse behind frosted window
    const dx = x + 94;
    const dy = floorY - 224;
    ctx.fillStyle = '#2B1611';
    ctx.fillRect(dx, dy, 104, 224);
    ctx.strokeStyle = '#9E7840';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx, dy, 104, 224);

    // Compartment frosted glass showing faint upper & lower sleeper bunks inside
    ctx.fillStyle = 'rgba(16, 22, 34, 0.85)';
    ctx.fillRect(dx + 18, dy + 22, 68, 84);
    // Faint sleeper bunk silhouettes
    ctx.fillStyle = 'rgba(180, 168, 152, 0.14)';
    ctx.fillRect(dx + 22, dy + 48, 56, 8);
    ctx.fillRect(dx + 22, dy + 82, 56, 10);
    // Half-drawn red curtain in compartment window
    ctx.fillStyle = 'rgba(110, 24, 32, 0.65)';
    ctx.fillRect(dx + 18, dy + 22, 20, 84);

    // Brass door plaque & handle
    ctx.fillStyle = '#B88A44';
    ctx.fillRect(dx + 38, dy + 6, 28, 12);
    ctx.fillStyle = '#18100C';
    ctx.font = '700 9px "IBM Plex Mono", monospace';
    ctx.fillText(`0${roomNum}`, dx + 45, dy + 15);
    ctx.fillStyle = '#D4A359';
    ctx.fillRect(dx + 14, dy + 124, 14, 6);

    // Overhead luggage rack
    ctx.strokeStyle = '#8C6A36';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 52, ceilY + 24);
    ctx.lineTo(x + 232, ceilY + 24);
    ctx.stroke();

    // Subtle haunted "5 10 24" tally scribble near room 5 & 6 (nod to Haunted Car screenshot!)
    if (roomNum === 5 || roomNum === 6) {
      ctx.fillStyle = 'rgba(190, 48, 48, 0.36)';
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      ctx.fillText('5 10 24', x + 206, ceilY + 56);
    }
  }
  ctx.restore();
}

function drawEngineProps(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  floorY: number,
  ceilY: number,
  time: number,
  bossPhase: 1 | 2 | 3
) {
  const spacing = 340;
  const start = -(scrollX % spacing);
  ctx.save();

  // Horizontal copper steam pipes running along upper & lower boiler wall (matches Engine screenshot!)
  ctx.fillStyle = '#6B3E28';
  ctx.fillRect(0, ceilY + 18, CANVAS_WIDTH, 14);
  ctx.fillStyle = '#9C6242';
  ctx.fillRect(0, ceilY + 20, CANVAS_WIDTH, 4);

  ctx.fillStyle = '#573322';
  ctx.fillRect(0, floorY - 78, CANVAS_WIDTH, 12);
  ctx.fillStyle = '#8C5438';
  ctx.fillRect(0, floorY - 76, CANVAS_WIDTH, 3);

  for (let i = -1; i < Math.ceil(CANVAS_WIDTH / spacing) + 2; i++) {
    const x = start + i * spacing;

    // Riveted steel rib pillar
    ctx.fillStyle = '#1E1A18';
    ctx.fillRect(x, ceilY, 34, floorY - ceilY);
    ctx.fillStyle = '#524238';
    for (let ry = ceilY + 20; ry < floorY - 12; ry += 28) {
      ctx.fillRect(x + 8, ry, 4, 4);
      ctx.fillRect(x + 22, ry, 4, 4);
    }

    // Vertical copper pipe + iconic Red Pressure Valve Wheel
    ctx.fillStyle = '#6E4029';
    ctx.fillRect(x + 54, ceilY + 18, 12, floorY - ceilY - 18);
    const vx = x + 60;
    const vy = floorY - 165;
    ctx.strokeStyle = '#991B1B';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(vx, vy, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(vx - 16, vy);
    ctx.lineTo(vx + 16, vy);
    ctx.moveTo(vx, vy - 16);
    ctx.lineTo(vx, vy + 16);
    ctx.stroke();

    // Industrial boiler pressure control panel with analog gauges & glowing ember vent
    const px = x + 128;
    const py = floorY - 178;
    ctx.fillStyle = '#191716';
    ctx.fillRect(px, py, 122, 178);
    ctx.strokeStyle = '#6E5038';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, 122, 178);

    // 3 Analog Brass Pressure Gauges with vibrating needles
    for (let g = 0; g < 3; g++) {
      const gx = px + 26 + g * 35;
      const gy = py + 32;
      ctx.fillStyle = '#101215';
      ctx.beginPath();
      ctx.arc(gx, gy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#B88A44';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Vibrating pressure needle (spikes red in Phase 2/3)
      const needleAng = -2.2 + bossPhase * 0.65 + Math.sin(time * (14 + bossPhase * 6) + g) * 0.16;
      ctx.strokeStyle = bossPhase >= 2 ? '#EF4444' : '#F5E7CE';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(needleAng) * 9, gy + Math.sin(needleAng) * 9);
      ctx.stroke();
    }

    // Green CRT readout ("ENTER CODE" nod to Engine Cab screenshot!)
    ctx.fillStyle = '#0D1912';
    ctx.fillRect(px + 26, py + 58, 70, 26);
    ctx.strokeStyle = '#4B5563';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 26, py + 58, 70, 26);
    ctx.fillStyle = 'rgba(134, 239, 172, 0.75)';
    ctx.font = '600 8px "IBM Plex Mono", monospace';
    ctx.fillText('PRESSURE OK', px + 33, py + 74);

    // Glowing boiler furnace grate pulsing with heat
    const heat = 0.35 + bossPhase * 0.18 + Math.sin(time * 5 + x) * 0.1;
    ctx.fillStyle = `rgba(220, 68, 28, ${heat})`;
    ctx.fillRect(px + 16, py + 104, 90, 48);
    ctx.fillStyle = '#141211';
    for (let bar = 0; bar < 5; bar++) {
      ctx.fillRect(px + 16, py + 110 + bar * 9, 90, 4);
    }
  }
  ctx.restore();
}

function drawFloorWithReflections(
  ctx: CanvasRenderingContext2D,
  level: LevelBlueprint,
  cameraX: number,
  time: number,
  flickerValue: number,
  bossPhase: 1 | 2 | 3
) {
  const floorY = level.floorY;

  const floorGrad = ctx.createLinearGradient(0, floorY, 0, CANVAS_HEIGHT);
  if (level.index === 0) {
    floorGrad.addColorStop(0, '#222831');
    floorGrad.addColorStop(0.25, '#14171D');
    floorGrad.addColorStop(1, '#08090C');
  } else if (level.index === 1) {
    floorGrad.addColorStop(0, '#2E231D');
    floorGrad.addColorStop(0.28, '#191310');
    floorGrad.addColorStop(1, '#080605');
  } else if (level.index === 2) {
    floorGrad.addColorStop(0, '#1B2336');
    floorGrad.addColorStop(0.28, '#101522');
    floorGrad.addColorStop(1, '#07090E');
  } else {
    floorGrad.addColorStop(0, '#2B2624');
    floorGrad.addColorStop(0.26, '#171413');
    floorGrad.addColorStop(1, '#080707');
  }
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, CANVAS_WIDTH, CANVAS_HEIGHT - floorY);

  // Floor surface detailing scrolling at 1.0x player ground speed
  ctx.fillStyle = level.index === 1 ? '#C49B5C' : level.index === 3 ? '#7D4A35' : '#586274';
  ctx.fillRect(0, floorY, CANVAS_WIDTH, 4);

  const tileW = 64;
  const tileStart = -(cameraX % tileW);
  for (let tx = tileStart; tx < CANVAS_WIDTH + tileW; tx += tileW) {
    if (level.index === 1) {
      // Checkered marble lounge tile edge
      const idx = Math.floor((tx + cameraX) / tileW);
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(235, 228, 215, 0.22)' : 'rgba(10, 10, 12, 0.3)';
      ctx.fillRect(tx, floorY + 4, tileW, 24);
    } else if (level.index === 2) {
      // Ornate gold-bordered blue sleeper carpet runner
      ctx.fillStyle = 'rgba(212, 163, 89, 0.24)';
      ctx.fillRect(tx, floorY + 12, tileW, 2);
      ctx.fillRect(tx + 28, floorY + 18, 6, 4);
    } else if (level.index === 3) {
      // Diamond steel plate grating
      ctx.fillStyle = 'rgba(212, 163, 89, 0.14)';
      ctx.fillRect(tx + 8, floorY + 10, 24, 3);
      ctx.fillRect(tx + 34, floorY + 22, 20, 3);
    } else {
      // Wet platform paving slabs
      ctx.fillStyle = 'rgba(200, 218, 236, 0.08)';
      ctx.fillRect(tx, floorY + 4, 2, 28);
    }
  }

  // 2027 touch: subtle swaying specular reflection pools on floor directly under ceiling lamps!
  const lampXs = getLampPositions(level, cameraX);
  const isRed = level.index === 3 && bossPhase >= 2;
  ctx.save();
  for (let i = 0; i < lampXs.length; i++) {
    const swayShift = Math.sin(time * 2.3 + i * 1.1) * 18;
    const rx = lampXs[i] + swayShift;
    const refl = ctx.createRadialGradient(rx, floorY + 18, 6, rx, floorY + 18, 105);
    const alpha = 0.15 * flickerValue;
    refl.addColorStop(
      0,
      isRed
        ? `rgba(239, 68, 68, ${alpha * 1.2})`
        : level.index === 2
        ? `rgba(186, 214, 244, ${alpha})`
        : `rgba(244, 204, 128, ${alpha})`
    );
    refl.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = refl;
    ctx.fillRect(rx - 110, floorY + 2, 220, 44);
  }
  ctx.restore();
}

function drawSwayingCeilingLamps(
  ctx: CanvasRenderingContext2D,
  level: LevelBlueprint,
  cameraX: number,
  time: number,
  flickerValue: number,
  bossPhase: 1 | 2 | 3
) {
  const ceilY = level.ceilingY;
  const floorY = level.floorY;
  const lampXs = getLampPositions(level, cameraX);
  const isRedAlert = level.index === 3 && bossPhase >= 2;

  for (let i = 0; i < lampXs.length; i++) {
    const lx = lampXs[i];
    const swayAmp = level.hasTrainSway ? (level.index === 3 ? 0.11 : 0.075) : 0.025;
    const angle = Math.sin(time * 2.3 + i * 1.1) * swayAmp;

    ctx.save();
    ctx.translate(lx, ceilY);
    ctx.rotate(angle);

    // Hanging rod & brass fixture canopy
    const rodLen = level.index === 2 ? 16 : 24;
    ctx.strokeStyle = '#3B2E22';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, rodLen);
    ctx.stroke();

    ctx.fillStyle = '#2B2118';
    ctx.fillRect(-13, rodLen - 3, 26, 7);

    // Volumetric swaying cone of light
    const coneAlpha = (isRedAlert ? 0.3 : 0.22) * flickerValue;
    const cone = ctx.createLinearGradient(0, rodLen + 4, 0, floorY - ceilY);
    cone.addColorStop(
      0,
      isRedAlert
        ? `rgba(239, 68, 68, ${coneAlpha})`
        : level.index === 2
        ? `rgba(195, 220, 245, ${coneAlpha * 0.85})`
        : `rgba(246, 209, 134, ${coneAlpha})`
    );
    cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(-12, rodLen + 4);
    ctx.lineTo(12, rodLen + 4);
    ctx.lineTo(132, floorY - ceilY);
    ctx.lineTo(-132, floorY - ceilY);
    ctx.closePath();
    ctx.fill();

    // Glowing glass globe
    ctx.fillStyle = isRedAlert ? '#FCA5A5' : level.index === 2 ? '#E2E8F0' : '#FEF3C7';
    ctx.globalAlpha = Math.max(0.28, flickerValue);
    ctx.beginPath();
    ctx.arc(0, rodLen + 8, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.restore();
  }
}

/**
 * LAYER 4 — FOREGROUND LAYER (1.24x parallax — scrolls FASTER than the player, partly in front of the action!)
 */
export function drawForegroundLayer(
  ctx: CanvasRenderingContext2D,
  level: LevelBlueprint,
  cameraX: number,
  time: number
) {
  const fgScroll = cameraX * 1.24;
  ctx.save();

  if (level.index === 0) {
    // Station foreground iron awning stanchions passing close to the camera
    const spacing = 680;
    const start = -(fgScroll % spacing);
    ctx.fillStyle = 'rgba(6, 8, 12, 0.72)';
    for (let x = start; x < CANVAS_WIDTH + spacing; x += spacing) {
      ctx.fillRect(x, 0, 34, CANVAS_HEIGHT);
      ctx.fillStyle = 'rgba(20, 26, 36, 0.35)';
      ctx.fillRect(x + 32, 0, 4, CANVAS_HEIGHT);
      ctx.fillStyle = 'rgba(6, 8, 12, 0.72)';
    }
  } else if (level.index === 1) {
    // Lounge foreground silhouettes: booth seat backs near bottom + brass grab poles
    const spacing = 560;
    const start = -(fgScroll % spacing);
    for (let x = start; x < CANVAS_WIDTH + spacing; x += spacing) {
      // Passing vertical brass grab pole
      ctx.fillStyle = 'rgba(12, 9, 8, 0.75)';
      ctx.fillRect(x, 0, 18, CANVAS_HEIGHT);
      ctx.fillStyle = 'rgba(196, 155, 92, 0.2)';
      ctx.fillRect(x + 14, 0, 3, CANVAS_HEIGHT);

      // Dark foreground velvet booth seat-back silhouette partially overlapping floor edge
      ctx.fillStyle = 'rgba(14, 8, 9, 0.82)';
      ctx.beginPath();
      ctx.roundRect(x + 210, CANVAS_HEIGHT - 175, 118, 190, [24, 24, 0, 0]);
      ctx.fill();
    }
  } else if (level.index === 2) {
    // Sleeper foreground silhouettes: poles + swaying hanging straps + draped curtain edges!
    const spacing = 480;
    const start = -(fgScroll % spacing);
    for (let i = -1; i < Math.ceil(CANVAS_WIDTH / spacing) + 2; i++) {
      const x = start + i * spacing;
      // Vertical grab pole
      ctx.fillStyle = 'rgba(8, 9, 13, 0.74)';
      ctx.fillRect(x, 0, 16, CANVAS_HEIGHT);
      ctx.fillStyle = 'rgba(170, 184, 204, 0.16)';
      ctx.fillRect(x + 13, 0, 2, CANVAS_HEIGHT);

      // Overhead rail & swaying commuter hanging straps
      const strapSwing = Math.sin(time * 3.1 + i) * 0.14;
      for (let s = 0; s < 2; s++) {
        const sx = x + 150 + s * 130;
        ctx.save();
        ctx.translate(sx, level.ceilingY + 6);
        ctx.rotate(strapSwing);
        ctx.strokeStyle = 'rgba(12, 13, 18, 0.84)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 56);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 72, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  } else {
    // Engine car foreground heavy steel stanchions & swaying hanging chain hooks
    const spacing = 620;
    const start = -(fgScroll % spacing);
    for (let i = -1; i < Math.ceil(CANVAS_WIDTH / spacing) + 2; i++) {
      const x = start + i * spacing;
      ctx.fillStyle = 'rgba(10, 8, 8, 0.76)';
      ctx.fillRect(x, 0, 28, CANVAS_HEIGHT);
      ctx.fillStyle = 'rgba(160, 96, 62, 0.18)';
      ctx.fillRect(x + 24, 0, 3, CANVAS_HEIGHT);

      // Swaying overhead engine hook chain
      const chainAngle = Math.sin(time * 3.6 + i * 1.4) * 0.12;
      ctx.save();
      ctx.translate(x + 290, 0);
      ctx.rotate(chainAngle);
      ctx.strokeStyle = 'rgba(16, 13, 12, 0.8)';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 145);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * ATMOSPHERE PASS:
 * - True dynamic darkness mask where ONLY the player's directional flashlight beam and swaying ceiling lamps light the scenery
 * - Thin floating fog & airborne dust motes lit up brightly wherever the flashlight beam touches them!
 */
export function drawLightingAndFlashlight(
  ctx: CanvasRenderingContext2D,
  level: LevelBlueprint,
  player: Player,
  cameraX: number,
  time: number,
  flickerValue: number,
  bossPhase: 1 | 2 | 3,
  nearestMonsterDist: number
) {
  const px = player.x + player.w / 2 - cameraX;
  const py = player.y + 44;
  const dir = player.facing;
  const beamBobY = Math.sin(player.animTime * 9) * (Math.abs(player.vx) > 20 ? 4 : 1.5);
  const originX = px + dir * 12;
  const originY = py + beamBobY;
  const beamLen = 470;
  const beamSpread = 152;

  // 1. Dynamic Darkness Mask (half-res offscreen canvas for smooth 60fps on phones)
  const mask = getLightMask();
  if (mask) {
    const { canvas: mc, ctx: mctx } = mask;
    const sx = LIGHT_W / CANVAS_WIDTH;
    const sy = LIGHT_H / CANVAS_HEIGHT;

    mctx.save();
    mctx.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, LIGHT_W, LIGHT_H);

    // Areas outside the flashlight & ceiling lights stay dim
    const baseDark = Math.min(0.84, level.ambientDarkness + 0.16 + (1 - flickerValue) * 0.2);
    mctx.fillStyle = `rgba(5, 7, 11, ${baseDark})`;
    mctx.fillRect(0, 0, LIGHT_W, LIGHT_H);

    // Carve light pools using destination-out
    mctx.globalCompositeOperation = 'destination-out';

    // 1a. Close personal rim glow around the player (so player silhouette stays legible in blackouts)
    const selfGrad = mctx.createRadialGradient(
      px * sx,
      py * sy,
      12,
      px * sx,
      py * sy,
      108 * sx
    );
    selfGrad.addColorStop(0, 'rgba(0, 0, 0, 0.96)');
    selfGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)');
    selfGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    mctx.fillStyle = selfGrad;
    mctx.beginPath();
    mctx.arc(px * sx, py * sy, 108 * sx, 0, Math.PI * 2);
    mctx.fill();

    // 1b. Directional Flashlight Beam lighting the scenery it touches!
    const tipX = (originX + dir * beamLen) * sx;
    const tipY = originY * sy;
    const beamGrad = mctx.createLinearGradient(originX * sx, originY * sy, tipX, tipY);
    beamGrad.addColorStop(0, 'rgba(0, 0, 0, 0.98)');
    beamGrad.addColorStop(0.58, 'rgba(0, 0, 0, 0.88)');
    beamGrad.addColorStop(0.86, 'rgba(0, 0, 0, 0.42)');
    beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    mctx.fillStyle = beamGrad;
    mctx.beginPath();
    mctx.moveTo(originX * sx, (originY - 12) * sy);
    mctx.lineTo(tipX, (originY - beamSpread) * sy);
    mctx.lineTo(tipX, (originY + beamSpread) * sy);
    mctx.lineTo(originX * sx, (originY + 12) * sy);
    mctx.closePath();
    mctx.fill();

    // 1c. Swaying ceiling lamp illumination pools
    const lampXs = getLampPositions(level, cameraX);
    for (let i = 0; i < lampXs.length; i++) {
      const swayShift = Math.sin(time * 2.3 + i * 1.1) * 18;
      const lx = (lampXs[i] + swayShift) * sx;
      const ly = (level.ceilingY + 135) * sy;
      const lRad = 155 * sx;
      const lg = mctx.createRadialGradient(lx, ly, 8, lx, ly, lRad);
      lg.addColorStop(0, `rgba(0, 0, 0, ${0.72 * flickerValue})`);
      lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      mctx.fillStyle = lg;
      mctx.beginPath();
      mctx.arc(lx, ly, lRad, 0, Math.PI * 2);
      mctx.fill();
    }

    mctx.restore();

    // Composite darkness mask smoothly over the scene
    ctx.drawImage(mc, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  // 2. Visible warm volumetric flashlight beam haze
  ctx.save();
  const hazeGrad = ctx.createLinearGradient(originX, originY, originX + dir * beamLen, originY);
  hazeGrad.addColorStop(0, 'rgba(254, 240, 198, 0.24)');
  hazeGrad.addColorStop(0.45, 'rgba(232, 198, 134, 0.11)');
  hazeGrad.addColorStop(1, 'rgba(232, 198, 134, 0)');
  ctx.fillStyle = hazeGrad;
  ctx.beginPath();
  ctx.moveTo(originX, originY - 10);
  ctx.lineTo(originX + dir * beamLen, originY - beamSpread * 0.92);
  ctx.lineTo(originX + dir * beamLen, originY + beamSpread * 0.92);
  ctx.lineTo(originX, originY + 10);
  ctx.closePath();
  ctx.fill();

  // 3. Thin airborne fog & floating dust motes — brightly illuminated inside the flashlight beam!
  // Thin drifting fog ribbons near the floor
  for (let f = 0; f < 3; f++) {
    const fx = (((f * 460 - time * (28 + f * 9) - cameraX * 0.45) % (CANVAS_WIDTH + 320)) + CANVAS_WIDTH + 320) % (CANVAS_WIDTH + 320) - 160;
    const fy = level.floorY - 46 - f * 22;
    const dxToBeam = (fx - originX) * dir;
    const inBeam = dxToBeam > 0 && dxToBeam < beamLen && Math.abs(fy - originY) < 120;
    const fogAlpha = inBeam ? 0.12 : 0.035;
    const fg = ctx.createRadialGradient(fx, fy, 12, fx, fy, 150);
    fg.addColorStop(0, inBeam ? `rgba(246, 224, 180, ${fogAlpha})` : `rgba(176, 190, 208, ${fogAlpha})`);
    fg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx - 150, fy - 70, 300, 140);
  }

  // Dust motes sparkling inside the flashlight cone
  for (const mote of DUST_POOL) {
    const mx = (((mote.x + time * mote.vx - cameraX * 0.6) % CANVAS_WIDTH) + CANVAS_WIDTH) % CANVAS_WIDTH;
    const my = mote.y + Math.sin(time * 1.4 + mote.phase) * 14;
    if (my < level.ceilingY + 10 || my > level.floorY - 8) continue;

    const along = (mx - originX) * dir;
    let lit = 0;
    if (along > 10 && along < beamLen) {
      const halfH = 12 + (along / beamLen) * beamSpread;
      const distY = Math.abs(my - originY);
      if (distY < halfH) {
        lit = (1 - along / beamLen) * (1 - distY / halfH);
      }
    }

    const alpha = 0.07 + lit * 0.72;
    ctx.fillStyle = lit > 0.08 ? `rgba(255, 241, 206, ${alpha})` : `rgba(190, 202, 218, ${alpha})`;
    ctx.beginPath();
    ctx.arc(mx, my, mote.r + lit * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slanted rain on outdoor Station Platform
  if (level.hasRain && level.index === 0) {
    ctx.strokeStyle = 'rgba(186, 206, 228, 0.16)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 36; i++) {
      const rx = ((i * 73 + time * 420) % (CANVAS_WIDTH + 120)) - 60;
      const ry = ((i * 59 + time * 760) % (CANVAS_HEIGHT + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 14, ry + 34);
      ctx.stroke();
    }
  }

  // 2027 Horror Proximity & Low-HP Vignette Tension (subtle heartbeat pulse when monster is close or at 1 HP)
  const closeThreat = nearestMonsterDist < 240 ? (1 - nearestMonsterDist / 240) * 0.16 : 0;
  if (player.hp === 1 || closeThreat > 0.02 || (level.index === 3 && bossPhase === 3)) {
    const pulse = (Math.sin(time * (player.hp === 1 ? 6.5 : 4.5)) + 1) * 0.5;
    const edgeAlpha =
      (player.hp === 1 ? 0.18 : 0.06) + closeThreat + pulse * (player.hp === 1 ? 0.14 : 0.08);
    const edgeGrad = ctx.createRadialGradient(
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2,
      CANVAS_WIDTH * 0.28,
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2,
      CANVAS_WIDTH * 0.66
    );
    edgeGrad.addColorStop(0, 'rgba(185, 28, 28, 0)');
    edgeGrad.addColorStop(1, `rgba(185, 28, 28, ${Math.min(0.42, edgeAlpha)})`);
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  ctx.restore();
}
