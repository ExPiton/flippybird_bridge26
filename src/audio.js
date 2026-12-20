// Bütün sesler WebAudio ile kodla üretilir; ses dosyası yok.

export function createAudio({ enabled = true } = {}) {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let on = enabled;

  function ensure() {
    if (ctx) return ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      ctx = null;
      return null;
    }
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 0.4);
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  /** Tarayıcı ilk kullanıcı hareketinden önce ses çalmaya izin vermez. */
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function env(gainNode, t, attack, peak, decay) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function tone({ type = 'sine', freq, freqEnd, start = 0, attack = 0.005, peak = 0.3, decay = 0.2 }) {
    const t = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t + attack + decay);
    env(g, t, attack, peak, decay);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + attack + decay + 0.05);
  }

  const sounds = {
    // Kısa yükselen "blip"
    flap() {
      tone({ type: 'triangle', freq: 420, freqEnd: 880, attack: 0.004, peak: 0.22, decay: 0.085 });
      tone({ type: 'sine', freq: 840, freqEnd: 1500, attack: 0.004, peak: 0.05, decay: 0.06 });
    },
    // İki notalı tatlı zil
    score() {
      tone({ type: 'sine', freq: 1046.5, attack: 0.004, peak: 0.22, decay: 0.22 });
      tone({ type: 'triangle', freq: 2093, attack: 0.004, peak: 0.035, decay: 0.12 });
      tone({ type: 'sine', freq: 1568, start: 0.085, attack: 0.004, peak: 0.24, decay: 0.32 });
      tone({ type: 'triangle', freq: 3136, start: 0.085, attack: 0.004, peak: 0.03, decay: 0.15 });
    },
    // Kısa boğuk vuruş
    hit() {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 0.16);
      const g = ctx.createGain();
      env(g, t, 0.003, 0.5, 0.17);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + 0.25);
      tone({ type: 'sine', freq: 140, freqEnd: 42, attack: 0.003, peak: 0.6, decay: 0.2 });
    },
    // Zemine düşüş: çok hafif tok ses
    land() {
      tone({ type: 'sine', freq: 90, freqEnd: 50, attack: 0.003, peak: 0.25, decay: 0.12 });
    },
    // 4 notalı kısa fanfar
    prize() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        const last = i === notes.length - 1;
        const start = i * 0.13;
        tone({ type: 'triangle', freq: f, start, attack: 0.01, peak: 0.26, decay: last ? 0.7 : 0.16 });
        tone({ type: 'square', freq: f, start, attack: 0.01, peak: 0.045, decay: last ? 0.5 : 0.12 });
        if (last) tone({ type: 'sine', freq: f * 2, start, attack: 0.02, peak: 0.08, decay: 0.8 });
      });
    },
    // Arayüz tıklaması
    click() {
      tone({ type: 'sine', freq: 660, attack: 0.002, peak: 0.08, decay: 0.05 });
    },
  };

  function play(name) {
    if (!on) return;
    const c = ensure();
    if (!c || !sounds[name]) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    try {
      sounds[name]();
    } catch {
      /* ses hatası oyunu durdurmasın */
    }
  }

  return {
    unlock,
    play,
    setEnabled(value) {
      on = !!value;
    },
    get enabled() {
      return on;
    },
  };
}
