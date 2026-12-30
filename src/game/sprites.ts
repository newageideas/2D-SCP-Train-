import type { LoadedAssets } from './assets';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './levels';
import {
  drawFarLayer,
  drawForegroundLayer,
  drawLightingAndFlashlight,
  drawMiddleInteriorLayer,
  drawWindowLayer,
} from './scenery';
import type {
  Enemy,
  FloatingCallout,
  Interactable,
  LevelBlueprint,
  Particle,
  Platform,
  Player,
  Shockwave,
} from './types';

export interface RenderContextState {
  level: LevelBlueprint;
  assets: LoadedAssets;
  cameraX: number;
  time: number;
  flickerValue: number;
  shakeX: number;
  shakeY: number;
  player: Player;
  enemies: Enemy[];
  interactables: Interactable[];
  particles: Particle[];
  shockwaves: Shockwave[];
  callouts: FloatingCallout[];
  bossPhase: 1 | 2 | 3;
  activeDoorId: string | null;
  doorOpenProgress: number; // 0..1 sliding door animation
}

export function renderGameScene(ctx: CanvasRenderingContext2D, state: RenderContextState) {
  const { level, assets, cameraX, time, flickerValue, shakeX, shakeY } = state;

  ctx.save();
  ctx.fillStyle = '#07080B';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle train motion rumble sway + impact shake
  const trainVibrationY = level.hasTrainSway
    ? Math.sin(time * 5.2) * 1.4 + Math.sin(time * 24) * 0.45
    : 0;
  const trainVibrationX = level.hasTrainSway ? Math.cos(time * 18) * 0.35 : 0;
  ctx.translate(shakeX + trainVibrationX, shakeY + trainVibrationY);

  // LAYER 1: Far uploaded screenshot (0.16x parallax)
  drawFarLayer(ctx, level, assets, cameraX);

  // LAYER 2: Fast-moving night landscape through framed train windows
  drawWindowLayer(ctx, level, cameraX, time, state.bossPhase);

  // LAYER 3: Car-matched interior props, ceiling, floor reflections & swaying lamps
  drawMiddleInteriorLayer(ctx, level, cameraX, time, flickerValue, state.bossPhase);

  // WORLD ACTION PLANE (Platforms, Interactables, Sliding Doors, Monsters, Player)
  ctx.save();
  ctx.translate(-cameraX, 0);

  if (level.tutorialHints) {
    drawWorldHints(ctx, level, time);
  }

  for (const plat of level.platforms) {
    drawPlatform(ctx, plat, level.index);
  }

  for (const item of state.interactables) {
    const openProg = item.id === state.activeDoorId ? state.doorOpenProgress : 0;
    drawInteractable(ctx, item, state.player, time, openProg);
  }

  let nearestMonsterDist = 9999;
  const pcx = state.player.x + state.player.w / 2;
  for (const enemy of state.enemies) {
    if (enemy.state === 'dead') continue;
    const dist = Math.abs(pcx - (enemy.x + enemy.w / 2));
    if (dist < nearestMonsterDist) nearestMonsterDist = dist;
    drawEnemy(ctx, enemy, time);
  }

  drawPlayer(ctx, state.player, time);

  for (const sw of state.shockwaves) {
    drawShockwave(ctx, sw);
  }

  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, (p.life / p.maxLife) * p.alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const c of state.callouts) {
    const progress = 1 - c.life / c.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - progress * progress);
    ctx.font = '700 18px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#090B0E';
    ctx.fillText(c.text, c.x + 2, c.y + 2);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, c.x, c.y);
    ctx.restore();
  }

  ctx.restore();

  // LAYER 4: Fast-scrolling dark foreground shapes partly in front of the action (1.24x parallax)
  drawForegroundLayer(ctx, level, cameraX, time);

  // ATMOSPHERE: True flashlight lighting mask, volumetric beam, illuminated dust & fog
  drawLightingAndFlashlight(
    ctx,
    level,
    state.player,
    cameraX,
    time,
    flickerValue,
    state.bossPhase,
    nearestMonsterDist
  );

  // Smooth fade-to-black curtain during final 35% of sliding door walk-through
  if (state.doorOpenProgress > 0.65) {
    const fade = Math.min(1, (state.doorOpenProgress - 0.65) / 0.35);
    ctx.fillStyle = `rgba(6, 7, 10, ${fade})`;
    ctx.fillRect(-20, -20, CANVAS_WIDTH + 40, CANVAS_HEIGHT + 40);
  }

  ctx.restore();
}

function drawWorldHints(ctx: CanvasRenderingContext2D, level: LevelBlueprint, time: number) {
  if (!level.tutorialHints) return;
  for (const hint of level.tutorialHints) {
    const floatY = Math.sin(time * 2.2 + hint.x * 0.01) * 3;
    ctx.save();
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    const textW = ctx.measureText(hint.text).width;
    const boxW = textW + 28;
    const boxH = 34;
    const bx = hint.x - boxW / 2;
    const by = 290 + floatY;

    ctx.fillStyle = 'rgba(9, 11, 14, 0.78)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = 'rgba(212, 163, 89, 0.38)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, boxW, boxH);

    ctx.fillStyle = '#EAE4D9';
    ctx.fillText(hint.text, hint.x, by + 22);
    ctx.restore();
  }
}

function drawPlatform(ctx: CanvasRenderingContext2D, p: Platform, levelIndex: number) {
  ctx.save();
  if (p.kind === 'crate') {
    ctx.fillStyle = '#2B1F19';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#3E2B20';
    ctx.fillRect(p.x + 4, p.y + 4, p.w - 8, 12);
    ctx.fillStyle = '#B88A44';
    ctx.fillRect(p.x, p.y, p.w, 4);
    ctx.fillRect(p.x + 14, p.y, 6, p.h);
    ctx.fillRect(p.x + p.w - 20, p.y, 6, p.h);
    ctx.strokeStyle = '#0B0908';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  } else if (p.kind === 'bar') {
    ctx.fillStyle = '#2D1A15';
    ctx.fillRect(p.x + 4, p.y + 10, p.w - 8, p.h - 10);
    ctx.fillStyle = '#CFC7BA';
    ctx.fillRect(p.x, p.y, p.w, 11);
    ctx.fillStyle = '#9E7740';
    ctx.fillRect(p.x + 2, p.y + 11, p.w - 4, 4);
    ctx.fillStyle = '#A67C3E';
    ctx.fillRect(p.x + 10, p.y + p.h - 14, p.w - 20, 4);
  } else if (p.kind === 'bench') {
    ctx.fillStyle = levelIndex === 2 ? '#2B1A20' : '#242A32';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = levelIndex === 2 ? '#6B2129' : '#3B424D';
    ctx.fillRect(p.x + 2, p.y + 2, p.w - 4, 14);
    ctx.fillStyle = '#B88A44';
    ctx.fillRect(p.x, p.y, p.w, 3);
  } else if (p.kind === 'catwalk') {
    ctx.fillStyle = '#332C28';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#B86A3B';
    ctx.fillRect(p.x, p.y, p.w, 5);
    ctx.strokeStyle = '#151211';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#8C5B3C';
    for (let rx = p.x + 12; rx < p.x + p.w - 8; rx += 22) {
      ctx.fillRect(rx, p.y + 10, 4, 4);
    }
  } else {
    ctx.fillStyle = '#2A2D33';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#A6834D';
    ctx.fillRect(p.x, p.y, p.w, 5);
  }
  ctx.restore();
}

function drawInteractable(
  ctx: CanvasRenderingContext2D,
  item: Interactable,
  player: Player,
  time: number,
  doorOpenProgress: number
) {
  const pulse = (Math.sin(time * 4.5) + 1) * 0.5;
  const dist = Math.abs(player.x + player.w / 2 - (item.x + item.w / 2));
  const inRange = dist < 110;

  ctx.save();
  if (item.kind === 'weapon') {
    if (!item.activated) {
      ctx.fillStyle = '#2A1F18';
      ctx.fillRect(item.x + 8, item.y + 34, 48, 36);
      ctx.save();
      ctx.translate(item.x + 32, item.y + 26 + Math.sin(time * 3) * 3);
      ctx.rotate(-0.45);
      ctx.fillStyle = '#9BA4B0';
      ctx.fillRect(-30, -4, 60, 8);
      ctx.fillStyle = '#D4A359';
      ctx.fillRect(-26, -5, 16, 10);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(16, -6, 14, 12);
      ctx.restore();

      ctx.strokeStyle = `rgba(212, 163, 89, ${0.35 + pulse * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(item.x + 32, item.y + 26, 26 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (item.kind === 'breaker' || item.kind === 'lever') {
    ctx.fillStyle = '#21242B';
    ctx.fillRect(item.x + 8, item.y, 48, 72);
    ctx.strokeStyle = item.activated ? '#22C55E' : '#D4A359';
    ctx.lineWidth = 2;
    ctx.strokeRect(item.x + 8, item.y, 48, 72);

    ctx.fillStyle = item.activated ? '#22C55E' : '#DC2626';
    ctx.beginPath();
    ctx.arc(item.x + 32, item.y + 18, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#D4A359';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(item.x + 32, item.y + 44);
    ctx.lineTo(item.x + (item.activated ? 54 : 12), item.y + (item.activated ? 26 : 56));
    ctx.stroke();
  } else if (item.kind === 'door') {
    // Sliding twin vestibule doors between train cars!
    const slideAmt = Math.min(1, doorOpenProgress * 1.45) * (item.w * 0.44);

    // Interior vestibule doorway glowing behind sliding panels
    ctx.fillStyle = '#0A0B0F';
    ctx.fillRect(item.x, item.y, item.w, item.h);

    if (doorOpenProgress > 0.01) {
      const spill = ctx.createLinearGradient(item.x, item.y, item.x, item.y + item.h);
      spill.addColorStop(0, `rgba(244, 212, 146, ${0.42 + doorOpenProgress * 0.42})`);
      spill.addColorStop(1, `rgba(212, 163, 89, ${0.18 + doorOpenProgress * 0.3})`);
      ctx.fillStyle = spill;
      ctx.fillRect(item.x + 4, item.y + 4, item.w - 8, item.h - 4);
    }

    // Clip sliding door panels inside frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(item.x, item.y, item.w, item.h);
    ctx.clip();

    const halfW = item.w / 2;
    // Left sliding panel
    ctx.fillStyle = '#241812';
    ctx.fillRect(item.x - slideAmt, item.y, halfW, item.h);
    ctx.strokeStyle = '#9E7840';
    ctx.lineWidth = 2;
    ctx.strokeRect(item.x - slideAmt + 2, item.y + 2, halfW - 3, item.h - 4);
    ctx.fillStyle = 'rgba(212, 163, 89, 0.22)';
    ctx.fillRect(item.x - slideAmt + 10, item.y + 20, halfW - 18, 52);

    // Right sliding panel
    ctx.fillStyle = '#241812';
    ctx.fillRect(item.x + halfW + slideAmt, item.y, halfW, item.h);
    ctx.strokeStyle = '#9E7840';
    ctx.lineWidth = 2;
    ctx.strokeRect(item.x + halfW + slideAmt + 1, item.y + 2, halfW - 3, item.h - 4);
    ctx.fillStyle = 'rgba(212, 163, 89, 0.22)';
    ctx.fillRect(item.x + halfW + slideAmt + 8, item.y + 20, halfW - 18, 52);
    ctx.restore();

    // Heavy brass outer bulkhead frame
    ctx.strokeStyle = item.activated || doorOpenProgress > 0 ? '#22C55E' : '#B88A44';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(item.x, item.y, item.w, item.h);

    // Overhead signal light
    ctx.fillStyle = doorOpenProgress > 0 ? '#22C55E' : '#D4A359';
    ctx.globalAlpha = 0.5 + pulse * 0.45;
    ctx.beginPath();
    ctx.arc(item.x + item.w / 2, item.y - 12, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (item.kind === 'brake') {
    ctx.fillStyle = '#1B1D21';
    ctx.fillRect(item.x, item.y + 28, item.w, item.h - 28);
    ctx.strokeStyle = '#735838';
    ctx.lineWidth = 2;
    ctx.strokeRect(item.x, item.y + 28, item.w, item.h - 28);

    for (let g = 0; g < 3; g++) {
      ctx.fillStyle = '#121316';
      ctx.beginPath();
      ctx.arc(item.x + 22 + g * 26, item.y + 54, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#C49B5C';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(item.x + 48, item.y + 28);
    ctx.lineTo(item.x + 48, item.y - 6);
    ctx.stroke();
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(item.x + 28, item.y - 12, 40, 10);
  }

  if (inRange && !item.activated && doorOpenProgress === 0) {
    const label = `[E] ${item.prompt}`;
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width;
    const px = item.x + item.w / 2;
    const py = item.y - 28 + Math.sin(time * 5) * 3;
    ctx.fillStyle = 'rgba(9, 11, 14, 0.88)';
    ctx.fillRect(px - tw / 2 - 12, py - 18, tw + 24, 26);
    ctx.strokeStyle = '#D4A359';
    ctx.lineWidth = 1;
    ctx.strokeRect(px - tw / 2 - 12, py - 18, tw + 24, 26);
    ctx.fillStyle = '#F5E7CE';
    ctx.fillText(label, px, py);
  }

  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, p: Player, time: number) {
  ctx.save();
  const cx = p.x + p.w / 2;
  const bottomY = p.y + p.h;

  if (p.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0) {
    ctx.globalAlpha = 0.48;
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.ellipse(cx, bottomY - 1, 24, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  const speedRatio = Math.min(1, Math.abs(p.vx) / 310);
  const stride = p.onGround ? Math.sin(p.animTime * 11) * speedRatio : 0.65;
  const bob = p.onGround ? Math.abs(Math.cos(p.animTime * 11)) * speedRatio * 3.5 : 0;

  ctx.translate(cx, bottomY - bob);
  ctx.scale(p.facing, 1);

  if (p.closeDodgeTimer > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 163, 89, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -48, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Back leg
  ctx.save();
  ctx.translate(-4, -36);
  ctx.rotate(-stride * 0.55);
  ctx.fillStyle = '#181A20';
  ctx.fillRect(-5, 0, 10, 32);
  ctx.fillStyle = '#2A201A';
  ctx.fillRect(-5, 28, 13, 8);
  ctx.restore();

  // Front leg
  ctx.save();
  ctx.translate(4, -36);
  ctx.rotate(stride * 0.55);
  ctx.fillStyle = '#22262F';
  ctx.fillRect(-5, 0, 10, 32);
  ctx.fillStyle = '#382921';
  ctx.fillRect(-5, 28, 14, 8);
  ctx.restore();

  // Coat
  ctx.fillStyle = p.hurtTimer > 0 ? '#7F1D1D' : '#1E2128';
  ctx.beginPath();
  ctx.moveTo(-14, -66);
  ctx.lineTo(13, -66);
  ctx.lineTo(15 + stride * 3, -24);
  ctx.lineTo(-18 - stride * 5, -24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#2B303A';
  ctx.fillRect(-13, -68, 26, 26);
  ctx.fillStyle = '#D4A359';
  ctx.fillRect(6, -58, 4, 4);
  ctx.fillRect(6, -48, 4, 4);

  // Flashlight arm aimed forward
  ctx.save();
  ctx.translate(2, -56);
  ctx.fillStyle = '#17191F';
  ctx.fillRect(-4, -3, 16, 7);
  // Brass/steel flashlight barrel & glowing lens
  ctx.fillStyle = '#525866';
  ctx.fillRect(9, -4, 12, 6);
  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(20, -4, 3, 6);
  ctx.restore();

  // Head & blonde hair
  ctx.fillStyle = '#E6C2A3';
  ctx.beginPath();
  ctx.arc(1, -78, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#D6B374';
  ctx.beginPath();
  ctx.arc(-1, -80, 11.5, Math.PI * 0.85, Math.PI * 2.08);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-8, -82);
  ctx.quadraticCurveTo(-18 - speedRatio * 5, -72, -14 - stride * 4, -58);
  ctx.lineTo(-5, -64);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#111317';
  ctx.fillRect(5, -80, 3, 3);

  // Front weapon arm + Coupling Iron
  const attacking = p.attackTimer > 0;
  const attackProgress = attacking ? 1 - p.attackTimer / p.attackDuration : 0;

  ctx.save();
  ctx.translate(6, -60);
  if (attacking) {
    const swingAngle = -1.65 + attackProgress * 3.1;
    ctx.rotate(swingAngle);
  } else {
    ctx.rotate(-0.25 + stride * 0.25);
  }

  ctx.fillStyle = '#252932';
  ctx.fillRect(-4, 0, 8, 24);
  ctx.fillStyle = '#E6C2A3';
  ctx.fillRect(-3, 22, 6, 6);

  if (p.hasWeapon) {
    ctx.fillStyle = '#9CA3AF';
    ctx.fillRect(0, 22, 42, 6);
    ctx.fillStyle = '#D4A359';
    ctx.fillRect(0, 21, 12, 8);
    ctx.fillStyle = '#E5E7EB';
    ctx.fillRect(34, 19, 10, 11);
  }
  ctx.restore();

  if (attacking && p.hasWeapon && attackProgress > 0.12 && attackProgress < 0.88) {
    ctx.save();
    const arcAlpha = Math.sin(attackProgress * Math.PI) * 0.85;
    ctx.strokeStyle =
      p.closeDodgeTimer > 0
        ? `rgba(245, 197, 99, ${arcAlpha})`
        : `rgba(235, 228, 217, ${arcAlpha})`;
    ctx.lineWidth = p.closeDodgeTimer > 0 ? 10 : 7;
    ctx.beginPath();
    ctx.arc(14, -52, 54, -1.25, 0.95);
    ctx.stroke();

    ctx.strokeStyle = `rgba(212, 163, 89, ${arcAlpha * 0.55})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(14, -52, 42, -1.1, 0.85);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number) {
  ctx.save();
  const cx = e.x + e.w / 2;
  const bottomY = e.y + e.h;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.beginPath();
  ctx.ellipse(cx, bottomY - 1, e.w * 0.45, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  if (e.kind === 'hollow') {
    drawHollowSprite(ctx, e, cx, bottomY, time);
  } else if (e.kind === 'crawler') {
    drawCrawlerSprite(ctx, e, cx, bottomY, time);
  } else {
    drawCreatureSprite(ctx, e, cx, bottomY, time);
  }

  if (e.kind !== 'boss' && e.kind !== 'stalker' && e.hp < e.maxHp) {
    const barW = 42;
    const bx = cx - barW / 2;
    const by = e.y - 16;
    ctx.fillStyle = 'rgba(9, 11, 14, 0.8)';
    ctx.fillRect(bx, by, barW, 5);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(bx, by, barW * (e.hp / e.maxHp), 5);
  }

  ctx.restore();
}

function drawHollowSprite(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  cx: number,
  bottomY: number,
  time: number
) {
  const sway = Math.sin(time * 5 + e.x * 0.02) * 3;
  const isWindup = e.state === 'windup';
  const isAttack = e.state === 'attack';

  ctx.save();
  ctx.translate(cx, bottomY);
  ctx.scale(e.facing, 1);

  const bodyColor = e.hitFlash > 0 ? '#EAE4D9' : e.state === 'stagger' ? '#3B2828' : '#121318';
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(-16, -78);
  ctx.lineTo(14, -76);
  ctx.lineTo(20 + sway, -6);
  ctx.lineTo(4, -14);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-20 - sway, -10);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(1, -86, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isWindup || isAttack ? '#F87171' : '#E2E8F0';
  ctx.fillRect(3, -89, 5, 3);
  if (isWindup) {
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(6, -88, 14, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(8, -66);
  const armAngle = isWindup ? -1.4 : isAttack ? 0.35 : -0.3 + Math.sin(time * 6) * 0.15;
  ctx.rotate(armAngle);
  ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : '#1B1D24';
  ctx.fillRect(0, -4, isAttack ? 44 : 30, 8);
  ctx.fillStyle = isAttack ? '#EF4444' : '#94A3B8';
  ctx.fillRect(isAttack ? 42 : 28, -5, 8, 3);
  ctx.fillRect(isAttack ? 42 : 28, 1, 8, 3);
  ctx.restore();

  ctx.restore();
}

function drawCrawlerSprite(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  cx: number,
  bottomY: number,
  time: number
) {
  const scuttle = Math.sin(time * 16 + e.x * 0.05);
  const isWindup = e.state === 'windup';
  const isAttack = e.state === 'attack' || e.state === 'leap';

  ctx.save();
  ctx.translate(cx, bottomY);
  ctx.scale(e.facing, 1);

  ctx.strokeStyle = e.hitFlash > 0 ? '#F8FAFC' : '#181417';
  ctx.lineWidth = 5;
  for (let i = -1; i <= 1; i++) {
    const legLift = i === 0 ? -scuttle * 6 : scuttle * 6;
    ctx.beginPath();
    ctx.moveTo(i * 12, -26);
    ctx.lineTo(i * 22 + 6, -38 + legLift);
    ctx.lineTo(i * 28 + 10, -2);
    ctx.stroke();
  }

  ctx.fillStyle = e.hitFlash > 0 ? '#F8FAFC' : '#191418';
  ctx.beginPath();
  ctx.ellipse(0, -28, 28, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2A1E24';
  ctx.beginPath();
  ctx.moveTo(-22, -36);
  ctx.lineTo(-10, -48);
  ctx.lineTo(0, -39);
  ctx.lineTo(12, -47);
  ctx.lineTo(22, -32);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#EF4444';
  ctx.shadowColor = '#EF4444';
  ctx.shadowBlur = isWindup ? 14 : 7;
  ctx.beginPath();
  ctx.arc(16, -31, isWindup ? 4.5 : 3.2, 0, Math.PI * 2);
  ctx.arc(24, -30, isWindup ? 4.5 : 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  if (isAttack || isWindup) {
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(22, -20);
    ctx.lineTo(42, isWindup ? -34 : -14);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCreatureSprite(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  cx: number,
  bottomY: number,
  time: number
) {
  const phase = e.bossPhase ?? 1;
  const hover = Math.sin(time * (3.2 + phase * 1.1)) * 7;
  const isWindup = e.state === 'windup';
  const isAttack = e.state === 'attack';
  const isStagger = e.state === 'stagger';
  const isRoar = e.state === 'roar';

  const eyeColor =
    phase === 3 || isWindup || isRoar
      ? '#FF3B30'
      : phase === 2
      ? '#F59E0B'
      : '#F8FAFC';

  ctx.save();
  ctx.translate(cx, bottomY - 12 + hover);
  ctx.scale(e.facing, 1);

  for (let i = 0; i < 6; i++) {
    const wave = Math.sin(time * (4.5 + i) + i * 1.4) * (12 + phase * 4);
    const len = 55 + i * 16;
    ctx.fillStyle =
      e.hitFlash > 0
        ? 'rgba(240, 234, 224, 0.45)'
        : `rgba(10, 11, 15, ${0.58 - i * 0.07})`;
    ctx.beginPath();
    ctx.moveTo(-10, -108 + i * 15);
    ctx.quadraticCurveTo(-len * 0.55, -118 + i * 15 + wave, -len, -98 + i * 16 - wave * 0.5);
    ctx.quadraticCurveTo(-len * 0.5, -86 + i * 15 + wave, -8, -86 + i * 14);
    ctx.closePath();
    ctx.fill();
  }

  const bodyFill = e.hitFlash > 0 ? '#F3ECE0' : isStagger ? '#2A1D22' : '#0D0E12';
  ctx.fillStyle = bodyFill;
  ctx.beginPath();
  ctx.moveTo(-26, -124);
  ctx.lineTo(28, -120);
  ctx.quadraticCurveTo(36, -68, 18, -10);
  ctx.lineTo(-4, -22);
  ctx.lineTo(-28, -6);
  ctx.quadraticCurveTo(-36, -64, -26, -124);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = phase === 3 ? 'rgba(220, 38, 38, 0.45)' : 'rgba(180, 195, 215, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = bodyFill;
  ctx.beginPath();
  ctx.arc(6, -138, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = e.hitFlash > 0 ? '#FFFFFF' : '#1A1C24';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, -152);
  ctx.quadraticCurveTo(-26, -176, -12, -192);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(16, -152);
  ctx.quadraticCurveTo(36, -174, 24, -190);
  ctx.stroke();

  ctx.fillStyle = eyeColor;
  ctx.shadowColor = eyeColor;
  ctx.shadowBlur = isWindup || isRoar ? 20 : 11;
  ctx.beginPath();
  ctx.ellipse(12, -140, 5, 3, -0.15, 0, Math.PI * 2);
  ctx.ellipse(22, -139, 4.5, 2.8, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.save();
  ctx.translate(18, -110);
  let armRot = -0.35 + Math.sin(time * 4) * 0.12;
  if (isWindup) armRot = -1.65;
  else if (isAttack) armRot = 0.45;
  else if (isStagger) armRot = 0.9;
  else if (isRoar) armRot = -1.2;

  ctx.rotate(armRot);
  ctx.fillStyle = bodyFill;
  ctx.fillRect(-6, -7, 66, 14);

  ctx.strokeStyle = isWindup || isAttack ? '#EF4444' : '#94A3B8';
  ctx.lineWidth = 3;
  for (let c = -1; c <= 1; c++) {
    ctx.beginPath();
    ctx.moveTo(58, c * 5);
    ctx.lineTo(76, c * 10 + 4);
    ctx.stroke();
  }
  ctx.restore();

  if (isWindup) {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(24, -84, 72, -1.1, 1.0);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (isAttack) {
    ctx.strokeStyle = phase >= 2 ? 'rgba(239, 68, 68, 0.75)' : 'rgba(226, 232, 240, 0.68)';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(26, -82, 76, -1.2, 0.9);
    ctx.stroke();
  }

  if (isStagger) {
    ctx.strokeStyle = 'rgba(212, 163, 89, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(6, -138, 34 + Math.sin(time * 14) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawShockwave(ctx: CanvasRenderingContext2D, sw: Shockwave) {
  const alpha = Math.max(0, sw.life / sw.maxLife);
  ctx.save();
  ctx.fillStyle = `rgba(220, 38, 38, ${alpha * 0.45})`;
  ctx.strokeStyle = `rgba(252, 165, 165, ${alpha * 0.9})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sw.x, sw.y, sw.radius, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
