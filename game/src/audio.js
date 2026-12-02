// Synthesised sound: no audio files. A two-oscillator engine hum that follows the player's
// speed, filtered noise for skids and scrapes, and beeps for the lights and the finish. The
// context is made on the first key or click, so a silent page load never asks for sound.

export function createSoundBank() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;

  /** Build the graph on the first gesture; headless screenshots never get here. */
  function ensureContext() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 700;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
      const noiseLength = context.sampleRate;
      const buffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < noiseLength; index += 1) data[index] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
      return true;
    } catch {
      return false;
    }
  }

  /** One short beep: `frequency` in Hz, `duration` in seconds, `when` from now. */
  function beep(frequency, duration, when = 0, volume = 0.16) {
    if (!context || muted) return;
    const at = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  return {
    /** Call from any key or pointer handler: sound starts only after a gesture. */
    unlock() {
      if (ensureContext() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** The engine follows the player's speed (0..1) and throttle; silent on the title screen. */
    setEngine(speedFraction, throttle) {
      if (!context || muted) return;
      const target = throttle ? 0.05 + speedFraction * 0.075 : 0.02;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      const frequency = 52 + speedFraction * 165;
      engineOsc.frequency.setTargetAtTime(frequency, context.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(frequency * 1.5 + 3, context.currentTime, 0.06);
      engineFilter.frequency.setTargetAtTime(500 + speedFraction * 1900, context.currentTime, 0.1);
    },
    /** Tyre noise while the car slides or scrapes; 0 is silent. */
    setSkid(amount) {
      if (!context || muted) return;
      skidGain.gain.setTargetAtTime(Math.min(0.12, amount * 0.12), context.currentTime, 0.05);
    },
    /** The three start lights, then the higher GO beep. */
    countdownBeep(number) {
      if (number > 0) beep(440, 0.14);
      else beep(880, 0.4, 0, 0.22);
    },
    /** A short rising arpeggio for the finish. */
    finishFanfare() {
      [523, 659, 784, 1047].forEach((frequency, index) => beep(frequency, 0.22, index * 0.13, 0.18));
    },
    toggleMute() {
      muted = !muted;
      if (context) {
        engineGain.gain.value = 0;
        skidGain.gain.value = 0;
      }
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
