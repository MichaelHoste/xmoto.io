// The sound of the teaser: a piece of music made here (no rights to clear) and
// the sounds of the game, at the frames where it played them (sounds.json).
//
//   music(shots, frames, output, { engine }): writes a WAV (44.1 kHz, stereo);
//   engine: the sound of the bike too (engine.f32)
const { execFileSync } = require('child_process');
const fs   = require('fs');
const path = require('path');

const RATE   = 44100;
const BEAT   = 0.5;
const SOUNDS = path.join(__dirname, '..', '..', 'data', 'Textures', 'Sounds');

const hz    = (note) => 440 * Math.pow(2, (note - 69) / 12); // (a MIDI note)
const saw   = (phase) => 2 * (phase - Math.floor(phase + 0.5));
const pulse = (phase, width) => (phase - Math.floor(phase) < width ? 1 : -1);

// (the same noise each time)
let seed = 1;
const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };

// The chords, 1 per bar of 2s: Em C G D
const CHORDS = [
  { root: 40, notes: [64, 67, 71] },
  { root: 36, notes: [64, 67, 72] },
  { root: 43, notes: [62, 67, 71] },
  { root: 38, notes: [62, 66, 69] },
];
// The melody, 2 bars at a time: [beat, note, beats]
const MELODY = [
  [[0, 76, 1], [1, 79, 0.5], [1.5, 78, 0.5], [2, 76, 1], [3, 71, 1], [4, 72, 1.5], [5.5, 74, 0.5], [6, 76, 1], [7, 72, 1]],
  [[0, 74, 1], [1, 79, 1], [2, 83, 1], [3, 79, 1], [4, 78, 1.5], [5.5, 76, 0.5], [6, 74, 1], [7, 78, 1]],
];

module.exports = (shots, frames, output, { engine = true } = {}) => {
  const starts = {};
  let length = 0;
  for (const shot of shots) { starts[shot.id] = length; length += shot.length; }
  const { island: DROP, ball: LEAD, fish: CHIP, replay: BREAK, levels: BUILD, phone_ride: FULL, end: END } = starts;

  const size  = Math.ceil((length + 0.05) * RATE);
  const left  = new Float32Array(size), right = new Float32Array(size); // the music
  const drums = new Float32Array(size);
  const duck  = new Float32Array(size).fill(1); // (the music goes down under each kick)

  // A note: voice(phase, time) => a sample; its attack and release, a low pass (cutoff(time) in Hz)
  const play = (start, duration, note, volume, voice, { pan = 0, attack = 0.005, release = 0.08, cutoff = null, detune = 0 } = {}) => {
    const from = Math.round(start * RATE), count = Math.round((duration + release) * RATE);
    const step = hz(note + detune) / RATE;
    let phase = 0, low = 0, low2 = 0;
    for (let i = 0; i < count && from + i < size; i++) {
      const time = i / RATE;
      let value  = voice(phase, time);
      if (cutoff) {
        const k = 1 - Math.exp(-2 * Math.PI * cutoff(time) / RATE);
        low  += k * (value - low);
        low2 += k * (low - low2);
        value = low2;
      }
      const level = Math.min(1, time / attack) * (time > duration ? 1 - (time - duration) / release : 1) * volume;
      left[from + i]  += value * level * (1 - pan) / 1;
      right[from + i] += value * level * (1 + pan) / 1;
      phase += step;
    }
  };

  const kick = (start, volume = 0.85) => {
    const from = Math.round(start * RATE);
    let phase = 0;
    for (let i = 0; i < 0.3 * RATE && from + i < size; i++) {
      const time = i / RATE;
      phase += (45 + 130 * Math.exp(-time * 32)) / RATE;
      drums[from + i] += Math.sin(2 * Math.PI * phase) * Math.exp(-time * 11) * volume;
      if (i < 0.002 * RATE) drums[from + i] += noise() * 0.25;
    }
    for (let i = 0; i < 0.22 * RATE && from + i < size; i++) duck[from + i] = Math.min(duck[from + i], 0.45 + 0.55 * (i / (0.22 * RATE)));
  };
  const hit = (start, volume, decay, high) => { // (noise: a snare, a hat, a cymbal)
    const from = Math.round(start * RATE);
    let low = 0;
    for (let i = 0; i < 6 / decay * RATE && from + i < size; i++) {
      const value = noise();
      low += high * (value - low);
      drums[from + i] += (value - low) * Math.exp(-i / RATE * decay) * volume;
    }
  };
  const snare = (start, volume = 0.32) => {
    hit(start, volume, 18, 0.12);
    const from = Math.round(start * RATE);
    for (let i = 0; i < 0.12 * RATE && from + i < size; i++) drums[from + i] += Math.sin(2 * Math.PI * 190 * i / RATE) * Math.exp(-i / RATE * 30) * volume * 0.9;
  };
  // A noise that rises (or falls, backwards: true) to its end
  const sweep = (start, duration, volume, backwards = false) => {
    const from = Math.round(start * RATE), count = Math.round(duration * RATE);
    let low = 0, low2 = 0;
    for (let i = 0; i < count && from + i < size; i++) {
      const t = backwards ? 1 - i / count : i / count;
      const k = 1 - Math.exp(-2 * Math.PI * (300 + 7000 * t * t) / RATE);
      low += k * (noise() - low); low2 += k * (low - low2);
      const value = low2 * volume * t * Math.min(1, (count - i) / (0.02 * RATE));
      left[from + i] += value; right[from + i] += value;
    }
  };

  const chord_at = (time) => CHORDS[Math.floor(time / 2 + 1e-6) % 4];
  const full     = (time) => (time >= DROP && time < BREAK) || (time >= FULL && time < END);

  // The drums
  for (let time = 0; time < END - 1e-6; time += BEAT / 4) {
    const step = Math.round(time / (BEAT / 4));
    const beat = step / 4;
    if (full(time)) {
      if (step % 4 == 0) kick(time);
      if (step % 8 == 4) snare(time);
      if (step % 4 == 2) hit(time, 0.16, 28, 0.6);
      else if (step % 2 == 1) hit(time, 0.05, 60, 0.7);
      if (step % 32 == 29) kick(time, 0.6);
    } else if (time >= 2 && time < DROP - 1 && step % 4 == 0) kick(time, 0.6);
    else if (time >= BUILD && time < FULL - 1 && step % 4 == 0) kick(time, 0.7);
    // (a roll before the drops)
    for (const drop of [DROP, FULL]) {
      if (time >= drop - 1 && time < drop) snare(time, 0.08 + 0.24 * (time - drop + 1));
    }
  }
  for (const time of [DROP, LEAD, CHIP, BUILD, FULL, END]) hit(time, 0.3, 2.6, 0.45); // (cymbals)
  sweep(DROP - 2, 2, 0.5);
  sweep(FULL - 2.5, 2.5, 0.5);

  // The bass, in eighths
  for (let time = 0; time < END - 1e-6; time += BEAT / 2) {
    const { root } = chord_at(time);
    if (full(time) || (time >= BUILD && time < FULL)) {
      const octave = Math.round(time / (BEAT / 2)) % 4 == 3 ? 12 : 0;
      const open   = full(time) ? 900 : 300 + 700 * (time - BUILD) / (FULL - BUILD);
      play(time, 0.2, root + octave, 0.3, (p) => saw(p) * 0.6 + pulse(p, 0.5) * 0.4, { cutoff: (t) => 120 + open * Math.exp(-t * 9), release: 0.04 });
    }
  }

  // The chords, held
  for (let bar = 0; bar * 2 < length - 1e-6; bar++) {
    const time = bar * 2;
    if (time >= END) break;
    const quiet = !full(time);
    const { notes, root } = chord_at(time);
    for (const note of [root + 12, ...notes]) {
      for (const detune of [-0.07, 0.08]) {
        play(time, 1.95, note - 12 * (note > 70 ? 1 : 0), quiet ? 0.05 : 0.035, saw, { pan: detune * 7, attack: 0.08, release: 0.3, detune, cutoff: () => (quiet ? 900 + 500 * Math.min(1, time / 6) : 2200) });
      }
    }
  }

  // The arpeggio, in sixteenths
  for (let time = 0; time < END - 1e-6; time += BEAT / 4) {
    const step = Math.round(time / (BEAT / 4));
    if (time >= BREAK && time < BUILD && step % 2) continue; // (half as fast under the replay)
    const { notes } = chord_at(time);
    const note   = [notes[0], notes[1], notes[2], notes[1] + 12][step % 4] + (step % 8 > 3 ? 12 : 0);
    const volume = time < DROP ? 0.03 + 0.05 * time / DROP : full(time) ? 0.05 : 0.07;
    play(time, 0.09, note, volume, (p) => pulse(p, 0.25), { pan: step % 2 ? 0.5 : -0.5, release: 0.12, cutoff: () => 3200 });
  }

  // The melody: a saw, then an old console under the scripts
  for (let time = 0; time < END; time += 4) {
    for (const [beat, note, beats] of MELODY[(time / 4) % 2]) {
      const at = time + beat * BEAT;
      if (!(at >= LEAD && at < BREAK) && !(at >= FULL && at < END)) continue;
      const chip = at >= CHIP && at < BREAK;
      const wave = chip ? (p, t) => pulse(p + 0.004 * Math.sin(t * 38), 0.5) : (p, t) => (saw(p) + saw(p * 1.006)) * 0.6;
      play(at, beats * BEAT * 0.86, note, chip ? 0.085 : 0.1, wave, { release: 0.1, cutoff: () => (chip ? 6000 : 3000) });
    }
  }

  // The end: the last chord rings
  for (const note of [28, 40, 52, 59, 64, 67, 71, 76]) {
    play(END, 1.2, note, 0.07, (p) => saw(p), { release: length - END - 1.3, attack: 0.004, cutoff: (t) => 300 + 3500 * Math.exp(-t * 1.6) });
  }
  kick(END, 1);

  // The cursor drags the replay back: a sweep that falls
  sweep(BREAK + 1.6, 1.7, 0.5, true);
  sweep(BREAK + 3.4, 1.6, 0.4);

  // An echo, in dotted eighths
  const delay = Math.round(BEAT * 0.75 * RATE);
  for (let i = delay; i < size; i++) {
    left[i]  += right[i - delay] * 0.22;
    right[i] += left[i - delay] * 0.22;
  }

  // The sounds of the game. level: how loud (dB, the loudest 0.1s of the file);
  // the music is around -19 dB
  const LEVELS  = { ring: -31, PickUpStrawberry: -25 };
  const effects = new Float32Array(size);
  const files   = {};
  const effect  = (name, time, level) => {
    if (!files[name]) {
      const pcm   = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(SOUNDS, `${name}.ogg`), '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 26 });
      files[name] = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length));
      const count = Math.round(0.1 * RATE);
      let loudest = 0;
      for (let i = 0; i < files[name].length; i += count) {
        loudest = Math.max(loudest, Math.sqrt(files[name].slice(i, i + count).reduce((sum, value) => sum + value * value, 0) / count));
      }
      files[name] = files[name].map((value) => value / loudest);
    }
    const volume = Math.pow(10, level / 20);
    const from = Math.round(time * RATE);
    files[name].forEach((value, i) => { if (from + i < size) effects[from + i] += value * volume; });
  };
  for (const shot of shots) {
    const file = path.join(frames, shot.id, 'sounds.json');
    if (!fs.existsSync(file)) continue;
    for (const { frame, name, volume } of JSON.parse(fs.readFileSync(file))) {
      if (fs.existsSync(path.join(SOUNDS, `${name}.ogg`))) effect(name, starts[shot.id] + frame / 60, (LEVELS[name] ?? -28) + 20 * Math.log10(volume));
    }
  }
  for (const time of [0.6, 4.1]) effect('Button1', BUILD + time, -28); // (the clicks in the list of levels)
  for (let i = 0; i < 8; i++) effect('Button3', BUILD + 2.6 + i * 0.1, -34);

  for (const shot of shots) for (const [time] of shot.switches || []) effect('Button3', starts[shot.id] + time, -30);

  // The engine, under the music (at full throttle: around -32 dB),
  // each shot with a short fade: a cut in a wave pops
  const ENGINE = 0.1, FADE = 0.03 * RATE;
  for (const shot of engine ? shots : []) {
    const file = path.join(frames, shot.id, 'engine.f32');
    if (!fs.existsSync(file)) continue;
    const bytes   = fs.readFileSync(file);
    const samples = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
    const from    = Math.round(starts[shot.id] * RATE);
    samples.forEach((value, i) => {
      if (from + i < size) effects[from + i] += value * ENGINE * Math.min(1, i / FADE, (samples.length - i) / FADE);
    });
  }

  // Together, softly limited
  const data = Buffer.alloc(44 + size * 4);
  data.write('RIFF', 0); data.writeUInt32LE(36 + size * 4, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22); data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 4, 28);
  data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(size * 4, 40);
  for (let i = 0; i < size; i++) {
    const fade = Math.min(1, (size - i) / (0.8 * RATE));
    [left, right].forEach((side, channel) => {
      const value = Math.tanh((side[i] * duck[i] + drums[i] * 0.75) * 0.6 + effects[i]) * 0.92 * fade;
      data.writeInt16LE(Math.round(value * 32767), 44 + i * 4 + channel * 2);
    });
  }
  fs.writeFileSync(output, data);
};
