// Every sound in Harbor Cup Soccer is synthesised with WebAudio: no audio files,
// no network, just oscillators and filtered noise. The crowd cheer is a noise
// swell, the whistle is two square tones, and the music is a quiet bass loop.
export function createAudio() {
  let context = null;
  let musicTimer = null;
  let musicOn = false;
  let musicStep = 0;

  // The AudioContext only exists after a user gesture; until then calls are no-ops.
  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, seconds, type, gainValue, slideTo) {
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noise(seconds, gainValue, filterFreq, slideTo) {
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainValue, now + seconds * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(now);
    source.stop(now + seconds);
  }

  // A short bass riff that loops quietly under play. M toggles it.
  const BASS_LINE = [55, 0, 55, 65.41, 0, 55, 49, 58.27, 55, 0, 55, 65.41, 73.42, 65.41, 49, 58.27];
  function musicTick() {
    const freq = BASS_LINE[musicStep % BASS_LINE.length];
    musicStep += 1;
    if (freq > 0) tone(freq, 0.22, 'triangle', 0.05);
    if (musicStep % 16 === 8) tone(220, 0.1, 'sine', 0.02, 330);
  }

  return {
    unlock,
    click() { tone(660, 0.07, 'sine', 0.12); },
    kick(power = 1) {
      tone(150 + 60 * power, 0.12, 'sine', 0.35, 55);
      noise(0.08, 0.18 * power, 900);
    },
    pass() { tone(180, 0.09, 'sine', 0.2, 90); },
    bounce() { tone(120, 0.06, 'sine', 0.1, 70); },
    whistle(long = false) {
      tone(2350, long ? 0.7 : 0.28, 'square', 0.06);
      tone(2350, long ? 0.7 : 0.28, 'square', 0.05, 2100);
      if (long) {
        window.setTimeout(() => tone(2350, 0.5, 'square', 0.06), 750);
        window.setTimeout(() => tone(2350, 0.9, 'square', 0.06), 1350);
      }
    },
    cheer() {
      noise(1.8, 0.22, 1100, 500);
      noise(1.2, 0.12, 2400, 900);
    },
    groan() { noise(1.1, 0.1, 700, 350); },
    startMusic() {
      if (musicOn || !ensure()) return;
      musicOn = true;
      musicTimer = window.setInterval(musicTick, 190);
    },
    toggleMusic() {
      if (musicOn) {
        musicOn = false;
        if (musicTimer !== null) window.clearInterval(musicTimer);
        musicTimer = null;
        return false;
      }
      this.startMusic();
      return true;
    },
    get musicOn() { return musicOn; },
  };
}
