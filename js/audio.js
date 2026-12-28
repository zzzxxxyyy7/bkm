/* ============================================================================
 * Web Audio API 轻量幻想音效合成器（零外部音频依赖，首次交互自动解锁）
 * ============================================================================ */
window.SoundFX = (() => {
  let ctx = null;
  let muted = (() => {
    try { return localStorage.getItem('canglan_muted_v1') === '1'; } catch (e) { return false; }
  })();

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'sine', vol = 0.12, delay = 0, slideTo = null) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur = 0.12, vol = 0.08, delay = 0, highpass = 900) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const size = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, size, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / size);
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(highpass, now);
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
  }

  return {
    unlock() {
      ensureCtx();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem('canglan_muted_v1', muted ? '1' : '0'); } catch (e) {}
      if (!muted) this.click();
      return muted;
    },
    click() {
      tone(680, 0.06, 'triangle', 0.07, 0, 880);
    },
    confirm() {
      tone(523.25, 0.08, 'triangle', 0.09, 0);
      tone(783.99, 0.14, 'triangle', 0.09, 0.06);
    },
    error() {
      tone(220, 0.12, 'sawtooth', 0.06, 0, 150);
    },
    hit(effective = 1, crit = false) {
      if (effective >= 2) {
        noise(0.14, 0.13, 0, 600);
        tone(340, 0.12, 'square', 0.08, 0, 95);
        tone(680, 0.14, 'triangle', 0.11, 0.05, 920);
      } else if (effective <= 0.5) {
        tone(220, 0.1, 'sine', 0.08, 0, 130);
      } else {
        noise(0.09, 0.09, 0, 800);
        tone(260, 0.1, 'triangle', 0.1, 0, 110);
      }
      if (crit) {
        tone(880, 0.12, 'triangle', 0.1, 0.02, 1320);
        tone(1174.66, 0.18, 'sine', 0.1, 0.07);
      }
    },
    buff() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(f, 0.15, 'sine', 0.075, i * 0.055);
      });
    },
    debuff() {
      [440, 370, 311, 246].forEach((f, i) => {
        tone(f, 0.14, 'triangle', 0.075, i * 0.05);
      });
    },
    heal() {
      [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
        tone(f, 0.22, 'sine', 0.08, i * 0.07);
      });
    },
    switchOut() {
      tone(520, 0.09, 'sine', 0.07, 0, 260);
      tone(300, 0.11, 'triangle', 0.07, 0.06, 660);
    },
    shieldHit() {
      tone(1200, 0.08, 'triangle', 0.09, 0, 620);
      noise(0.06, 0.06, 0.01, 2400);
    },
    shieldBreak() {
      // 晶钻碎裂 + 低沉震荡
      noise(0.28, 0.18, 0, 1600);
      tone(150, 0.34, 'sawtooth', 0.12, 0, 52);
      [1480, 1975, 1320, 2349].forEach((f, i) => {
        tone(f, 0.12, 'triangle', 0.08, i * 0.035, f * 0.55);
      });
    },
    sealBreak() {
      // 封印解除神圣和弦
      [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => {
        tone(f, 0.55, 'triangle', 0.09, i * 0.09);
      });
    },
    catchThrow() {
      tone(420, 0.12, 'sine', 0.09, 0, 820);
    },
    catchShake() {
      tone(320, 0.07, 'triangle', 0.08, 0, 260);
    },
    catchSuccess() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        tone(f, 0.25, 'triangle', 0.09, i * 0.08);
      });
    },
    evolve() {
      [440, 554.37, 659.25, 880, 1108.73, 1318.5].forEach((f, i) => {
        tone(f, 0.32, 'sine', 0.09, i * 0.095);
      });
    },
    victory() {
      [523.25, 659.25, 783.99, 659.25, 1046.5].forEach((f, i) => {
        const d = [0, 0.1, 0.2, 0.32, 0.42][i];
        const l = i === 4 ? 0.5 : 0.14;
        tone(f, l, 'triangle', 0.1, d);
      });
    },
    defeat() {
      [392, 349.23, 311.13, 261.63].forEach((f, i) => {
        tone(f, 0.26, 'sine', 0.09, i * 0.13);
      });
    },
  };
})();
