import { recordingKey, type Mix, type Recording } from "../media";
import { presets } from "../lib/recording";
export { layers } from "./layers";
export function soundSamples(index: number, rate: number, output: Float32Array) {
  let slow = 0,
    mid = 0,
    crackle = 0,
    rumble = 0.65,
    thunderLow = 0,
    thunderBody = 0;
  // Voss-McCartney pink noise: replace one octave at a time, plus white noise.
  const octaves = new Float32Array(12);
  let pink = 0;
  const decay = Math.exp(-1 / (rate * 2.8));
  const low = 1 - Math.exp((-2 * Math.PI * 120) / rate);
  const high = 1 - Math.exp((-2 * Math.PI * 2100) / rate);
  // Blend the continuation into the opening at equal power so the loop never dips to silence.
  const overlap = Math.min(Math.round(rate * 0.15), output.length);
  for (let i = 0; i < output.length + overlap; i++) {
    const noise = Math.random() * 2 - 1;
    slow += low * (noise - slow);
    mid += high * (noise - mid);
    if (index === 3) {
      if (Math.random() < 14 / rate) crackle = Math.random() ** 3;
      crackle *= 0.997;
    }
    const phase = (i / output.length) * 2 * Math.PI;
    let value: number;
    switch (index) {
      case 0:
        value = mid * 0.35 + noise * 0.04;
        break;
      case 1:
        value = (slow * 1.3 + mid * 0.15) * (0.54 - 0.42 * Math.cos(phase * 2));
        break;
      case 2:
        value = slow * (0.8 + 0.43 * Math.sin(phase) + 0.25 * Math.sin(phase * 3));
        break;
      case 3:
        value = slow * 0.55 + noise * crackle * 0.65;
        break;
      case 4:
        value = slow * 1.2;
        break;
      case 5:
        value = noise * 0.15;
        break;
      case 6: {
        const octave = 31 - Math.clz32((i + 1) & -(i + 1));
        if (octave < octaves.length) {
          pink -= octaves[octave];
          octaves[octave] = Math.random() * 2 - 1;
          pink += octaves[octave];
        }
        value = (pink + noise) * 0.043;
        break;
      }
      case 7: {
        const turn = (2 * Math.PI * 19 * i) / rate;
        value =
          (mid * 0.18 + slow * 0.4) * (0.95 + 0.12 * Math.sin(turn)) +
          0.035 * Math.sin(turn * 4) +
          0.012 * Math.sin(turn * 8);
        break;
      }
      case 8: {
        const beat = (i / rate) % 0.84;
        const wheels = Math.exp(-beat * 24) + Math.exp(-((beat + 0.68) % 0.84) * 24);
        value = slow * 0.7 + mid * 0.07 + wheels * (mid * 0.35 + slow * 0.6);
        break;
      }
      case 9: {
        // Low, rolling noise with uneven swells and a long decay.
        if (Math.random() < 0.22 / rate) rumble = 0.65 + Math.random() * 0.35;
        rumble *= decay;
        thunderLow += 0.012 * (noise - thunderLow);
        thunderBody += 0.0015 * (noise - thunderBody);
        value = (thunderLow * 2 + thunderBody * 7) * rumble;
        break;
      }
      default:
        throw new Error("Unknown synthesized layer.");
    }
    if (i < output.length) output[i] = value;
    else {
      const j = i - output.length;
      const angle = ((j / overlap) * Math.PI) / 2;
      output[j] = output[j] * Math.sin(angle) + value * Math.cos(angle);
    }
  }
}

export type AmbientEngine = ReturnType<typeof createAmbient>;
export function createAmbient(onError: (layer: number | Recording) => void) {
  const context = new AudioContext();
  const master = context.createGain();
  master.gain.value = 0.65;
  master.connect(context.destination);
  const active = new Map<
    string,
    { gain: GainNode; stop: () => void; audio?: HTMLAudioElement; play?: () => void }
  >();
  let running = false;
  function start(key: string, layer: number | Recording) {
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    const clip = typeof layer === "number" ? presets[layer] : layer;
    if (clip) {
      const audio = new Audio();
      audio.crossOrigin = "anonymous";
      audio.loop = true;
      context.createMediaElementSource(audio).connect(gain);
      const failed = () => {
        if (active.get(key)?.audio === audio) onError(layer);
      };
      active.set(key, {
        gain,
        audio,
        play: () =>
          void audio.play().catch((error) => {
            if (running && error?.name !== "AbortError") failed();
          }),
        stop: () => {
          audio.onerror = null;
          audio.pause();
          audio.removeAttribute("src");
          audio.load();
        },
      });
      audio.onerror = failed;
      audio.src = clip.url;
      if (running) active.get(key)?.play?.();
    } else if (typeof layer === "number") {
      const rate = 24000;
      const buffer = context.createBuffer(2, rate * (11 + layer), rate);
      for (let channel = 0; channel < 2; channel++)
        soundSamples(layer, rate, buffer.getChannelData(channel));
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      source.start();
      active.set(key, { gain, stop: () => source.stop() });
    }
    return gain;
  }
  function update(mix: Mix) {
    const keep = new Set<string>();
    function set(layer: number | Recording, level: number) {
      if (!level) return;
      const key = typeof layer === "number" ? String(layer) : recordingKey(layer);
      keep.add(key);
      const gain = active.get(key)?.gain ?? start(key, layer);
      gain.gain.setTargetAtTime(level / 100, context.currentTime, 0.03);
    }
    mix.levels.forEach((level, i) => set(i, level));
    mix.online?.forEach((clip) => set(clip, clip.level));
    for (const [key, node] of active)
      if (!keep.has(key)) {
        active.delete(key);
        node.stop();
        node.gain.disconnect();
      }
  }
  return {
    update,
    close: () => {
      for (const node of active.values()) node.stop();
      active.clear();
      return context.close();
    },
    pause: () => {
      running = false;
      for (const { audio } of active.values()) audio?.pause();
      return context.suspend();
    },
    play: () => {
      running = true;
      for (const node of active.values()) node.play?.();
      return context.resume();
    },
  };
}
