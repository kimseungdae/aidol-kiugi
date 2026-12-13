import { useEffect, useRef, useState } from "react";
import { Play, SkipForward, Volume2, VolumeX } from "lucide-react";
import introVideoUrl from "./assets/intro-cf.mp4";
import introPosterUrl from "./assets/intro-poster.jpg";

// ---------- 인트로 CF 영상 설정 (localStorage) ----------
export type IntroVideoPref = "always" | "first" | "never";
const PREF_KEY = "aidol-intro-video-pref";
const SEEN_KEY = "aidol-intro-video-seen";

export function loadIntroVideoPref(): IntroVideoPref {
  try {
    const v = window.localStorage.getItem(PREF_KEY);
    return v === "first" || v === "never" ? v : "always";
  } catch {
    return "always";
  }
}
export function saveIntroVideoPref(pref: IntroVideoPref) {
  try {
    window.localStorage.setItem(PREF_KEY, pref);
  } catch { /* 저장 실패해도 게임은 계속 */ }
}
/** 게임 시작 시 인트로 영상을 띄울지 (기본값: 매번 보기) */
export function shouldShowIntroVideo(): boolean {
  const pref = loadIntroVideoPref();
  if (pref === "never") return false;
  if (pref === "first") {
    try {
      return window.localStorage.getItem(SEEN_KEY) !== "1";
    } catch {
      return true;
    }
  }
  return true;
}
function markIntroVideoSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, "1");
  } catch { /* 무시 */ }
}

/** 게임 시작 전체화면 인트로 CF. 종료/건너뛰기/로드 실패 시 onDone으로 타이틀 진입. */
export function IntroVideoScreen({ onDone }: { onDone: () => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const doneRef = useRef(false);
  const [muted, setMuted] = useState(true);
  const [needsTap, setNeedsTap] = useState(false);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(0);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    markIntroVideoSeen();
    onDone();
  };

  // 음소거 자동재생 시도, 막히면 '탭하여 재생' 오버레이
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    const attempt = video.play();
    if (attempt) {
      attempt.then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
    }
  }, []);

  const playWithSound = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    setMuted(false);
    void video.play().then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const next = !muted;
    video.muted = next;
    setMuted(next);
    if (video.paused) void video.play().then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
  };

  return (
    <div className="relative flex h-full w-full flex-col bg-black select-none">
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        {!failed ? (
          <video
            ref={videoRef}
            src={introVideoUrl}
            poster={introPosterUrl}
            muted={muted}
            playsInline
            autoPlay
            preload="auto"
            aria-label="아이돌 키우기 인트로 CF 영상"
            className="h-full w-full object-contain"
            onEnded={finish}
            onError={() => setFailed(true)}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration > 0) setProgress(Math.min(1, v.currentTime / v.duration));
            }}
          />
        ) : (
          <div className="px-6 text-center">
            <img src={introPosterUrl} alt="아이돌 키우기 인트로" className="mx-auto w-full max-w-[420px] rounded-[20px]" />
            <p className="mt-4 text-[14px] font-bold text-white/85">인트로 영상을 불러오지 못했어요.</p>
          </div>
        )}

        {needsTap && !failed && (
          <button
            type="button"
            onClick={playWithSound}
            aria-label="탭하여 인트로 영상 재생"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/45 text-white"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#ff5a76] shadow-[0_10px_28px_rgba(255,90,118,0.6)]">
              <Play size={30} aria-hidden />
            </span>
            <span className="font-display text-[18px]">탭하여 재생</span>
            <span className="text-[12.5px] font-bold text-white/75">아이돌 키우기 인트로 CF</span>
          </button>
        )}
      </div>

      {/* 진행 바 */}
      <div className="h-1 w-full bg-white/15" aria-hidden>
        <div className="h-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>

      <div className="flex items-center justify-between px-4 pt-3 pb-safe-offset-4">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? "인트로 영상 소리 켜기" : "인트로 영상 소리 끄기"}
          aria-pressed={!muted}
          className="flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2.5 text-[13px] font-bold text-white active:scale-95"
        >
          {muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
          {muted ? "소리 켜기" : "소리 끄기"}
        </button>
        <button
          type="button"
          onClick={finish}
          aria-label="인트로 영상 건너뛰기"
          className="flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 font-display text-[15px] text-[#2b2430] active:scale-95"
        >
          건너뛰기 <SkipForward size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}
