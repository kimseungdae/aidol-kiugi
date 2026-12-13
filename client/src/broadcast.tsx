// 방송·CF·투어 증분: 토크쇼 미니게임 · CF 촬영 미니게임/광고판 · 부산/제주 투어
// 게임 수치 적용(보상/저장)은 App.tsx가 맡고, 여기는 콘텐츠 정의와 플레이 UI를 담당한다.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays, Camera, Check, Heart, MapPin, Megaphone, Mountain, Plane,
  Sparkles, Star, TriangleAlert, Trophy, Tv, Users, Wallet, Waves,
} from "lucide-react";
import { PersonAvatar, type Look } from "./Character";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fmtMoney = (v: number) => `${Math.round(v).toLocaleString("ko-KR")}만원`;
const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

export interface BroadcastMember {
  id: string; name: string; look: Look; personality: string; interest: string;
  vocal: number; dance: number; charm: number; fatigue: number;
  affection: number; fandom: number;
}

// ---------- 공용 타이밍 바 (리액션/셔터 판정) ----------
export type TimingGrade = "perfect" | "good" | "miss";
export const timingGradeOf = (pos: number, center: number, width: number): TimingGrade => {
  const d = Math.abs(pos - center);
  if (d <= width / 2) return "perfect";
  if (d <= width * 1.15) return "good";
  return "miss";
};

function TimingBar({ center, width, speed, buttonLabel, hint, onJudge }: {
  center: number; width: number; speed: number; // speed: 초당 이동량(0~100 기준)
  buttonLabel: string; hint: string;
  onJudge: (pos: number, grade: TimingGrade) => void;
}) {
  const [pos, setPos] = useState(0);
  const posRef = useRef(0);
  const dirRef = useRef(1);
  const doneRef = useRef(false);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let p = posRef.current + dirRef.current * speed * dt;
      if (p >= 100) { p = 100 - (p - 100); dirRef.current = -1; }
      if (p <= 0) { p = -p; dirRef.current = 1; }
      posRef.current = clamp(p, 0, 100);
      setPos(posRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed]);
  const press = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onJudge(posRef.current, timingGradeOf(posRef.current, center, width));
  };
  return (
    <div>
      <div className="relative h-9 overflow-hidden rounded-full bg-[#f6e8dd]" role="img"
        aria-label="타이밍 게이지: 마커가 분홍 구간에 들어왔을 때 버튼을 누르세요">
        <div className="absolute top-0 h-full rounded-full bg-[#ffb8c5]"
          style={{ left: `${center - width * 1.15}%`, width: `${width * 2.3}%` }} aria-hidden />
        <div className="absolute top-0 h-full rounded-full bg-[#ff5a76]"
          style={{ left: `${center - width / 2}%`, width: `${width}%` }} aria-hidden />
        <div className="absolute top-0 h-full w-[5px] -translate-x-1/2 rounded bg-[#2b2430] shadow"
          style={{ left: `${pos}%` }} aria-hidden />
      </div>
      <p className="mt-1.5 text-center text-[12px] font-bold text-[#8a7a88]">{hint}</p>
      <button type="button" onClick={press} aria-label={buttonLabel}
        className="mt-2 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3.5 font-display text-[18px] text-white shadow-[0_8px_22px_rgba(255,90,118,0.5)] active:scale-95">
        {buttonLabel}
      </button>
    </div>
  );
}

// ---------- 1. 방송 토크쇼 미니게임 ----------
export const TALKSHOW_COOLDOWN = 4;
export const TALKSHOW_FATIGUE = 14;

type AnswerStyle = "솔직" | "유머" | "감동" | "열정";
const PERSONALITY_STYLE: Record<string, { best: AnswerStyle; worst: AnswerStyle; hint: string }> = {
  "열정형": { best: "열정", worst: "감동", hint: "열정적인 답변이 잘 먹혀요" },
  "차분형": { best: "솔직", worst: "유머", hint: "차분하고 솔직한 답변이 잘 먹혀요" },
  "솔직형": { best: "솔직", worst: "감동", hint: "꾸밈없는 솔직한 답변이 잘 먹혀요" },
  "몽상형": { best: "감동", worst: "유머", hint: "감성적인 답변이 잘 먹혀요" },
  "다정형": { best: "감동", worst: "열정", hint: "따뜻한 답변이 잘 먹혀요" },
  "승부욕형": { best: "열정", worst: "솔직", hint: "승부욕 넘치는 답변이 잘 먹혀요" },
};

interface TalkQuestion {
  mc: string;
  answers: { text: string; style: AnswerStyle; reaction: string }[];
}
const TALK_QUESTIONS: TalkQuestion[] = [
  {
    mc: "연습생 시절, 가장 힘들었던 순간은 언제였나요?",
    answers: [
      { text: "솔직히 그만두고 싶었던 밤도 있었어요. 그래도 아침이면 다시 연습실로 갔죠.", style: "솔직", reaction: "MC가 고개를 끄덕여요. 진솔한 이야기에 스튜디오가 조용해졌어요." },
      { text: "힘들 때마다 거울 속 제 얼굴이랑 눈싸움을 했어요. 제가 이겼습니다!", style: "유머", reaction: "방청객이 빵 터졌어요! MC도 배를 잡고 웃어요." },
      { text: "팬분들 응원 댓글을 읽으며 울었던 밤이요. 그게 저를 버티게 했어요.", style: "감동", reaction: "스튜디오에 따뜻한 박수가 번져요. 카메라가 눈시울을 잡아요." },
      { text: "힘든 건 당연하죠. 정상에 가려면 그 정도는 이겨내야 해요!", style: "열정", reaction: "MC가 감탄해요. \"이 열정, 진짜네요!\"" },
    ],
  },
  {
    mc: "라이벌 그룹을 보면 어떤 생각이 드세요?",
    answers: [
      { text: "부럽기도 하고, 솔직히 질투도 나요. 그래서 더 연습하게 돼요.", style: "솔직", reaction: "솔직한 고백에 MC가 \"인간미 있네요\"라며 웃어요." },
      { text: "라이벌이요? 제 라이벌은 어제의 저예요. 매일 지고 있어요.", style: "유머", reaction: "재치 있는 답변에 자막이 번쩍여요. 클립 각이에요!" },
      { text: "다 같이 잘됐으면 좋겠어요. 무대는 함께 빛나는 거니까요.", style: "감동", reaction: "훈훈한 분위기! 방청객이 하트를 날려요." },
      { text: "다음 차트에서는 꼭 이길 거예요. 지켜봐 주세요!", style: "열정", reaction: "선전포고에 스튜디오가 후끈해졌어요!" },
    ],
  },
  {
    mc: "팬들에게 꼭 하고 싶은 말이 있다면요?",
    answers: [
      { text: "부족한 저를 좋아해 주셔서 감사해요. 실망시키지 않을게요.", style: "솔직", reaction: "담백한 감사 인사에 팬석에서 환호가 터져요." },
      { text: "제 팬분들, 오늘 집에 가서 자랑하세요. 저랑 눈 마주쳤다고요!", style: "유머", reaction: "팬서비스 만점! 방청석이 난리가 났어요." },
      { text: "여러분의 하루에 제 노래가 작은 위로가 됐으면 해요.", style: "감동", reaction: "MC까지 울컥했어요. 명장면 탄생이에요." },
      { text: "가장 큰 무대에서 제일 먼저 인사드릴게요. 약속해요!", style: "열정", reaction: "뜨거운 약속에 박수가 쏟아져요!" },
    ],
  },
  {
    mc: "데뷔 무대 직전, 무슨 생각을 하셨나요?",
    answers: [
      { text: "다리가 후들거렸어요. 솔직히 도망가고 싶었죠.", style: "솔직", reaction: "의외의 솔직함에 MC가 공감하며 웃어요." },
      { text: "\"넘어지면 그게 안무다\"라고 세뇌했어요. 다행히 안 넘어졌죠.", style: "유머", reaction: "폭소! 이 장면은 짤로 돌아다닐 거예요." },
      { text: "연습실 거울 앞에서 울던 제가 떠올라서 눈물이 났어요.", style: "감동", reaction: "데뷔 서사에 스튜디오가 뭉클해졌어요." },
      { text: "\"오늘부터 시작이다.\" 그 생각 하나로 무대에 올랐어요.", style: "열정", reaction: "단단한 눈빛에 MC가 엄지를 치켜세워요." },
    ],
  },
  {
    mc: "요즘 가장 빠져 있는 게 있다면요?",
    answers: [
      { text: "연습 끝나고 혼자 먹는 야식이요. 이건 못 끊겠어요.", style: "솔직", reaction: "공감 폭발! MC도 야식 토크에 빠져들어요." },
      { text: "제 무대 영상 댓글 읽기가 취미예요. 악플은 제가 이깁니다.", style: "유머", reaction: "능청스러운 답변에 웃음이 터졌어요." },
      { text: "팬분들이 보내주신 편지를 모아 읽는 시간이 제일 행복해요.", style: "감동", reaction: "팬사랑 인증! 팬덤이 더 단단해질 거예요." },
      { text: "새 안무 연구요. 다음 무대는 더 강렬하게 갈 거예요!", style: "열정", reaction: "기대감 상승! 다음 앨범이 궁금해져요." },
    ],
  },
  {
    mc: "10년 뒤의 나에게 한마디 한다면요?",
    answers: [
      { text: "\"그때 포기 안 하길 잘했지?\"라고 말해주고 싶어요.", style: "솔직", reaction: "담담한 한마디에 여운이 남아요." },
      { text: "\"아직도 야식 먹고 있지?\" …네, 그럴 것 같아요.", style: "유머", reaction: "마지막까지 웃음! MC가 정리 멘트를 놓쳤어요." },
      { text: "\"팬분들 곁에 오래 있어줘서 고마워.\" 그 말을 듣고 싶어요.", style: "감동", reaction: "따뜻한 마무리예요. 박수가 길게 이어져요." },
      { text: "\"정상에서 보자.\" 지금의 제가 약속할게요.", style: "열정", reaction: "포부에 스튜디오가 술렁여요. 대형 신인 등장!" },
    ],
  },
];

export interface TalkShowResult {
  score: number; // 0~100
  tier: "대박" | "호평" | "무난" | "밈";
  detail: string;
}

export function TalkShowModal({ member, groupName, onFinish, onClose }: {
  member: BroadcastMember; groupName: string;
  onFinish: (result: TalkShowResult) => void; onClose: () => void;
}) {
  const questions = useMemo(() => shuffle(TALK_QUESTIONS).slice(0, 3), []);
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<"answer" | "timing" | "feedback">("answer");
  const [chosen, setChosen] = useState<TalkQuestion["answers"][number] | null>(null);
  const [feedback, setFeedback] = useState("");
  const [total, setTotal] = useState(0);
  const stylePref = PERSONALITY_STYLE[member.personality] ?? PERSONALITY_STYLE["열정형"]!;
  const question = questions[round]!;
  const sweetWidth = clamp(15 + member.charm * 0.09 + member.affection * 0.05, 15, 30);
  const sweetCenter = useMemo(() => 32 + Math.random() * 36, [round]);

  const chooseAnswer = (answer: TalkQuestion["answers"][number]) => {
    const match = answer.style === stylePref.best ? 10 : answer.style === stylePref.worst ? 0 : 5;
    const points = 8 + match + member.charm / 12 + member.affection / 25;
    setChosen(answer);
    setTotal((t) => t + points);
    setPhase("timing");
  };
  const judgeTiming = (_pos: number, grade: TimingGrade) => {
    const points = grade === "perfect" ? 12 : grade === "good" ? 7 : 1;
    setTotal((t) => t + points);
    setFeedback(
      grade === "perfect" ? "완벽한 리액션 타이밍! 카메라가 클로즈업을 잡았어요. 📸"
      : grade === "good" ? "괜찮은 리액션이에요. 방송 분량이 확보됐어요."
      : "리액션이 한 박자 늦었어요… MC가 어색하게 웃어요. 😅",
    );
    setPhase("feedback");
  };
  const next = () => {
    if (round < questions.length - 1) {
      setRound(round + 1);
      setChosen(null);
      setPhase("answer");
      return;
    }
    const score = clamp(Math.round((total / 126) * 100), 0, 100);
    const tier: TalkShowResult["tier"] = score >= 78 ? "대박" : score >= 58 ? "호평" : score >= 40 ? "무난" : "밈";
    const detail =
      tier === "대박" ? "토크쇼 대박! 클립이 실시간 인기 영상이 됐어요."
      : tier === "호평" ? "호평 속에 방송이 끝났어요. 예능감이 인정받았어요."
      : tier === "무난" ? "무난하게 방송을 마쳤어요. 다음엔 더 터뜨려봐요."
      : "어색한 리액션이 밈이 됐어요… 그래도 이름은 알려졌어요.";
    onFinish({ score, tier, detail });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#2b2430]/55 p-4 backdrop-blur-[2px]">
      <div className="modal-in max-h-[94%] w-full max-w-[430px] overflow-y-auto rounded-[28px] bg-[#1d1830] p-4 text-white shadow-2xl"
        role="dialog" aria-label={`${member.name} 토크쇼 출연`}>
        <p className="flex items-center gap-1.5 font-display text-[13px] text-[#ffd166]">
          <Tv size={16} aria-hidden /> 심야 토크쇼 「별빛 라운지」 · {groupName} {member.name} 출연
        </p>
        <div className="mt-2 flex items-center gap-3">
          <div className="shrink-0 rounded-[22px] bg-white/10 p-1">
            <PersonAvatar look={member.look} size={72} mood="talk" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[18px] leading-tight">
              질문 {Math.min(round + 1, 3)}/3
              <span className="ml-2 rounded-full bg-[#ff5a76] px-2 py-0.5 text-[11px] font-bold">
                {member.personality} · {stylePref.best} 답변 유리
              </span>
            </p>
            <p className="mt-1 text-[12px] font-bold text-white/70">
              매력 {Math.floor(member.charm)} · 호감도 {Math.round(member.affection)} · 개인 팬덤 {Math.floor(member.fandom)}
              <br />매력과 호감도가 높을수록 답변 점수와 리액션 구간이 좋아져요.
            </p>
            <div className="mt-1.5 flex gap-1" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= round ? "bg-[#ffd166]" : "bg-white/20"}`} />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 rounded-3xl bg-white/10 p-3.5">
          <p className="text-[11.5px] font-bold text-[#ffb8c5]">MC 질문</p>
          <p className="mt-0.5 text-[16px] leading-relaxed font-bold">“{question.mc}”</p>
        </div>

        {phase === "answer" && (
          <div className="mt-3 flex flex-col gap-2">
            {question.answers.map((answer) => (
              <button key={answer.text} type="button" onClick={() => chooseAnswer(answer)}
                aria-label={`${answer.style} 답변: ${answer.text}`}
                className="rounded-2xl border-2 border-white/15 bg-white/8 px-3.5 py-3 text-left transition active:scale-[0.98] active:border-[#ffd166]">
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold text-[#ffd166]">{answer.style}</span>
                <span className="mt-1 block text-[14px] leading-relaxed font-bold">{answer.text}</span>
              </button>
            ))}
          </div>
        )}

        {phase === "timing" && chosen && (
          <div className="mt-3 rounded-3xl bg-white p-3.5 text-[#2b2430]">
            <p className="text-[13.5px] leading-relaxed font-bold">{chosen.reaction}</p>
            <p className="mt-2 mb-2 text-center font-display text-[15px] text-[#e5484d]">
              지금이 리액션 타이밍! 카메라가 {member.name}을(를) 비춰요
            </p>
            <TimingBar center={sweetCenter} width={sweetWidth} speed={62 + round * 14}
              buttonLabel="리액션!" hint="마커가 진한 분홍 구간에 들어왔을 때 누르세요"
              onJudge={judgeTiming} />
          </div>
        )}

        {phase === "feedback" && (
          <div className="mt-3 rounded-3xl bg-white p-3.5 text-center text-[#2b2430]">
            <p className="text-[15px] leading-relaxed font-bold">{feedback}</p>
            <button type="button" onClick={next}
              aria-label={round < 2 ? "다음 질문으로" : "방송 결과 확인하기"}
              className="mt-3 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white active:scale-95">
              {round < 2 ? "다음 질문" : "방송 결과 확인하기"}
            </button>
          </div>
        )}

        {phase === "answer" && round === 0 && (
          <button type="button" onClick={onClose} aria-label="토크쇼 출연 취소"
            className="mt-2 w-full py-1 text-[12.5px] font-bold text-white/60 active:scale-95">
            출연 취소하기 (보상·쿨다운 없음)
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- 2. CF 촬영 미니게임 + 광고판 ----------
export interface CfBillboard {
  memberId: string; memberName: string; brand: string;
  grade: string; score: number; startDay: number; endDay: number;
  hair: string; outfit: string; skin: string;
}
export const cfGradeMeta = (score: number) =>
  score >= 85 ? { grade: "S", label: "S등급 · 대박 컷", mult: 1.6, fandomMult: 1.8, billboardDays: 14, color: "#f59e0b" }
  : score >= 68 ? { grade: "A", label: "A등급 · 좋은 컷", mult: 1.3, fandomMult: 1.4, billboardDays: 10, color: "#7c5cff" }
  : score >= 48 ? { grade: "B", label: "B등급 · 무난한 컷", mult: 1.0, fandomMult: 1.0, billboardDays: 7, color: "#2bb3a3" }
  : { grade: "C", label: "C등급 · 아쉬운 컷", mult: 0.75, fandomMult: 0.7, billboardDays: 5, color: "#e88ca0" };

const CF_CONCEPTS: Record<string, { concept: string; pose: string; line: string }> = {
  "청량 음료": { concept: "청량하고 상큼한 여름 무드", pose: "상큼 윙크", line: "한 모금에 여름이 팡!" },
  "화장품": { concept: "우아하고 빛나는 뷰티 무드", pose: "우아한 미소", line: "빛나는 나를 만나요" },
  "운동화": { concept: "역동적이고 에너지 넘치는 무드", pose: "역동 점프", line: "멈추지 않는 발걸음" },
  "치킨 프랜차이즈": { concept: "맛있게 먹는 행복한 무드", pose: "맛있게 한입", line: "오늘 밤은 치킨이지!" },
  "스마트폰": { concept: "세련되고 스마트한 무드", pose: "세련된 셀카", line: "내 손안의 새로운 세상" },
};
const CF_POSES = ["상큼 윙크", "우아한 미소", "역동 점프", "맛있게 한입", "세련된 셀카", "깜찍 하트", "카리스마 눈빛", "해맑은 브이"];

export interface CfShootResult { score: number; grade: string; mult: number; fandomMult: number; billboardDays: number }

export function CfShootModal({ member, brand, baseReward, baseFandom, onFinish, onClose }: {
  member: BroadcastMember; brand: string; baseReward: number; baseFandom: number;
  onFinish: (result: CfShootResult) => void; onClose: () => void;
}) {
  const concept = CF_CONCEPTS[brand] ?? { concept: "브랜드와 어울리는 밝은 무드", pose: "해맑은 브이", line: "지금 바로 만나요" };
  const cuts = useMemo(() => [0, 1, 2].map(() =>
    shuffle([concept.pose, ...shuffle(CF_POSES.filter((p) => p !== concept.pose)).slice(0, 2)]),
  ), [concept.pose]);
  const [cut, setCut] = useState(0);
  const [phase, setPhase] = useState<"pose" | "timing" | "feedback">("pose");
  const [chosenPose, setChosenPose] = useState("");
  const [feedback, setFeedback] = useState("");
  const [total, setTotal] = useState(0);
  const sweetWidth = clamp(13 + member.charm * 0.07, 13, 22);
  const sweetCenter = useMemo(() => 34 + Math.random() * 32, [cut]);

  const choosePose = (pose: string) => {
    setChosenPose(pose);
    setTotal((t) => t + (pose === concept.pose ? 18 : 7));
    setPhase("timing");
  };
  const judgeShutter = (_pos: number, grade: TimingGrade) => {
    const points = grade === "perfect" ? 15 : grade === "good" ? 9 : 3;
    setTotal((t) => t + points);
    const poseOk = chosenPose === concept.pose;
    setFeedback(
      grade === "perfect" && poseOk ? "감독이 벌떡 일어났어요! \"이 컷이다!\" 완벽한 컷이에요. 📸"
      : grade === "perfect" ? "셔터 타이밍은 완벽했지만 포즈가 컨셉과 살짝 어긋났어요."
      : grade === "good" && poseOk ? "포즈는 딱 맞았어요. 타이밍만 조금 더 정확했으면!"
      : grade === "good" ? "무난한 컷이에요. 감독이 고개를 끄덕여요."
      : "눈을 감은 컷이 찍혔어요… 감독이 다시 찍자고 해요. 😅",
    );
    setPhase("feedback");
  };
  const next = () => {
    if (cut < 2) {
      setCut(cut + 1);
      setPhase("pose");
      return;
    }
    const score = clamp(Math.round(total + member.charm / 15), 0, 100);
    const meta = cfGradeMeta(score);
    onFinish({ score, grade: meta.grade, mult: meta.mult, fandomMult: meta.fandomMult, billboardDays: meta.billboardDays });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#2b2430]/55 p-4 backdrop-blur-[2px]">
      <div className="modal-in max-h-[94%] w-full max-w-[430px] overflow-y-auto rounded-[28px] bg-[#fffaf3] p-4 shadow-2xl"
        role="dialog" aria-label={`${member.name} ${brand} CF 촬영`}>
        <p className="flex items-center gap-1.5 font-display text-[13px] text-[#e5484d]">
          <Camera size={16} aria-hidden /> CF 촬영장 · {brand} × {member.name}
        </p>
        <div className="mt-2 flex items-center gap-3">
          <div className="shrink-0 rounded-[22px] p-1" style={{ background: `${member.look.outfit}22` }}>
            <PersonAvatar look={member.look} size={72} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[18px] leading-tight">컷 {Math.min(cut + 1, 3)}/3 · 컨셉: {concept.concept}</p>
            <p className="mt-1 text-[12px] leading-relaxed font-bold text-[#8a7a88]">
              기본 보수 {fmtMoney(baseReward)} · 개인 팬덤 +{baseFandom} — 촬영 점수에 따라
              S등급 ×1.6 / A ×1.3 / B ×1.0 / C ×0.75로 달라지고, 완성된 광고가 거리 광고판에 걸려요.
            </p>
            <div className="mt-1.5 flex gap-1" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= cut ? "bg-[#ff5a76]" : "bg-[#f0ddcf]"}`} />
              ))}
            </div>
          </div>
        </div>

        {phase === "pose" && (
          <div className="mt-3">
            <p className="text-center text-[13px] font-bold text-[#5c4a58]">
              감독: “{concept.line}” — 컨셉에 맞는 포즈를 골라주세요
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {cuts[cut]!.map((pose) => (
                <button key={pose} type="button" onClick={() => choosePose(pose)}
                  aria-label={`포즈 ${pose} 선택`}
                  className="rounded-3xl border-2 border-[#f0ddcf] bg-white px-2 py-4 font-display text-[15px] text-[#5c4a58] shadow-sm transition active:scale-95 active:border-[#ff5a76]">
                  {pose}
                </button>
              ))}
            </div>
            {cut === 0 && (
            <button type="button" onClick={onClose} aria-label="CF 촬영 미루기"
              className="mt-2 w-full py-1 text-[12.5px] font-bold text-[#8a7a88] active:scale-95">
              촬영 미루기 (오퍼는 그대로 남아요)
            </button>
            )}
          </div>
        )}

        {phase === "timing" && (
          <div className="mt-3 rounded-3xl bg-white p-3.5 shadow-sm">
            <p className="mb-2 text-center font-display text-[15px] text-[#e5484d]">
              「{chosenPose}」 포즈 유지! 셔터 타이밍을 맞춰주세요
            </p>
            <TimingBar center={sweetCenter} width={sweetWidth} speed={70 + cut * 16}
              buttonLabel="찰칵! 촬영" hint="마커가 진한 분홍 구간에 들어왔을 때 누르세요"
              onJudge={judgeShutter} />
          </div>
        )}

        {phase === "feedback" && (
          <div className="mt-3 rounded-3xl bg-white p-3.5 text-center shadow-sm">
            <p className="text-[15px] leading-relaxed font-bold text-[#5c4a58]">{feedback}</p>
            <button type="button" onClick={next}
              aria-label={cut < 2 ? "다음 컷 촬영" : "촬영 결과 확인하기"}
              className="mt-3 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white active:scale-95">
              {cut < 2 ? "다음 컷" : "촬영 결과 확인하기"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- 3. 부산 · 제주 투어 ----------
export type TourRegionId = "busan" | "jeju";
export const TOUR_COOLDOWN = 10;
export interface TourRegion {
  id: TourRegionId; label: string; place: string; desc: string; color: string;
  baseCost: number; days: number; reqTeamFandom: number; reqManager: number;
  baseRevenue: number; baseFandom: number; fatigue: number;
}
export const TOUR_REGIONS: TourRegion[] = [
  {
    id: "busan", label: "부산 투어", place: "해운대 · 광안리 · 자갈치시장",
    desc: "바다 앞 야외 공연과 팬 만남으로 부산 팬덤을 넓혀요.",
    color: "#0ea5e9", baseCost: 180, days: 2, reqTeamFandom: 60, reqManager: 0,
    baseRevenue: 140, baseFandom: 26, fatigue: 20,
  },
  {
    id: "jeju", label: "제주 투어", place: "해변 쇼케이스 · 오름 · 감귤 농장",
    desc: "섬 전체가 무대예요. 매니저 동행이 필요한 큰 일정이에요.",
    color: "#14b8a6", baseCost: 320, days: 3, reqTeamFandom: 150, reqManager: 1,
    baseRevenue: 260, baseFandom: 42, fatigue: 26,
  },
];
export const tourRegionOf = (id: TourRegionId) => TOUR_REGIONS.find((r) => r.id === id)!;

export interface TourRecord {
  region: TourRegionId; day: number; revenue: number; fandomGain: number; choice: string;
}
export interface TourPreview {
  cost: number; revenue: number; fandomGain: number; fatigue: number;
  managerCostOff: number; managerRevenueUp: number; managerFatigueOff: number;
  regionFandomBonus: number;
}
export function tourPreview(
  region: TourRegion, input: { teamFandom: number; fame: number; manager: number; regionFandom: number },
): TourPreview {
  const managerCostOff = Math.round(region.baseCost * input.manager * 0.12);
  const regionFandomBonus = Math.round(Math.min(60, input.regionFandom * 0.25));
  const revenue = Math.round(
    (region.baseRevenue + Math.sqrt(input.teamFandom) * 4 + input.fame * 0.07 + regionFandomBonus)
    * (1 + input.manager * 0.15),
  );
  const managerRevenueUp = Math.round(revenue - revenue / (1 + input.manager * 0.15));
  return {
    cost: region.baseCost - managerCostOff,
    revenue,
    fandomGain: Math.round(region.baseFandom + Math.min(25, input.teamFandom * 0.01)),
    fatigue: Math.max(8, region.fatigue - input.manager * 3),
    managerCostOff, managerRevenueUp,
    managerFatigueOff: input.manager * 3,
    regionFandomBonus,
  };
}

export interface TourChoice {
  id: string; title: string; desc: string;
  stat: "vocal" | "dance" | "charm" | null; statLabel: string;
  revenueMult: number; fandomMult: number; fameGain: number; fatigue: number;
  merchBoost: number; affection: number;
}
export const TOUR_CHOICES: Record<TourRegionId, TourChoice[]> = {
  busan: [
    {
      id: "busan_stage", title: "해운대 야외 공연", desc: "바다를 배경으로 풀 밴드 공연. 춤 실력이 좋으면 대박이에요.",
      stat: "dance", statLabel: "평균 춤", revenueMult: 1.45, fandomMult: 1.15, fameGain: 10, fatigue: 10,
      merchBoost: 0.6, affection: 2,
    },
    {
      id: "busan_fan", title: "광안리 팬 만남 + 굿즈 판매", desc: "부산 팬들과 사진 찍고 굿즈를 팔아요. 재고가 있으면 더 팔려요.",
      stat: "charm", statLabel: "평균 매력", revenueMult: 1.0, fandomMult: 1.55, fameGain: 5, fatigue: 6,
      merchBoost: 1.6, affection: 5,
    },
    {
      id: "busan_food", title: "자갈치시장 먹방 촬영", desc: "지역 방송 먹방 코너 출연. 가볍게 인지도를 올려요.",
      stat: null, statLabel: "판정 없음", revenueMult: 0.75, fandomMult: 0.9, fameGain: 14, fatigue: 3,
      merchBoost: 0.3, affection: 4,
    },
  ],
  jeju: [
    {
      id: "jeju_stage", title: "제주 해변 쇼케이스", desc: "노을 지는 해변에서 보컬 중심 쇼케이스. 노래 실력이 관건이에요.",
      stat: "vocal", statLabel: "평균 보컬", revenueMult: 1.5, fandomMult: 1.2, fameGain: 12, fatigue: 10,
      merchBoost: 0.6, affection: 2,
    },
    {
      id: "jeju_fan", title: "오름 팬 하이킹 + 굿즈 판매", desc: "팬들과 오름을 오르며 사진 찍고 굿즈를 팔아요.",
      stat: "charm", statLabel: "평균 매력", revenueMult: 1.05, fandomMult: 1.6, fameGain: 6, fatigue: 8,
      merchBoost: 1.7, affection: 6,
    },
    {
      id: "jeju_farm", title: "감귤 농장 돌발 촬영", desc: "갑자기 비가 쏟아져요! 감귤 농장에서 즉석 촬영으로 승부해요.",
      stat: null, statLabel: "판정 없음", revenueMult: 0.8, fandomMult: 1.0, fameGain: 16, fatigue: 4,
      merchBoost: 0.4, affection: 5,
    },
  ],
};

export function TourEventModal({ region, groupName, avgStats, merchStockTotal, onChoose }: {
  region: TourRegion; groupName: string;
  avgStats: { vocal: number; dance: number; charm: number };
  merchStockTotal: number;
  onChoose: (choice: TourChoice) => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#2b2430]/55 p-4 backdrop-blur-[2px]">
      <div className="modal-in max-h-[94%] w-full max-w-[430px] overflow-y-auto rounded-[28px] bg-[#fffaf3] p-4 shadow-2xl"
        role="dialog" aria-label={`${region.label} 현지 일정 선택`}>
        <p className="flex items-center gap-1.5 font-display text-[13px]" style={{ color: region.color }}>
          <Plane size={16} aria-hidden /> {region.label} 도착! · {region.place}
        </p>
        <h2 className="mt-1 font-display text-[21px] leading-tight">
          {groupName}의 현지 핵심 일정은?
        </h2>
        <p className="mt-1 text-[12.5px] leading-relaxed font-bold text-[#8a7a88]">
          팀 평균 보컬 {avgStats.vocal.toFixed(0)} · 춤 {avgStats.dance.toFixed(0)} · 매력 {avgStats.charm.toFixed(0)}
          {" "}· 굿즈 재고 {merchStockTotal}개 — 판정 스탯이 높을수록 성공 보너스가 커져요.
        </p>
        <div className="mt-3 flex flex-col gap-2">
          {TOUR_CHOICES[region.id].map((choice) => {
            const statValue = choice.stat ? avgStats[choice.stat] : null;
            return (
              <button key={choice.id} type="button" onClick={() => onChoose(choice)}
                aria-label={`${choice.title} 선택`}
                className="rounded-3xl border-2 border-[#f0ddcf] bg-white p-3.5 text-left shadow-sm transition active:scale-[0.98] active:border-[#ff5a76]">
                <span className="flex flex-wrap items-center gap-1.5">
                  <b className="font-display text-[16px]">{choice.title}</b>
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: region.color }}>
                    {choice.stat ? `${choice.statLabel} ${statValue!.toFixed(0)} 판정` : "안정적 선택"}
                  </span>
                </span>
                <span className="mt-1 block text-[12.5px] leading-relaxed text-[#5c4a58]">{choice.desc}</span>
                <span className="mt-1 block text-[12px] font-bold text-[#e5484d]">
                  수익 ×{choice.revenueMult} · 지역 팬덤 ×{choice.fandomMult} · 인지도 +{choice.fameGain}
                  {" "}· 피로 +{choice.fatigue}{choice.merchBoost >= 1.5 ? " · 굿즈 판매 대폭 상승" : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------- 방송·CF·투어 허브 패널 (접이식 메뉴에서 접근, 첫 화면 상시 버튼 없음) ----------
export interface BroadcastPanelGame {
  day: number; money: number; debuted: boolean; groupName: string;
  fame: number; teamFandom: number; manager: number;
  members: BroadcastMember[];
  lastTalkShowDay: number; talkShowCount: number;
  cfBillboard: CfBillboard | null; cfShootCount: number;
  lastTourDay: number; tourCount: number; tourHistory: TourRecord[];
  tourRegionFandom: { busan: number; jeju: number };
  merchStockTotal: number;
}

export function BroadcastPanel({ game, onStartTalkShow, onAudition, onStartTour, onGoBillboard }: {
  game: BroadcastPanelGame;
  onStartTalkShow: (memberId: string) => void;
  onAudition: () => void;
  onStartTour: (regionId: TourRegionId) => void;
  onGoBillboard: () => void;
}) {
  const [tab, setTab] = useState<"talk" | "tour" | "billboard">("talk");
  const [memberId, setMemberId] = useState(game.members[0]?.id ?? "");
  const member = game.members.find((m) => m.id === memberId) ?? game.members[0];
  const talkCooldown = game.lastTalkShowDay > 0
    ? Math.max(0, TALKSHOW_COOLDOWN - (game.day - game.lastTalkShowDay)) : 0;
  const tourCooldown = game.lastTourDay > 0
    ? Math.max(0, TOUR_COOLDOWN - (game.day - game.lastTourDay)) : 0;
  const billboard = game.cfBillboard && game.cfBillboard.endDay >= game.day ? game.cfBillboard : null;

  return (
    <div>
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="방송·투어 탭">
        {([
          { key: "talk" as const, label: "토크쇼", icon: Tv },
          { key: "tour" as const, label: "부산·제주 투어", icon: Plane },
          { key: "billboard" as const, label: billboard ? "CF 광고판!" : "CF 광고판", icon: Megaphone },
        ]).map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" aria-pressed={tab === key} aria-label={`${label} 탭 열기`}
            onClick={() => setTab(key)}
            className={`flex items-center justify-center gap-1 rounded-2xl px-2 py-2.5 text-[12.5px] font-bold whitespace-nowrap active:scale-95 ${tab === key ? "bg-[#2b2430] text-white" : "bg-white text-[#5c4a58] shadow-sm"}`}>
            <Icon size={15} aria-hidden /> {label}
          </button>
        ))}
      </div>

      {tab === "talk" && (
        <div className="mt-3">
          <div className="rounded-3xl bg-gradient-to-br from-[#1d1830] to-[#4a2c4d] p-3.5 text-white shadow">
            <p className="flex items-center gap-1.5 font-display text-[18px]">
              <Tv size={19} className="text-[#ffd166]" aria-hidden /> 심야 토크쇼 「별빛 라운지」
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-white/85">
              데뷔한 멤버가 출연해 MC 질문 3개에 답하고 리액션 타이밍을 맞춰요.
              성격에 맞는 답변, 매력, 호감도가 점수를 정해요. 대박 나면 인지도와 출연 멤버 개인 팬덤이 크게 오르고,
              망하면 밈이 돼서 이름만 알려지고 피로가 쌓여요.
              {game.talkShowCount > 0 && <> 지금까지 {game.talkShowCount}회 출연했어요.</>}
            </p>
          </div>
          {!game.debuted ? (
            <p className="mt-3 rounded-2xl bg-white px-3.5 py-4 text-center text-[13px] font-bold text-[#8a7a88] shadow-sm">
              토크쇼는 데뷔한 멤버만 출연할 수 있어요. 먼저 데뷔시켜 주세요.
            </p>
          ) : (
            <>
              <p className="mt-3 mb-1.5 text-[12.5px] font-bold text-[#8a7a88]">출연 멤버 선택</p>
              <div className="flex flex-col gap-1.5" role="group" aria-label="토크쇼 출연 멤버">
                {game.members.map((m) => (
                  <button key={m.id} type="button" aria-pressed={member?.id === m.id}
                    aria-label={`${m.name} 출연자로 선택`}
                    onClick={() => setMemberId(m.id)}
                    className={`flex items-center gap-2.5 rounded-3xl p-2.5 text-left active:scale-[0.98] ${member?.id === m.id ? "bg-[#ffe0e8] ring-2 ring-[#ff5a76]" : "bg-white shadow-sm"}`}>
                    <PersonAvatar look={m.look} size={48} />
                    <span className="min-w-0 flex-1">
                      <b className="font-display text-[15px]">{m.name}</b>
                      <span className="ml-1.5 text-[11.5px] font-bold text-[#8a7a88]">
                        {m.personality} · {(PERSONALITY_STYLE[m.personality]?.hint ?? "")}
                      </span>
                      <span className="block text-[11.5px] font-bold text-[#5c4a58]">
                        매력 {Math.floor(m.charm)} · 호감도 {Math.round(m.affection)} · 개인 팬덤 {Math.floor(m.fandom)} · 피로 {Math.round(m.fatigue)}
                      </span>
                    </span>
                    {member?.id === m.id && <Check size={19} className="shrink-0 text-[#e5484d]" aria-hidden />}
                  </button>
                ))}
              </div>
              <button type="button"
                disabled={!member || talkCooldown > 0 || (member?.fatigue ?? 100) >= 85}
                onClick={() => member && onStartTalkShow(member.id)}
                aria-label={talkCooldown > 0 ? `토크쇼 쿨다운 ${talkCooldown}일 남음` : `${member?.name ?? "멤버"} 토크쇼 출연 시작`}
                className="mt-3 w-full rounded-full bg-gradient-to-r from-[#7c5cff] to-[#ff5a76] py-3.5 font-display text-[17px] text-white shadow active:scale-95 disabled:opacity-45">
                {talkCooldown > 0
                  ? `다음 토크쇼 섭외까지 ${talkCooldown}일`
                  : (member?.fatigue ?? 100) >= 85
                    ? `${member?.name} 피로가 너무 쌓였어요 (휴식 필요)`
                    : `${member?.name} 토크쇼 출연하기 · 피로 +${TALKSHOW_FATIGUE}`}
              </button>
              <p className="mt-1.5 text-center text-[11.5px] font-bold text-[#8a7a88]">
                출연 후 {TALKSHOW_COOLDOWN}일 쿨다운 · 성공 시 출연료와 개인 팬덤, 실패 시 밈 인지도만 조금 올라요
              </p>
            </>
          )}
          <button type="button" onClick={onAudition} aria-label="방송국 오디션 열기, 80만원"
            className="mt-3 flex w-full items-center gap-3 rounded-3xl bg-white p-3.5 text-left shadow active:scale-[0.98]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#6366f1] text-white">
              <Sparkles size={22} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[15px]">방송국 오디션</span>
              <span className="block text-[12px] text-[#8a7a88]">후보 3명 중 선택해 영입 심리전 · 80만원</span>
            </span>
          </button>
        </div>
      )}

      {tab === "tour" && (
        <div className="mt-3">
          <div className="rounded-3xl bg-gradient-to-br from-[#0c4a6e] to-[#14b8a6] p-3.5 text-white shadow">
            <p className="flex items-center gap-1.5 font-display text-[18px]">
              <Plane size={19} className="text-[#ffd166]" aria-hidden /> 전국 투어
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-white/90">
              지역을 골라 출발하면 일정 기간이 지나고 현지 핵심 일정을 직접 고르게 돼요.
              지역 팬덤·인지도·수익·굿즈 판매가 오르고, 전 멤버 피로가 쌓여요.
              매니저가 있으면 비용 할인·수익 보너스·피로 감소가 붙어요.
              {game.tourCount > 0 && <> 지금까지 {game.tourCount}회 투어했어요.</>}
            </p>
            <p className="mt-2 flex flex-wrap gap-1.5 text-[11.5px] font-bold">
              <span className="rounded-full bg-white/20 px-2.5 py-1">팀 팬덤 {Math.floor(game.teamFandom)}</span>
              <span className="rounded-full bg-white/20 px-2.5 py-1">매니저 {game.manager > 0 ? `Lv.${game.manager}` : "없음"}</span>
              <span className="rounded-full bg-white/20 px-2.5 py-1">굿즈 재고 {game.merchStockTotal}개</span>
              <span className="rounded-full bg-white/20 px-2.5 py-1">부산 팬덤 {Math.floor(game.tourRegionFandom.busan)}</span>
              <span className="rounded-full bg-white/20 px-2.5 py-1">제주 팬덤 {Math.floor(game.tourRegionFandom.jeju)}</span>
            </p>
          </div>
          {tourCooldown > 0 && (
            <p className="mt-2.5 flex items-center gap-1.5 rounded-2xl bg-[#fff0f4] px-3 py-2.5 text-[12.5px] font-bold text-[#a63a55]">
              <CalendarDays size={15} aria-hidden /> 투어 쿨다운 중이에요. 다음 투어까지 {tourCooldown}일 남았어요.
            </p>
          )}
          <div className="mt-2.5 flex flex-col gap-2.5">
            {TOUR_REGIONS.map((region) => {
              const preview = tourPreview(region, {
                teamFandom: game.teamFandom, fame: game.fame,
                manager: game.manager, regionFandom: game.tourRegionFandom[region.id],
              });
              const unmet: string[] = [];
              if (!game.debuted) unmet.push("데뷔 필요");
              if (game.teamFandom < region.reqTeamFandom) unmet.push(`팀 팬덤 ${region.reqTeamFandom} 필요 (현재 ${Math.floor(game.teamFandom)})`);
              if (game.manager < region.reqManager) unmet.push(`매니저 Lv.${region.reqManager} 필요 (회사 메뉴에서 섭외)`);
              if (game.money < preview.cost) unmet.push(`비용 ${fmtMoney(preview.cost)} 부족`);
              const canGo = unmet.length === 0 && tourCooldown === 0;
              return (
                <article key={region.id} className="rounded-3xl bg-white p-3.5 shadow-[0_4px_16px_rgba(214,164,140,0.35)]">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white" style={{ background: region.color }}>
                      {region.id === "busan" ? <Waves size={24} aria-hidden /> : <Mountain size={24} aria-hidden />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-[17px] leading-tight">
                        {region.label}
                        <span className="ml-1.5 text-[11.5px] font-bold text-[#8a7a88]">{region.place}</span>
                      </p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#5c4a58]">{region.desc}</p>
                    </div>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[12px] font-bold text-[#5c4a58]">
                    <p className="flex items-center gap-1 rounded-2xl bg-[#fdf1e7] px-2.5 py-2">
                      <Wallet size={14} className="text-[#e5484d]" aria-hidden />
                      비용 {fmtMoney(preview.cost)}
                      {preview.managerCostOff > 0 && <span className="text-[#1d7a6f]">(매니저 -{preview.managerCostOff}만원)</span>}
                    </p>
                    <p className="flex items-center gap-1 rounded-2xl bg-[#fdf1e7] px-2.5 py-2">
                      <CalendarDays size={14} className="text-[#7c5cff]" aria-hidden />
                      기간 {region.days}일 · 피로 +{preview.fatigue}
                      {preview.managerFatigueOff > 0 && <span className="text-[#1d7a6f]">(매니저 -{preview.managerFatigueOff})</span>}
                    </p>
                    <p className="flex items-center gap-1 rounded-2xl bg-[#e6f8f3] px-2.5 py-2">
                      <Star size={14} className="text-[#f59e0b]" aria-hidden />
                      예상 수익 약 {fmtMoney(preview.revenue)}
                      {preview.managerRevenueUp > 0 && <span className="text-[#1d7a6f]">(매니저 +{preview.managerRevenueUp}만원)</span>}
                    </p>
                    <p className="flex items-center gap-1 rounded-2xl bg-[#fff0f4] px-2.5 py-2">
                      <Heart size={14} className="text-[#ff5a76]" aria-hidden />
                      지역 팬덤 약 +{preview.fandomGain}
                      {preview.regionFandomBonus > 0 && <span className="text-[#1d7a6f]">(기존 지역 팬덤 보너스 포함)</span>}
                    </p>
                  </div>
                  <p className="mt-2 text-[11.5px] font-bold text-[#8a7a88]">
                    필요 조건: 데뷔 · 팀 팬덤 {region.reqTeamFandom} 이상
                    {region.reqManager > 0 ? ` · 매니저 Lv.${region.reqManager} 이상` : " · 매니저는 있으면 보너스"}
                    {" "}· 현지 일정 선택에 따라 수익/팬덤 배율이 달라져요
                  </p>
                  {unmet.length > 0 && (
                    <p className="mt-1.5 flex items-start gap-1 text-[12px] font-bold text-[#e5484d]">
                      <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden /> {unmet.join(" · ")}
                    </p>
                  )}
                  <button type="button" disabled={!canGo} onClick={() => onStartTour(region.id)}
                    aria-label={canGo ? `${region.label} 출발하기, 비용 ${preview.cost}만원, ${region.days}일` : `${region.label} 출발 불가`}
                    className="mt-2.5 w-full rounded-full py-3 font-display text-[16px] text-white shadow active:scale-95 disabled:opacity-45"
                    style={{ background: `linear-gradient(90deg, ${region.color}, #ff9e6b)` }}>
                    {tourCooldown > 0 ? `쿨다운 ${tourCooldown}일 남음` : unmet.length > 0 ? "조건을 채우면 출발할 수 있어요" : `${region.label} 출발하기 · ${fmtMoney(preview.cost)} · ${region.days}일`}
                  </button>
                </article>
              );
            })}
          </div>
          {game.tourHistory.length > 0 && (
            <>
              <h3 className="mt-4 mb-1.5 flex items-center gap-1.5 font-display text-[15px]">
                <Trophy size={16} className="text-[#f59e0b]" aria-hidden /> 투어 완료 기록
              </h3>
              <ul className="flex flex-col gap-1.5">
                {[...game.tourHistory].reverse().slice(0, 6).map((record, i) => (
                  <li key={`${record.day}-${i}`} className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2.5 text-[12.5px] font-bold text-[#5c4a58] shadow-sm">
                    <MapPin size={15} style={{ color: tourRegionOf(record.region).color }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">
                      {tourRegionOf(record.region).label} · {record.choice}
                    </span>
                    <span className="shrink-0 text-[#e5484d]">+{fmtMoney(record.revenue)} · 팬덤 +{record.fandomGain}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {tab === "billboard" && (
        <div className="mt-3">
          {billboard ? (
            <article className="overflow-hidden rounded-3xl bg-[#2b2430] text-white shadow">
              <div className="p-4" style={{ background: `linear-gradient(135deg, ${billboard.outfit}, #2b2430 130%)` }}>
                <p className="flex items-center gap-1.5 text-[12px] font-bold text-[#ffd166]">
                  <Megaphone size={15} aria-hidden /> 거리 광고판에 걸린 CF · {billboard.grade}등급 촬영 ({billboard.score}점)
                </p>
                <p className="mt-1.5 font-display text-[24px] leading-tight">{billboard.brand}</p>
                <p className="text-[14px] font-bold text-white/90">모델 {billboard.memberName} · {game.groupName}</p>
                <p className="mt-1 text-[12.5px] font-bold text-white/75">
                  광고 기간 {billboard.endDay - game.day + 1}일 남음 (종료 후 광고판에서 내려가요) ·
                  걸려 있는 동안 {billboard.memberName} 개인 팬덤이 매일 조금씩 올라요
                </p>
              </div>
              <div className="p-3.5">
                <button type="button" onClick={onGoBillboard} aria-label="월드 광고판 보러 가기"
                  className="w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white active:scale-95">
                  월드 광고판 보러 가기
                </button>
              </div>
            </article>
          ) : (
            <div className="rounded-3xl bg-white p-4 text-center shadow-sm">
              <Megaphone size={40} className="mx-auto text-[#ffb8c5]" aria-hidden />
              <p className="mt-2 font-display text-[17px]">아직 걸린 CF 광고가 없어요</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[#8a7a88]">
                섭외 메뉴에서 CF 촬영 오퍼를 수락하면 촬영 미니게임이 시작돼요.
                포즈와 셔터 타이밍으로 등급(S~C)이 정해져 보수 배율이 달라지고,
                완성된 광고가 거리 포스터 보드 광고판에 기간 동안 걸려요.
                {game.cfShootCount > 0 && <> 지금까지 {game.cfShootCount}회 촬영했어요.</>}
              </p>
              <button type="button" onClick={onGoBillboard} aria-label="광고판 위치 보러 가기"
                className="mt-3 w-full rounded-full bg-[#2b2430] py-3 font-display text-[15px] text-white active:scale-95">
                광고판 위치 보러 가기
              </button>
            </div>
          )}
          <p className="mt-2.5 flex items-start gap-1.5 rounded-2xl bg-[#f3efff] px-3 py-2.5 text-[12px] leading-relaxed font-bold text-[#5b4a8a]">
            <Users size={15} className="mt-0.5 shrink-0" aria-hidden />
            예능·화보·라디오 등 비CF 섭외는 기존처럼 수락 즉시 완료돼요. CF 촬영만 촬영 미니게임을 거쳐요.
          </p>
        </div>
      )}
    </div>
  );
}
