// 平台層：音效與 4 聲部 Chiptune 背景音樂（M3 / Chiptune 升級版）。
//
// 保留：
//   1. `onIconChange` / `isPlaying` / `rng` 依賴注入（平台層不直接碰 DOM）
//   2. SFX 同時發聲上限 8 個 + `onended` 回收斷開
//   3. Master `DynamicsCompressorNode` 限幅器（防止轟炸與 BGM 疊加削波）
//   4. 4 聲部 Chiptune Tracker（Lead + Chord Arp + Octave Bass + Drums）+ Lookahead 排程

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export function makeSound({ onIconChange, rng = Math.random } = {}) {
  const sound = {
    ctx: null,
    master: null,
    noiseBuf: null,
    enabled: true,
    ready: false,

    init() {
      if (this.ready) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.18;
        if (typeof this.ctx.createDynamicsCompressor === 'function') {
          const lim = this.ctx.createDynamicsCompressor();
          lim.threshold.value = -8;
          lim.knee.value = 6;
          lim.ratio.value = 12;
          lim.attack.value = 0.003;
          lim.release.value = 0.25;
          this.master.connect(lim);
          lim.connect(this.ctx.destination);
        } else {
          this.master.connect(this.ctx.destination);
        }
        // 預生成 1 秒白噪音 buffer
        const sr = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sr, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < sr; i++) data[i] = rng() * 2 - 1;
        this.noiseBuf = buf;
        this.ready = true;
      } catch (e) {
        this.error = e;
        console.warn('[audio] 初始化失敗:', e && e.message ? e.message : e);
      }
    },

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },

    toggle() {
      this.enabled = !this.enabled;
      if (this.master) this.master.gain.value = this.enabled ? 0.18 : 0;
      if (onIconChange) onIconChange(this.enabled);
    },

    _activeVoices: 0,
    _voiceSlot() {
      if (this._activeVoices >= 8) return false;
      this._activeVoices++;
      return true;
    },
    _releaseOnEnd(node, extra, extra2) {
      node.onended = () => {
        try { node.disconnect(); } catch (e) { /* 已斷開 */ }
        if (extra) { try { extra.disconnect(); } catch (e) { /* 已斷開 */ } }
        if (extra2) { try { extra2.disconnect(); } catch (e) { /* 已斷開 */ } }
        this._activeVoices = Math.max(0, this._activeVoices - 1);
      };
    },

    // 脈波 (方波) — NES pulse channel
    pulse(freq, dur, vol = 0.4, type = 'square', sweep = 0) {
      if (!this.ready || !this.enabled) return;
      const t = this.ctx.currentTime;
      if (!this._voiceSlot()) return;
      const osc = this.ctx.createOscillator();
      const gn = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (sweep) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + sweep), t + dur);
      gn.gain.setValueAtTime(vol, t);
      gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gn).connect(this.master);
      this._releaseOnEnd(osc, gn);
      osc.start(t);
      osc.stop(t + dur);
    },

    // 噪音 — NES noise channel (爆炸/打擊)
    noise(dur, vol = 0.4, freq = 1200, q = 1) {
      if (!this.ready || !this.enabled) return;
      if (!this._voiceSlot()) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = freq;
      filt.Q.value = q;
      const gn = this.ctx.createGain();
      gn.gain.setValueAtTime(vol, t);
      gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filt).connect(gn).connect(this.master);
      this._releaseOnEnd(src, gn, filt);
      src.start(t);
      src.stop(t + dur);
    },

    // 序列播放 (簡易 jingle)
    seq(notes) {
      if (!this.ready || !this.enabled) return;
      let offset = 0;
      for (const [freq, dur, vol] of notes) {
        setTimeout(() => this.pulse(freq, dur, vol ?? 0.35), offset * 1000);
        offset += dur * 0.9;
      }
    },

    // ===== 遊戲音效 =====
    shoot()        { this.pulse(880, 0.05, 0.25, 'square', -700); },
    hitBrick()     { this.noise(0.07, 0.35, 1800, 1.5); },
    hitSteel()     { this.pulse(2200, 0.05, 0.3, 'square'); this.noise(0.05, 0.2, 4000, 2); },
    explode()      { this.noise(0.25, 0.5, 600, 0.7); this.pulse(120, 0.18, 0.3, 'triangle', -80); },
    bigExplode()   { this.noise(0.5, 0.6, 300, 0.5); this.pulse(80, 0.4, 0.4, 'triangle', -50); },
    spawn()        { this.pulse(220, 0.04, 0.2); setTimeout(() => this.pulse(440, 0.04, 0.2), 60); setTimeout(() => this.pulse(660, 0.06, 0.2), 120); },
    hitPlayer()    { this.pulse(180, 0.15, 0.45, 'square', -100); this.noise(0.15, 0.3, 800, 1); },
    baseDestroyed(){ this.noise(0.6, 0.6, 200, 0.5); this.pulse(60, 0.5, 0.5, 'triangle', -30); },

    // ===== Jingles =====
    jingleLevelStart() {
      this.seq([[523, 0.1], [659, 0.1], [784, 0.18]]);
    },
    jingleLevelClear() {
      this.seq([[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.25]]);
    },
    jingleGameOver() {
      this.seq([[440, 0.18], [392, 0.18], [349, 0.18], [262, 0.45]]);
    },
  };
  return sound;
}

/**
 * 4 聲部 Chiptune 背景音樂引擎（Lead + Chord Arp + Octave Bass + Drums）。
 * 使用 Web Audio lookahead 排程，確保節拍精準且不與 SFX 爭搶發聲上限。
 *
 * @param {object} sound makeSound() 的結果
 * @param {{onIconChange?:Function, isPlaying?:Function}} hooks
 */
export function makeMusic(sound, { onIconChange, isPlaying = () => false } = {}) {
  function disconnectOnEnd(node, extra1, extra2) {
    node.onended = () => {
      try { node.disconnect(); } catch (e) { /* 已斷開 */ }
      if (extra1) { try { extra1.disconnect(); } catch (e) { /* 已斷開 */ } }
      if (extra2) { try { extra2.disconnect(); } catch (e) { /* 已斷開 */ } }
    };
  }

  function playTone(freq, when, dur, vol, type, cutoff = 0, q = 0.8, attackMax = 0.008) {
    const ctx = sound.ctx;
    if (!ctx || !sound.master) return;
    const osc = ctx.createOscillator();
    const gn = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);

    const attack = Math.min(attackMax, dur * 0.22);
    const hold = Math.max(attack + 0.005, dur * 0.62);
    gn.gain.setValueAtTime(0.0001, when);
    gn.gain.exponentialRampToValueAtTime(vol, when + attack);
    gn.gain.setValueAtTime(vol * 0.82, when + hold);
    gn.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    if (cutoff > 0) {
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = cutoff;
      filt.Q.value = q;
      osc.connect(filt).connect(gn).connect(sound.master);
      disconnectOnEnd(osc, gn, filt);
    } else {
      osc.connect(gn).connect(sound.master);
      disconnectOnEnd(osc, gn);
    }
    osc.start(when);
    osc.stop(when + dur + 0.01);
  }

  function playDrum(kind, when) {
    const ctx = sound.ctx;
    if (!ctx || !sound.master) return;
    if (kind === 'K') {
      // 重裝踏步大鼓
      const osc = ctx.createOscillator();
      const gn = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125, when);
      osc.frequency.exponentialRampToValueAtTime(36, when + 0.11);
      gn.gain.setValueAtTime(0.0001, when);
      gn.gain.exponentialRampToValueAtTime(0.20, when + 0.004);
      gn.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
      osc.connect(gn).connect(sound.master);
      disconnectOnEnd(osc, gn);
      osc.start(when);
      osc.stop(when + 0.13);
    } else if (kind === 'S') {
      // 軍鼓（進行曲小鼓）
      if (sound.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = sound.noiseBuf;
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 1550;
        filt.Q.value = 0.9;
        const gn = ctx.createGain();
        gn.gain.setValueAtTime(0.0001, when);
        gn.gain.exponentialRampToValueAtTime(0.095, when + 0.003);
        gn.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);
        src.connect(filt).connect(gn).connect(sound.master);
        disconnectOnEnd(src, gn, filt);
        src.start(when);
        src.stop(when + 0.12);
      }
      const body = ctx.createOscillator();
      const bgn = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(185, when);
      body.frequency.exponentialRampToValueAtTime(95, when + 0.055);
      bgn.gain.setValueAtTime(0.0001, when);
      bgn.gain.exponentialRampToValueAtTime(0.075, when + 0.003);
      bgn.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
      body.connect(bgn).connect(sound.master);
      disconnectOnEnd(body, bgn);
      body.start(when);
      body.stop(when + 0.065);
    } else if (kind === 'T') {
      // 戰鼓 / 鋼鐵重擊（War Tom / Anvil）
      const osc = ctx.createOscillator();
      const gn = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(115, when);
      osc.frequency.exponentialRampToValueAtTime(52, when + 0.12);
      gn.gain.setValueAtTime(0.0001, when);
      gn.gain.exponentialRampToValueAtTime(0.13, when + 0.004);
      gn.gain.exponentialRampToValueAtTime(0.0001, when + 0.13);
      osc.connect(gn).connect(sound.master);
      disconnectOnEnd(osc, gn);
      osc.start(when);
      osc.stop(when + 0.14);
      if (sound.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = sound.noiseBuf;
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 2400;
        filt.Q.value = 2.0;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, when);
        ng.gain.exponentialRampToValueAtTime(0.045, when + 0.002);
        ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
        src.connect(filt).connect(ng).connect(sound.master);
        disconnectOnEnd(src, ng, filt);
        src.start(when);
        src.stop(when + 0.055);
      }
    } else if (kind === 'H' && sound.noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = sound.noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 5200;
      filt.Q.value = 1.8;
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0.0001, when);
      gn.gain.exponentialRampToValueAtTime(0.025, when + 0.002);
      gn.gain.exponentialRampToValueAtTime(0.0001, when + 0.025);
      src.connect(filt).connect(gn).connect(sound.master);
      disconnectOnEnd(src, gn, filt);
      src.start(when);
      src.stop(when + 0.03);
    }
  }

  // 64 步（4 小節 × 16 分音符）重裝軍事進行曲編曲（WH40K / Red Alert 調性）；0 = 休止符
  const TRACKS = {
    // D Minor / Phrygian 帝國戰前簡報進行曲（96 BPM）
    MENU: {
      bpm: 96,
      lead: [
        50,0,0,0, 57,0,0,58, 57,0,0,0, 53,0,52,0,
        50,0,0,0, 57,0,62,0, 61,0,0,0, 57,0,0,0,
        58,0,0,0, 57,0,53,0, 55,0,0,0, 52,0,53,0,
        50,0,53,0, 57,0,52,0, 50,0,0,0, 0,0,0,0,
      ],
      arp: [
        38,0,38,45, 38,0,45,0, 38,0,38,45, 38,0,45,0,
        38,0,38,45, 38,0,45,0, 45,0,45,52, 45,0,49,0,
        46,0,46,53, 45,0,45,52, 43,0,43,50, 40,0,40,47,
        38,0,45,0, 45,0,49,0, 38,0,38,0, 0,0,0,0,
      ],
      bass: [
        38,0,0,0, 38,0,0,0, 38,0,0,0, 38,0,36,0,
        38,0,0,0, 38,0,0,0, 45,0,0,0, 45,0,43,0,
        46,0,0,0, 45,0,0,0, 43,0,0,0, 40,0,0,0,
        38,0,0,0, 45,0,0,0, 38,0,0,0, 38,0,0,0,
      ],
      drums: [
        'K','.','.','.', 'S','.','S','.', 'K','.','.','.', 'S','.','T','.',
        'K','.','.','.', 'S','.','S','.', 'K','.','S','.', 'T','.','S','S',
        'K','.','.','.', 'S','.','S','.', 'K','.','.','.', 'S','.','T','.',
        'K','.','T','.', 'S','S','S','.', 'K','.','.','.', 'K','.','S','.',
      ],
    },

    // D Phrygian / Minor 重裝坦克突擊（120 BPM — 工業金屬切分節奏 + 低音銅管號角）
    LEVEL: {
      bpm: 120,
      lead: [
        50,0,50,0, 53,0,51,50, 0,0,50,0, 57,0,55,53,
        50,0,50,0, 53,0,51,50, 48,0,51,0, 50,0,0,0,
        57,0,0,58, 57,0,53,0, 55,0,57,0, 53,0,51,0,
        50,0,53,0, 57,0,62,0, 61,0,57,0, 50,0,0,0,
      ],
      arp: [
        38,38,45,38, 38,45,39,38, 38,38,45,38, 38,45,48,45,
        38,38,45,38, 38,45,39,38, 36,36,43,36, 38,38,45,38,
        45,45,52,45, 45,52,46,45, 43,43,50,43, 41,41,48,41,
        38,38,45,38, 45,45,52,45, 49,49,52,49, 38,38,45,0,
      ],
      bass: [
        38,0,38,0, 38,0,39,38, 38,0,38,0, 38,0,36,0,
        38,0,38,0, 38,0,39,38, 36,0,39,0, 38,0,0,0,
        45,0,45,0, 45,0,46,45, 43,0,43,0, 41,0,41,0,
        38,0,38,0, 45,0,45,0, 49,0,45,0, 38,0,36,0,
      ],
      drums: [
        'K','H','S','H', 'K','K','S','H', 'K','H','S','H', 'K','T','S','H',
        'K','H','S','H', 'K','K','S','H', 'K','T','S','T', 'K','S','S','.',
        'K','H','S','H', 'K','K','S','H', 'K','H','S','H', 'K','T','S','H',
        'K','H','S','H', 'K','K','S','K', 'T','S','T','S', 'K','K','S','.',
      ],
    },

    // C# Phrygian / Tritone 泰坦攻城戰（134 BPM — 壓迫性雙踏與三全音號角）
    BOSS: {
      bpm: 134,
      lead: [
        49,50,49,0, 55,56,55,0, 49,50,52,50, 49,0,48,0,
        49,50,49,0, 55,56,61,0, 60,0,56,0, 55,0,0,0,
        61,0,56,55, 56,0,53,52, 50,0,52,53, 55,0,56,0,
        60,0,61,60, 56,0,55,53, 52,0,50,48, 49,0,0,0,
      ],
      arp: [
        37,37,44,37, 37,37,43,37, 37,37,44,37, 36,36,43,36,
        37,37,44,37, 37,37,45,37, 36,36,42,36, 37,37,44,37,
        42,42,49,42, 40,40,47,40, 38,38,45,38, 37,37,44,37,
        36,36,42,36, 42,42,49,42, 37,37,44,37, 37,37,40,42,
      ],
      bass: [
        37,37,0,37, 37,37,43,37, 37,37,0,37, 36,36,0,36,
        37,37,0,37, 37,37,45,37, 36,36,42,36, 37,0,44,37,
        42,42,0,42, 40,40,0,40, 38,38,0,38, 37,37,0,37,
        36,36,0,36, 42,42,0,42, 37,37,44,37, 37,37,40,42,
      ],
      drums: [
        'K','K','S','H', 'K','K','S','T', 'K','K','S','H', 'K','S','S','T',
        'K','K','S','H', 'K','K','S','K', 'K','S','K','S', 'T','S','S','S',
        'K','K','S','H', 'K','K','S','T', 'K','K','S','H', 'K','K','S','H',
        'K','K','S','H', 'K','S','K','S', 'K','S','S','K', 'T','S','K','K',
      ],
    },

    // D Major / Dorian 帝國凱旋號角（108 BPM — 莊嚴軍事銅管）
    VICTORY: {
      bpm: 108,
      lead: [
        50,0,57,0, 62,0,66,0, 62,57,62,66, 62,0,57,0,
        59,0,64,0, 67,0,64,59, 62,0,57,0, 55,0,0,0,
        50,0,57,0, 62,0,66,0, 67,0,66,64, 62,0,57,0,
        55,57,59,57, 55,54,52,57, 50,0,50,0, 0,0,0,0,
      ],
      arp: [
        38,0,45,0, 50,0,45,0, 38,0,45,0, 50,0,45,0,
        43,0,47,0, 50,0,47,0, 45,0,52,0, 45,0,52,0,
        38,0,45,0, 50,0,45,0, 43,0,47,0, 38,0,45,0,
        43,0,47,0, 45,0,52,0, 38,0,45,0, 38,0,0,0,
      ],
      bass: [
        38,0,0,0, 38,0,50,0, 38,0,0,0, 38,0,50,0,
        43,0,0,0, 43,0,55,0, 45,0,0,0, 45,0,57,0,
        38,0,0,0, 38,0,50,0, 43,0,0,0, 38,0,50,0,
        43,0,0,0, 45,0,57,0, 38,0,50,0, 38,0,0,0,
      ],
      drums: [
        'K','.','S','.', 'K','.','S','S', 'K','.','S','.', 'K','T','S','S',
        'K','.','S','.', 'K','.','S','S', 'K','.','S','K', 'T','.','S','S',
        'K','.','S','.', 'K','.','S','S', 'K','.','S','.', 'K','T','S','S',
        'K','.','S','.', 'K','K','S','.', 'K','S','K','.', 'S','.','K','.',
      ],
    },

    // D Minor 陣亡哀歌（68 BPM — 低沉戰鼓與銅管輓歌）
    GAMEOVER: {
      bpm: 68,
      lead: [
        50,0,0,0, 48,0,0,0, 46,0,0,0, 45,0,0,0,
        46,0,48,0, 50,0,0,0, 48,0,46,0, 45,0,0,0,
        43,0,0,0, 45,0,0,0, 46,0,0,0, 43,0,0,0,
        45,0,43,0, 41,0,40,0, 38,0,0,0, 0,0,0,0,
      ],
      arp: [
        38,0,0,0, 36,0,0,0, 34,0,0,0, 33,0,0,0,
        34,0,0,0, 38,0,0,0, 36,0,0,0, 33,0,0,0,
        31,0,0,0, 33,0,0,0, 34,0,0,0, 31,0,0,0,
        33,0,0,0, 33,0,0,0, 38,0,0,0, 0,0,0,0,
      ],
      bass: [
        26,0,0,0, 24,0,0,0, 22,0,0,0, 21,0,0,0,
        22,0,0,0, 26,0,0,0, 24,0,0,0, 21,0,0,0,
        19,0,0,0, 21,0,0,0, 22,0,0,0, 19,0,0,0,
        21,0,0,0, 21,0,0,0, 26,0,0,0, 26,0,0,0,
      ],
      drums: [
        'K','.','.','.', '.','.','.','.', 'T','.','.','.', '.','.','.','.',
        'K','.','.','.', '.','.','.','.', 'T','.','.','.', '.','.','.','.',
        'K','.','.','.', '.','.','.','.', 'T','.','.','.', '.','.','.','.',
        'K','.','.','.', 'T','.','.','.', 'K','.','.','.', '.','.','.','.',
      ],
    },
  };

  const music = {
    _timer: null,
    _track: null,
    _beat: 0,
    _nextTime: 0,
    enabled: true,
    TRACKS,

    play(trackName) {
      this.stop();
      if (!this.enabled || !sound.ready) return;
      this._track = this.TRACKS[trackName];
      if (!this._track) return;
      this._beat = 0;
      this._nextTime = sound.ctx.currentTime + 0.02;
      this._schedule();
      this._timer = setInterval(() => this._schedule(), 25);
    },

    _schedule() {
      if (!this._track || !this.enabled || !sound.ctx) return;
      const t = this._track;
      const stepDur = 60 / t.bpm / 4;
      const lookahead = sound.ctx.currentTime + 0.12;
      let steps = 0;

      while (this._nextTime < lookahead && steps < 8) {
        const idx = this._beat % t.lead.length;
        const when = this._nextTime;

        const leadNote = t.lead[idx];
        if (leadNote > 0) {
          const accent = idx % 4 === 0 ? 0.115 : 0.088;
          playTone(midiToHz(leadNote), when, stepDur * 1.55, accent, 'sawtooth', 1450, 1.2, 0.015);
        }

        const arpNote = t.arp[idx];
        if (arpNote > 0) {
          playTone(midiToHz(arpNote), when, stepDur * 0.55, 0.055, 'sawtooth', 900, 1.4, 0.004);
        }

        const bassNote = t.bass[idx];
        if (bassNote > 0) {
          playTone(midiToHz(bassNote), when, stepDur * 1.3, 0.14, 'triangle', 0, 0.7, 0.006);
        }

        const drum = t.drums[idx];
        if (drum && drum !== '.') {
          playDrum(drum, when);
        }

        this._beat++;
        this._nextTime += stepDur;
        steps++;
      }
    },

    stop() {
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
      this._track = null;
    },

    toggle() {
      this.enabled = !this.enabled;
      if (!this.enabled) {
        this.stop();
      } else if (!this._track) {
        this.play(isPlaying() ? 'LEVEL' : 'MENU');
      }
      if (onIconChange) onIconChange();
    },
  };
  return music;
}
