// 效能監測面板（從 index.html 抽離，依賴注入 DOM 與池存取器）。

export function makePerfMonitor({ doc, getGame, getBulletsPool, getParticlesPool }) {
  const perf = {
    enabled: false,
    frameStart: 0,
    frameTimes: new Float64Array(60),
    frameTimeIdx: 0,
    frameTimeCount: 0,
    fpsTimer: 0,
    fps: 60,
    collisionChecks: 0,
    updatesThisFrame: 0,
    _els: null,

    beginFrame() {
      if (!this.enabled) return;
      this.frameStart = performance.now();
      this.collisionChecks = 0;
      this.updatesThisFrame = 0;
    },

    begin() {
      this.updatesThisFrame = (this.updatesThisFrame || 0) + 1;
    },

    end() {
      if (!this.enabled) return;
      const dt = performance.now() - this.frameStart;
      this.frameTimes[this.frameTimeIdx] = dt;
      this.frameTimeIdx = (this.frameTimeIdx + 1) % 60;
      if (this.frameTimeCount < 60) this.frameTimeCount++;
    },

    updateUI() {
      const game = getGame();
      if (!this.enabled || game.frameCount % 15 !== 0) return;
      if (!this._els) {
        this._els = {
          fps: doc.getElementById('perfFPS'),
          frame: doc.getElementById('perfFrame'),
          enemies: doc.getElementById('perfEnemies'),
          bullets: doc.getElementById('perfBullets'),
          particles: doc.getElementById('perfParticles'),
          collisions: doc.getElementById('perfCollisions'),
          peak: doc.getElementById('perfPeak'),
        };
      }
      const set = (el, value) => {
        if (el && el.textContent !== String(value)) el.textContent = value;
      };

      let avgFrame = 0;
      if (this.frameTimeCount > 0) {
        for (let i = 0; i < this.frameTimeCount; i++) avgFrame += this.frameTimes[i];
        avgFrame /= this.frameTimeCount;
      }
      const fps = avgFrame > 0 ? Math.min(60, Math.round(1000 / avgFrame)) : 60;

      const fpsEl = this._els.fps;
      const frameEl = this._els.frame;
      set(fpsEl, fps);
      const fpsClass = fps < 30 ? 'bad' : fps < 50 ? 'warn' : '';
      if (fpsEl && fpsEl.className !== fpsClass) fpsEl.className = fpsClass;

      set(frameEl, avgFrame.toFixed(1) + ' ms');
      const frameClass = avgFrame > 20 ? 'bad' : avgFrame > 12 ? 'warn' : '';
      if (frameEl && frameEl.className !== frameClass) frameEl.className = frameClass;

      const bulletsPool = getBulletsPool();
      const particlesPool = getParticlesPool();
      set(this._els.enemies, game.enemies.length);
      set(this._els.bullets, bulletsPool.active.length);
      set(this._els.particles, particlesPool.active.length);
      set(this._els.collisions, this.collisionChecks);
      if (this._els.peak) {
        set(this._els.peak, `${Math.max(bulletsPool._peakActive, particlesPool._peakActive)}`);
      }
    },

    toggle() {
      this.enabled = !this.enabled;
      const el = doc.getElementById('perfMonitor');
      if (el) el.classList.toggle('show', this.enabled);
    },
  };

  return perf;
}
