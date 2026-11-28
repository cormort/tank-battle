// 坦克精靈預渲染、勢力外觀映射與護盾特效（從 index.html 抽離）。

import { drawRotated } from './wh40k-art.js';

export const ENEMY_FACTIONS = ['chaos', 'ork', 'aeldari', 'tyranid', 'necron'];
export const SPECIAL_ART = {
  SNIPER: 'gaga_sniper',
  ENGINEER: 'gaga_engineer',
  INTERFERER: 'gaga_interferer',
  GUARD: 'gaga_guard',
  MINELAYER: 'gaga_minelayer',
};
export const FACTION_INFANTRY = {
  chaos: ['gaga_poxwalker'],
  ork: ['gaga_ork_boy'],
  tyranid: ['gaga_genestealer', 'gaga_hormagaunt', 'gaga_termagant'],
};

const TANK_PALETTES = {
  PLAYER:  { main: '#d4a72c', light: '#fce560', dark: '#7a5a14' },
  FAST:    { main: '#dcdce8', light: '#ffffff', dark: '#6a6a78' },
  HEAVY:   { main: '#5a8acc', light: '#9ec0ff', dark: '#1c3a6a' },
  SUICIDE: { main: '#e84418', light: '#ff8c4a', dark: '#7a1a04' },
  BOSS:    { main: '#a02020', light: '#e84040', dark: '#400000' },
  DEFAULT: { main: '#b8b8b8', light: '#e8e8e8', dark: '#4a4a4a' },
};

export function buildTankSprite(type, aimDir, phase, s, dirs = { UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3 }, doc = document) {
  const cv = doc.createElement('canvas');
  cv.width = Math.ceil(s) + 1;
  cv.height = Math.ceil(s) + 1;
  const c2 = cv.getContext('2d');

  const { main: colMain, light: colLight, dark: colDark } = TANK_PALETTES[type] || TANK_PALETTES.DEFAULT;
  const x = 0, y = 0;
  const cx = s / 2;
  const cy = s / 2;
  const isHoriz = aimDir === dirs.LEFT || aimDir === dirs.RIGHT;

  const trackW = Math.max(3, (s / 7) | 0);
  const seg = Math.max(2, (s / 6) | 0);
  const trackOffset = phase === 0 ? 0 : 1;

  c2.fillStyle = colDark;
  if (isHoriz) {
    c2.fillRect(x, y, s, trackW);
    c2.fillRect(x, y + s - trackW, s, trackW);
    c2.fillStyle = colMain;
    for (let i = trackOffset ? 0 : seg; i < s; i += seg * 2) {
      c2.fillRect(x + i, y, seg, trackW);
      c2.fillRect(x + i, y + s - trackW, seg, trackW);
    }
  } else {
    c2.fillRect(x, y, trackW, s);
    c2.fillRect(x + s - trackW, y, trackW, s);
    c2.fillStyle = colMain;
    for (let i = trackOffset ? 0 : seg; i < s; i += seg * 2) {
      c2.fillRect(x, y + i, trackW, seg);
      c2.fillRect(x + s - trackW, y + i, trackW, seg);
    }
  }

  const bodyPad = trackW + 1;
  c2.fillStyle = colMain;
  c2.fillRect(x + bodyPad, y + bodyPad, s - bodyPad * 2, s - bodyPad * 2);

  c2.fillStyle = colLight;
  if (isHoriz) {
    c2.fillRect(x + bodyPad, y + bodyPad, s - bodyPad * 2, 1);
  } else {
    c2.fillRect(x + bodyPad, y + bodyPad, 1, s - bodyPad * 2);
  }

  const turretSize = Math.max(6, (s * 0.45) | 0);
  const tx = (cx - turretSize / 2) | 0;
  const ty = (cy - turretSize / 2) | 0;
  c2.fillStyle = colMain;
  c2.fillRect(tx, ty, turretSize, turretSize);
  c2.fillStyle = colLight;
  c2.fillRect(tx, ty, turretSize, 1);
  c2.fillRect(tx, ty, 1, turretSize);
  c2.fillStyle = colDark;
  c2.fillRect(tx, ty + turretSize - 1, turretSize, 1);
  c2.fillRect(tx + turretSize - 1, ty, 1, turretSize);

  const barrelW = Math.max(2, (s / 8) | 0);
  c2.fillStyle = colLight;
  if (aimDir === dirs.UP) {
    c2.fillRect((cx - barrelW / 2) | 0, y, barrelW, (cy - y) | 0);
  } else if (aimDir === dirs.DOWN) {
    c2.fillRect((cx - barrelW / 2) | 0, cy | 0, barrelW, (y + s - cy) | 0);
  } else if (aimDir === dirs.LEFT) {
    c2.fillRect(x, (cy - barrelW / 2) | 0, (cx - x) | 0, barrelW);
  } else {
    c2.fillRect(cx | 0, (cy - barrelW / 2) | 0, (x + s - cx) | 0, barrelW);
  }

  if (type === 'BOSS') {
    c2.fillStyle = colDark;
    c2.fillRect((cx - 2) | 0, (cy - 2) | 0, 4, 4);
  }

  return cv;
}

export function makeTankArtRenderer({ ctx, getGame, art, artData, progress, config }) {
  let tankVisualCounter = 0;

  function nextVisualIdx() {
    return tankVisualCounter++;
  }

  function enemyFaction() {
    const lvl = Math.max(1, getGame().level | 0);
    const n = lvl - Math.floor(lvl / config.GAMEPLAY.BOSS_LEVEL_INTERVAL);
    return ENEMY_FACTIONS[(n - 1) % ENEMY_FACTIONS.length];
  }

  function isUprightArt(t) {
    return !t.isPlayer && (
      !!SPECIAL_ART[t.type] ||
      (t.type === 'NORMAL' && t.visualIdx % 3 === 2 && !!FACTION_INFANTRY[enemyFaction()])
    );
  }

  function tankArtKey(t) {
    if (t.isPlayer) return progress.skin();
    if (t.type === 'BOSS') return 'boss_' + String(t.bossType || 'SIEGE').toLowerCase();
    if (SPECIAL_ART[t.type]) return SPECIAL_ART[t.type];
    const faction = enemyFaction();
    if (isUprightArt(t)) {
      const list = FACTION_INFANTRY[faction];
      return list[((t.visualIdx / 3) | 0) % list.length];
    }
    const role = (t.type === 'FAST' || t.type === 'HEAVY' || t.type === 'SUICIDE') ? t.type.toLowerCase() : 'normal';
    return (faction + '_' + role) in artData ? faction + '_' + role : 'tank_' + role;
  }

  function tankArt(t) {
    return art(tankArtKey(t)) || (t.isPlayer ? art('tank_player') : art('tank_normal'));
  }

  function drawNESShield(x, y, size) {
    const fc = getGame().frameCount;
    const phase = (fc >> 1) & 1;
    const shieldImg = art('shield');
    if (shieldImg) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = phase ? 0.9 : 0.6;
      drawRotated(ctx, shieldImg, x + size / 2, y + size / 2, size * 1.7, size * 1.7, fc * 0.05);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.fillStyle = phase ? '#ffffff' : '#74c0fc';
    const t = 2;
    if (phase) {
      ctx.fillRect(x + size / 2 - t / 2, y - 2, t, size + 4);
      ctx.fillRect(x - 2, y + size / 2 - t / 2, size + 4, t);
    } else {
      ctx.fillRect(x, y, t, t);
      ctx.fillRect(x + size - t, y, t, t);
      ctx.fillRect(x, y + size - t, t, t);
      ctx.fillRect(x + size - t, y + size - t, t, t);
      ctx.fillRect(x + size / 2 - t / 2, y - 2, t, t);
      ctx.fillRect(x + size / 2 - t / 2, y + size, t, t);
      ctx.fillRect(x - 2, y + size / 2 - t / 2, t, t);
      ctx.fillRect(x + size, y + size / 2 - t / 2, t, t);
    }
    ctx.restore();
  }

  return { nextVisualIdx, enemyFaction, isUprightArt, tankArtKey, tankArt, drawNESShield };
}
