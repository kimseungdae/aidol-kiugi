// 상황별 BGM — WebAudio 합성 루프 (외부 음원 없음)
// 타이틀: 따뜻한 팝 아르페지오 / 월드: 차분한 탐험 루프 / 무대: 빠른 공연 루프
// 자동재생 정책: unlock()은 사용자 상호작용 뒤에만 호출된다. 곡 전환은 마스터 게인 페이드.
export type BgmScene = "title" | "world" | "stage";

interface SceneDef {
  bpm: number;
  gain: number;
  // 마디별 코드 루트(MIDI)와 코드 톤(반음 오프셋)
  chords: { root: number; tones: number[] }[];
  melody: (number | null)[]; // 16스텝, 코드 톤 인덱스+옥타브 오프셋(반음)
  bassSteps: number[]; // 베이스를 치는 스텝
  kickSteps: number[];
  hatEvery: number; // 0이면 없음
  melodyWave: OscillatorType;
  padWave: OscillatorType;
}

const SCENES: Record<BgmScene, SceneDef> = {
  title: {
    bpm: 96, gain: 0.5,
    chords: [
      { root: 48, tones: [0, 4, 7, 11] }, // Cmaj7
      { root: 45, tones: [0, 3, 7, 10] }, // Am7
      { root: 41, tones: [0, 4, 7, 11] }, // Fmaj7
      { root: 43, tones: [0, 4, 7, 10] }, // G7
    ],
    melody: [12, null, 16, null, 19, null, 16, 12, null, 14, null, 16, null, null, 12, null],
    bassSteps: [0, 8], kickSteps: [], hatEvery: 0,
    melodyWave: "triangle", padWave: "sine",
  },
  world: {
    bpm: 84, gain: 0.42,
    chords: [
      { root: 50, tones: [0, 4, 7, 11] }, // Dmaj7
      { root: 47, tones: [0, 3, 7, 10] }, // Bm7
      { root: 43, tones: [0, 4, 7, 11] }, // Gmaj7
      { root: 45, tones: [0, 4, 7, 10] }, // A7
    ],
    melody: [12, null, null, 16, null, null, 14, null, 12, null, null, 11, null, 12, null, null],
    bassSteps: [0, 10], kickSteps: [], hatEvery: 0,
    melodyWave: "sine", padWave: "triangle",
  },
  stage: {
    bpm: 132, gain: 0.55,
    chords: [
      { root: 48, tones: [0, 4, 7] },
      { root: 48, tones: [0, 4, 7] },
      { root: 45, tones: [0, 3, 7] },
      { root: 43, tones: [0, 4, 7] },
    ],
    melody: [12, 16, 19, 16, 12, 16, 19, 24, 19, 16, 12, 16, 14, 16, 19, 16],
    bassSteps: [0, 2, 4, 6, 8, 10, 12, 14], kickSteps: [0, 4, 8, 12], hatEvery: 2,
    melodyWave: "square", padWave: "triangle",
  },
};

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class BgmEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | undefined;
  private scene: BgmScene | null = null;
  private pending: BgmScene | null = null;
  private muted = false;
  private unlocked = false;
  private step = 0;
  private nextTime = 0;

  /** 사용자 상호작용(탭/클릭) 뒤에만 호출 — 자동재생 정책 준수 */
  unlock() {
    this.unlocked = true;
    this.ensureCtx();
    if (this.ctx?.state === "suspended") void this.ctx.resume();
    this.apply();
  }

  setScene(scene: BgmScene | null, muted: boolean) {
    this.muted = muted;
    if (scene !== this.scene && scene !== this.pending) {
      this.pending = scene;
      // 전환 페이드: 살짝 줄였다가 새 곡에서 복귀
      if (this.ctx && this.master && this.scene) {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setValueAtTime(this.master.gain.value, t);
        this.master.gain.linearRampToValueAtTime(0.12, t + 0.35);
      }
    }
    this.apply();
  }

  private ensureCtx() {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  private apply() {
    if (!this.unlocked) return; // 상호작용 전에는 재생 시도하지 않는다
    this.ensureCtx();
    if (!this.ctx || !this.master) return;
    const target = this.pending ?? this.scene;
    if (this.muted || !target) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(this.master.gain.value, t);
      this.master.gain.linearRampToValueAtTime(0, t + 0.4);
      if (!target) { this.scene = null; this.pending = null; this.stopScheduler(); }
      return;
    }
    if (this.timer === undefined) {
      this.scene = target;
      this.pending = null;
      this.step = 0;
      this.nextTime = this.ctx.currentTime + 0.06;
      this.timer = window.setInterval(() => this.schedule(), 90);
    }
    const def = SCENES[target];
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(def.gain, t + 0.7);
  }

  private stopScheduler() {
    if (this.timer !== undefined) window.clearInterval(this.timer);
    this.timer = undefined;
  }

  private note(freq: number, at: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(this.master);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  private schedule() {
    if (!this.ctx || !this.scene) return;
    // 마디 경계에서 pending 곡으로 전환
    if (this.pending !== null && this.step % 16 === 0) {
      this.scene = this.pending;
      this.pending = null;
      this.step = 0;
      const def = SCENES[this.scene];
      const t = this.ctx.currentTime;
      if (this.master && !this.muted) {
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setValueAtTime(this.master.gain.value, t);
        this.master.gain.linearRampToValueAtTime(def.gain, t + 0.7);
      }
    }
    const def = SCENES[this.scene];
    const stepDur = 60 / def.bpm / 4; // 16분음표
    while (this.nextTime < this.ctx.currentTime + 0.28) {
      const bar = Math.floor(this.step / 16) % def.chords.length;
      const s = this.step % 16;
      const chord = def.chords[bar]!;
      const at = this.nextTime;
      // 패드: 마디 첫 스텝에 코드 톤 길게
      if (s === 0) {
        for (const toneOff of chord.tones) {
          this.note(midi(chord.root + 12 + toneOff), at, stepDur * 16, def.padWave, 0.028);
        }
      }
      if (def.bassSteps.includes(s)) {
        this.note(midi(chord.root), at, stepDur * 1.8, "triangle", 0.11);
      }
      if (def.kickSteps.includes(s)) {
        this.note(130, at, 0.16, "sine", 0.2, 48);
      }
      if (def.hatEvery > 0 && s % def.hatEvery === 1) {
        this.note(6800, at, 0.04, "square", 0.014);
      }
      const mel = def.melody[s];
      if (mel !== null && mel !== undefined) {
        this.note(midi(chord.root + 12 + mel), at, stepDur * 1.7, def.melodyWave, this.scene === "stage" ? 0.045 : 0.07);
      }
      this.step += 1;
      this.nextTime += stepDur;
    }
  }
}

export const bgm = new BgmEngine();

// BGM 켜기/끄기 설정 (localStorage, 기본 켜짐)
const BGM_KEY = "aidol-bgm-on";
export function loadBgmOn(): boolean {
  try {
    return window.localStorage.getItem(BGM_KEY) !== "0";
  } catch {
    return true;
  }
}
export function saveBgmOn(on: boolean) {
  try {
    window.localStorage.setItem(BGM_KEY, on ? "1" : "0");
  } catch { /* 무시 */ }
}
