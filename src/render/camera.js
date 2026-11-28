// 鏡頭追蹤與小地圖渲染（從 index.html 抽離，快取離屏 context 與角落座標）。

import { rectsOverlap } from '../core/utils.js';

export function makeCameraAndMinimap({ ctx, staticCanvas, doc, W, H, TILE, CAM_ZOOM, RENDER_SCALE, WATER, getGame }) {
  const cam = { x: 0, y: 0 };
  const MINI = 104;
  const MINI_PAD = 6;
  const MINI_CORNERS = [
    [W - MINI - MINI_PAD, MINI_PAD],
    [MINI_PAD, MINI_PAD],
    [W - MINI - MINI_PAD, H - MINI - MINI_PAD],
    [MINI_PAD, H - MINI - MINI_PAD],
  ];

  const miniCanvas = doc.createElement('canvas');
  miniCanvas.width = miniCanvas.height = MINI * RENDER_SCALE;
  const miniCtx = miniCanvas.getContext('2d');
  let miniBakedFrame = -999;
  let miniCorner = 0;

  function updateCamera() {
    const game = getGame();
    const vw = W / CAM_ZOOM;
    const vh = H / CAM_ZOOM;
    const p = game.player;
    const fx = p ? p.x + p.size / 2 : W / 2;
    const fy = p ? p.y + p.size / 2 : H / 2;
    cam.x = Math.max(0, Math.min(W - vw, fx - vw / 2));
    cam.y = Math.max(0, Math.min(H - vh, fy - vh / 2));
  }

  function drawMinimap() {
    const game = getGame();
    const p = game.player;
    const k = MINI / W;
    if (game.frameCount - miniBakedFrame >= 30 || game.frameCount < miniBakedFrame) {
      miniCtx.drawImage(staticCanvas, 0, 0, miniCanvas.width, miniCanvas.height);
      const s = RENDER_SCALE * k;
      for (const f of game.forestTiles) {
        miniCtx.fillStyle = '#1f6b2a';
        miniCtx.fillRect(f.x * s, f.y * s, TILE * s, TILE * s);
      }
      for (const d of game.dynamicTiles) {
        miniCtx.fillStyle = d.type === WATER ? '#2aa6a0' : '#ffd700';
        miniCtx.fillRect(d.x * s, d.y * s, TILE * s, TILE * s);
      }
      miniBakedFrame = game.frameCount;
    }

    if (p) {
      const ps = p.size * CAM_ZOOM;
      const psx = (p.x - cam.x) * CAM_ZOOM;
      const psy = (p.y - cam.y) * CAM_ZOOM;
      const covers = ([cx, cy]) => rectsOverlap(cx - 10, cy - 10, MINI + 20, MINI + 20, psx, psy, ps, ps);
      if (covers(MINI_CORNERS[miniCorner])) {
        const free = MINI_CORNERS.findIndex((c) => !covers(c));
        if (free >= 0) miniCorner = free;
      }
    }

    const [mx, my] = MINI_CORNERS[miniCorner];
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#000';
    ctx.fillRect(mx - 2, my - 2, MINI + 4, MINI + 4);
    ctx.drawImage(miniCanvas, mx, my, MINI, MINI);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#ff3b3b';
    for (const e of game.enemies) {
      if (e.alive) {
        const sz = e.type === 'BOSS' ? 6 : 4;
        ctx.fillRect(mx + (e.x + e.size / 2) * k - 2, my + (e.y + e.size / 2) * k - 2, sz, sz);
      }
    }
    ctx.fillStyle = '#ffe14d';
    for (const pu of game.powerUps) {
      if (pu.alive) ctx.fillRect(mx + pu.x * k - 1.5, my + pu.y * k - 1.5, 3, 3);
    }
    if (p && p.alive) {
      ctx.fillStyle = '#4dff6a';
      ctx.fillRect(mx + (p.x + p.size / 2) * k - 2.5, my + (p.y + p.size / 2) * k - 2.5, 5, 5);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + cam.x * k, my + cam.y * k, (W / CAM_ZOOM) * k, (H / CAM_ZOOM) * k);
    ctx.strokeStyle = '#8a6a2a';
    ctx.strokeRect(mx - 1.5, my - 1.5, MINI + 3, MINI + 3);
    ctx.restore();
  }

  return { cam, updateCamera, drawMinimap };
}
