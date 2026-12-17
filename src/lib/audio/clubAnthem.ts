import type { ClubAnthemId } from "@/lib/canvas/framePresets";

interface NoteEvent {
  midi: number;
  beats: number;
}

interface AnthemScore {
  title: string;
  audioUrl?: string;
  bpm: number;
  notes: NoteEvent[];
}

// Original stadium-style instrumental brass/organ phrases per football club theme.
const SCORES: Record<ClubAnthemId, AnthemScore> = {
  "fcb-blaugrana": {
    title: "Cant del Barca (Official Anthem)",
    audioUrl: "/audio/fcb-blaugrana.mp3",
    bpm: 112,
    notes: [
      { midi: 60, beats: 1 },
      { midi: 64, beats: 0.5 },
      { midi: 67, beats: 0.5 },
      { midi: 72, beats: 1.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 64, beats: 1.5 },
      { midi: 67, beats: 0.5 },
      { midi: 69, beats: 1 },
      { midi: 65, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 2 },
      { midi: 67, beats: 1 },
      { midi: 72, beats: 1.5 },
      { midi: 74, beats: 0.5 },
      { midi: 76, beats: 1.5 },
      { midi: 72, beats: 0.5 },
      { midi: 74, beats: 1 },
      { midi: 71, beats: 1 },
      { midi: 72, beats: 2 },
    ],
  },
  "mu-red-devils": {
    title: "Glory, Glory Man United",
    audioUrl: "/audio/mu-red-devils.mp3",
    bpm: 118,
    notes: [
      { midi: 62, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 67, beats: 0.5 },
      { midi: 69, beats: 1 },
      { midi: 71, beats: 1.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 1.5 },
      { midi: 64, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 71, beats: 1 },
      { midi: 74, beats: 1.5 },
      { midi: 72, beats: 0.5 },
      { midi: 71, beats: 1 },
      { midi: 69, beats: 1 },
      { midi: 67, beats: 2 },
    ],
  },
  "rm-los-blancos": {
    title: "Hala Madrid...y nada mas",
    audioUrl: "/audio/rm-los-blancos.mp3",
    bpm: 102,
    notes: [
      { midi: 60, beats: 1 },
      { midi: 67, beats: 1.5 },
      { midi: 64, beats: 0.5 },
      { midi: 69, beats: 1 },
      { midi: 67, beats: 2 },
      { midi: 65, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 64, beats: 2 },
      { midi: 67, beats: 1 },
      { midi: 72, beats: 1.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 69, beats: 1 },
      { midi: 71, beats: 1 },
      { midi: 72, beats: 2 },
    ],
  },
  "dr-doom": {
    title: "Latveria Iron March (Synth Brass)",
    bpm: 94,
    notes: [
      { midi: 45, beats: 1 },
      { midi: 52, beats: 1 },
      { midi: 57, beats: 1.5 },
      { midi: 58, beats: 0.5 },
      { midi: 57, beats: 1 },
      { midi: 55, beats: 1 },
      { midi: 52, beats: 2 },
      { midi: 45, beats: 1 },
      { midi: 57, beats: 1 },
      { midi: 60, beats: 1.5 },
      { midi: 59, beats: 0.5 },
      { midi: 57, beats: 1 },
      { midi: 55, beats: 1 },
      { midi: 52, beats: 2 },
    ],
  },
  "iron-man": {
    title: "Stark Arc Reactor Riff (Power Synth)",
    bpm: 124,
    notes: [
      { midi: 52, beats: 1 },
      { midi: 55, beats: 1 },
      { midi: 55, beats: 0.5 },
      { midi: 57, beats: 0.5 },
      { midi: 57, beats: 1 },
      { midi: 60, beats: 0.5 },
      { midi: 59, beats: 0.5 },
      { midi: 60, beats: 0.5 },
      { midi: 59, beats: 0.5 },
      { midi: 60, beats: 0.5 },
      { midi: 57, beats: 0.5 },
      { midi: 55, beats: 1 },
      { midi: 55, beats: 0.5 },
      { midi: 57, beats: 1.5 },
    ],
  },
  "captain-america": {
    title: "First Avenger March (Heroic Brass)",
    bpm: 114,
    notes: [
      { midi: 60, beats: 1 },
      { midi: 67, beats: 1.5 },
      { midi: 67, beats: 0.5 },
      { midi: 69, beats: 1 },
      { midi: 71, beats: 1 },
      { midi: 72, beats: 2 },
      { midi: 67, beats: 1 },
      { midi: 76, beats: 1.5 },
      { midi: 74, beats: 0.5 },
      { midi: 72, beats: 1 },
      { midi: 71, beats: 1 },
      { midi: 72, beats: 2 },
    ],
  },
};

let audioCtx: AudioContext | null = null;
let loopTimer: number | null = null;
let activeAnthemId: ClubAnthemId | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
const activeNodes = new Set<AudioNode>();

function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx || audioCtx.state === "closed") {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function schedulePhrase(ctx: AudioContext, score: AnthemScore): number {
  const beatSec = 60 / score.bpm;
  let offset = ctx.currentTime + 0.04;
  let totalSec = 0;

  for (const n of score.notes) {
    const dur = n.beats * beatSec;
    const freq = midiToHz(n.midi);

    // Dual-oscillator brass/organ blend passed through a warm low-pass filter
    const lead = ctx.createOscillator();
    const pad = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    lead.type = "triangle";
    lead.frequency.setValueAtTime(freq, offset);

    pad.type = "sawtooth";
    pad.frequency.setValueAtTime(freq * 0.5, offset);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1650, offset);

    gain.gain.setValueAtTime(0.0001, offset);
    gain.gain.linearRampToValueAtTime(0.11, offset + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.045, offset + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, offset + Math.max(0.08, dur - 0.02));

    lead.connect(filter);
    pad.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    activeNodes.add(lead);
    activeNodes.add(pad);
    activeNodes.add(gain);

    lead.start(offset);
    pad.start(offset);
    lead.stop(offset + dur);
    pad.stop(offset + dur);

    lead.onended = () => {
      activeNodes.delete(lead);
      activeNodes.delete(pad);
      activeNodes.delete(gain);
    };

    offset += dur;
    totalSec += dur;
  }

  return totalSec;
}

export function getAnthemMeta(id: ClubAnthemId): { title: string } {
  return { title: SCORES[id].title };
}

export function getPlayingClubAnthem(): ClubAnthemId | null {
  return activeAnthemId;
}

export function stopClubAnthem(): void {
  activeAnthemId = null;
  if (loopTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(loopTimer);
    loopTimer = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
      activeAudioEl.src = "";
    } catch {
      /* ignore teardown errors */
    }
    activeAudioEl = null;
  }
  activeNodes.forEach((node) => {
    try {
      if ("stop" in node && typeof (node as OscillatorNode).stop === "function") {
        (node as OscillatorNode).stop();
      }
      node.disconnect();
    } catch {
      /* ignore already stopped nodes */
    }
  });
  activeNodes.clear();
}

function playSynthesizedAnthem(id: ClubAnthemId, score: AnthemScore): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    activeAnthemId = id;

    const queueLoop = () => {
      if (activeAnthemId !== id || !audioCtx) return;
      const phraseSec = schedulePhrase(audioCtx, score);
      loopTimer = window.setTimeout(queueLoop, Math.round((phraseSec + 0.25) * 1000));
    };

    queueLoop();
    return true;
  } catch {
    stopClubAnthem();
    return false;
  }
}

export function playClubAnthem(id: ClubAnthemId): boolean {
  stopClubAnthem();
  const score = SCORES[id];

  if (score.audioUrl && typeof Audio !== "undefined") {
    try {
      const el = new Audio(score.audioUrl);
      el.loop = true;
      el.volume = 0.78;
      activeAudioEl = el;
      activeAnthemId = id;
      void el.play().catch(() => {
        if (activeAudioEl === el) {
          activeAudioEl = null;
          playSynthesizedAnthem(id, score);
        }
      });
      return true;
    } catch {
      activeAudioEl = null;
    }
  }

  return playSynthesizedAnthem(id, score);
}
