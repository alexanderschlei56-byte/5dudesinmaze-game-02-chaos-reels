const SAMPLE_RATE = 22_050;
const SECONDS_PER_BEAT = 60 / 108;
const LOOP_BEATS = 16;
const TWO_PI = 2 * Math.PI;

type Tone = 'bass' | 'pluck';
type Drum = 'kick' | 'snare' | 'hat';
type Layer = 'base' | 'chaos' | 'bonus';

function addTone(samples: Float32Array, beat: number, midi: number, beats: number, volume: number, tone: Tone): void {
  const first = Math.round(beat * SECONDS_PER_BEAT * SAMPLE_RATE);
  const length = Math.round(beats * SECONDS_PER_BEAT * SAMPLE_RATE);
  const angularStep = TWO_PI * 440 * 2 ** ((midi - 69) / 12) / SAMPLE_RATE;
  for (let sample = 0; sample < length; sample += 1) {
    const phase = sample * angularStep;
    const elapsed = sample / SAMPLE_RATE;
    const envelope = Math.min(1, sample / 140, (length - sample) / 240) * Math.exp(-elapsed * (tone === 'bass' ? 4 : 10));
    const signal = tone === 'bass'
      ? 0.8 * Math.sin(phase) + 0.2 * Math.sin(phase * 2 + 0.35 * Math.sin(phase))
      : Math.sin(phase + Math.exp(-elapsed * 8) * 1.35 * Math.sin(phase * 2));
    samples[(first + sample) % samples.length] += signal * volume * envelope;
  }
}

function addDrum(samples: Float32Array, beat: number, drum: Drum, volume: number): void {
  const first = Math.round(beat * SECONDS_PER_BEAT * SAMPLE_RATE);
  const duration = drum === 'kick' ? 0.24 : drum === 'snare' ? 0.17 : 0.062;
  const length = Math.round(duration * SAMPLE_RATE);
  let seed = first + 1117;
  let previousNoise = 0;
  let phase = 0;
  for (let sample = 0; sample < length; sample += 1) {
    const t = sample / SAMPLE_RATE;
    // Deterministic noise is used only to render the percussion samples.
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
    const noise = seed / 2_147_483_648 - 1;
    const filtered = noise - previousNoise * 0.65;
    previousNoise = noise;
    phase += TWO_PI * (45 + 104 * Math.exp(-t * 37)) / SAMPLE_RATE;
    const signal = drum === 'kick'
      ? Math.sin(phase)
      : drum === 'snare' ? 0.73 * filtered + 0.27 * Math.sin(TWO_PI * 150 * t) : filtered * 0.7;
    const envelope = Math.min(1, sample / 40, (length - sample) / 140) * Math.exp(-t * 5 / duration);
    samples[(first + sample) % samples.length] += signal * volume * envelope;
  }
}

export function buildMusicLayer(context: BaseAudioContext, layer: Layer): AudioBuffer {
  const buffer = context.createBuffer(1, Math.round(LOOP_BEATS * SECONDS_PER_BEAT * SAMPLE_RATE), SAMPLE_RATE);
  const samples = buffer.getChannelData(0);
  const bassNotes = [38, 38, 41, 36];

  for (let bar = 0; bar < bassNotes.length; bar += 1) {
    const beat = bar * 4;
    const root = bassNotes[bar];

    if (layer === 'base') {
      addDrum(samples, beat, 'kick', 0.64);
      addDrum(samples, beat + 2.5, 'kick', 0.48);
      addDrum(samples, beat + 1, 'snare', 0.42);
      addDrum(samples, beat + 3, 'snare', 0.48);
      addTone(samples, beat, root, 0.68, 0.35, 'bass');
      addTone(samples, beat + 0.76, root + 12, 0.34, 0.25, 'bass');
      addTone(samples, beat + 1.53, root, 0.55, 0.39, 'bass');
      addTone(samples, beat + 2.51, root + (bar === 3 ? 7 : 1), 0.46, 0.35, 'bass');
      addTone(samples, beat + 3.51, root + 12, 0.36, 0.30, 'bass');
      addTone(samples, beat + 0.50, root + 19, 0.33, 0.20, 'pluck');
      addTone(samples, beat + 3.26, root + 15, 0.44, 0.18, 'pluck');
    } else if (layer === 'chaos') {
      for (let halfBeat = 0; halfBeat < 8; halfBeat += 1) {
        addDrum(samples, beat + halfBeat / 2 + (halfBeat % 2) * 0.03, 'hat', halfBeat % 2 ? 0.45 : 0.24);
      }
      addTone(samples, beat + 1.27, root + 24, 0.23, 0.33, 'pluck');
      addTone(samples, beat + 1.53, root + 25, 0.25, 0.3, 'pluck');
      addTone(samples, beat + 3.75, root + 31, 0.24, 0.29, 'pluck');
    } else {
      const arpeggio = [24, 31, 27, 25, 36, 31, 28, 27];
      for (let halfBeat = 0; halfBeat < arpeggio.length; halfBeat += 1) {
        addTone(samples, beat + halfBeat / 2 + 0.04, root + arpeggio[halfBeat], 0.30, 0.30, 'pluck');
      }
      addDrum(samples, beat + 0.75, 'kick', 0.5);
      addDrum(samples, beat + 2, 'kick', 0.52);
      addDrum(samples, beat + 3.75, 'snare', 0.53);
    }
  }

  return buffer;
}
