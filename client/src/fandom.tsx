// 지속 확장 증분 2: 멤버 개인 스토리 · 팬사인회/굿즈샵 · 라이벌 주간 차트 · 곡 커스터마이징
import {
Crown, Disc3, Gift, Heart, Music, PartyPopper, ShoppingBag, Sparkles, Star, Trophy,
} from "lucide-react";
import { PersonAvatar, type Look } from "./Character";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fmtMoney = (v: number) => `${Math.round(v).toLocaleString("ko-KR")}만원`;

// ---------- 멤버 개인 스토리 체인 ----------
export interface StoryMemberLike {
  name: string; personality: string; interest: string; joinedDay: number;
  vocal: number; dance: number; charm: number; fandom: number;
  affection: number; storyStage: number; storyLastDay: number;
}
export interface StoryEffect {
  affection: number; loyalty?: number; fatigue?: number; money?: number; fandom?: number;
  stat?: "vocal" | "dance" | "charm"; statGain?: number;
}
export interface StoryChoice { label: string; result: string; effect: StoryEffect }
export interface MemberStoryScene {
  stage: number; title: string; subtitle: string;
  lines: { speaker: string; text: string }[]; choices: StoryChoice[];
}

export const affectionLabel = (a: number) =>
  a >= 85 ? "가족 같은 사이" : a >= 65 ? "깊은 신뢰" : a >= 45 ? "친근한 사이" : a >= 25 ? "조금씩 가까워지는 중" : "아직 어색해요";

const PERSONALITY_STORY: Record<string, { stat: "vocal" | "dance" | "charm"; worry: string; turning: string; promise: string }> = {
  "열정형": {
    stat: "dance",
    worry: "대표님, 저 연습은 누구보다 열심히 하는데… 가끔은 이 열정이 헛수고면 어쩌나 무서워요. 큰 무대는 정말 저한테도 올까요?",
    turning: "무대 조명이 켜지는 순간 심장이 터질 것 같았어요. 아, 내가 이걸 위해 버텼구나 싶었어요. 이제는 겁보다 설렘이 커요!",
    promise: "팬분들이 제 이름을 외쳐주실 때마다 다짐해요. 언젠가 가장 큰 무대에서, 가장 먼저 팬분들께 인사하겠다고요.",
  },
  "차분형": {
    stat: "vocal",
    worry: "대표님, 계획을 세워도 변수가 너무 많아요. 제 속도가 느린 건 아닌지, 뒤처지는 건 아닌지 밤마다 계산하게 돼요.",
    turning: "차근차근 쌓아온 연습이 무대에서 정확히 맞아떨어졌어요. 제 방식이 틀리지 않았다는 걸 확인한 날이에요.",
    promise: "팬분들과의 약속은 가볍게 하지 않을게요. 오래오래, 꾸준히 좋은 무대로 보답하는 게 제 약속이에요.",
  },
  "솔직형": {
    stat: "charm",
    worry: "솔직히 말할게요, 대표님. 저 가끔은 제가 왜 뽑혔는지 모르겠어요. 꾸미는 말 말고, 진짜 제 가능성이 궁금해요.",
    turning: "있는 그대로의 저를 좋아해주는 팬이 생겼어요. 포장하지 않아도 된다는 게 이렇게 큰 힘이 될 줄 몰랐어요.",
    promise: "팬분들께 거짓말은 안 할게요. 힘들면 힘들다고, 기쁘면 기쁘다고. 솔직한 모습으로 오래 함께하고 싶어요.",
  },
  "몽상형": {
    stat: "vocal",
    worry: "대표님, 제 감성은 유행이랑은 거리가 먼 것 같아요. 제 색깔을 지키면서도 사랑받을 수 있을까요?",
    turning: "제 노래에 울었다는 팬의 편지를 읽었어요. 누군가의 마음을 울리고 싶다는 꿈이, 조금은 이뤄진 것 같아요.",
    promise: "팬분들의 하루에 작은 위로가 되는 노래를 계속 만들고 싶어요. 그게 제 약속이에요.",
  },
  "다정형": {
    stat: "charm",
    worry: "대표님, 멤버들이 힘들어 보이면 제 마음이 더 아파요. 제가 모두에게 힘이 되는 존재인지 모르겠어요.",
    turning: "멤버들이랑 팬분들이 서로 응원하는 모습을 보면서 깨달았어요. 저는 혼자가 아니라 함께일 때 빛나는 사람이에요.",
    promise: "팬분들도 우리 팀의 가족이에요. 기쁜 날도 힘든 날도, 서로의 편이 되어주기로 약속해요.",
  },
  "승부욕형": {
    stat: "dance",
    worry: "대표님, 저보다 잘하는 애들을 볼 때마다 분해요. 지는 게 너무 싫은데, 이 조급함이 저를 망치는 건 아닐까요?",
    turning: "라이벌 무대를 보고 밤새 연습했어요. 그리고 깨달았죠. 이기려는 마음이 저를 여기까지 끌고 왔다는 걸요.",
    promise: "팬분들, 지켜봐 주세요. 차트 1위, 그 자리까지 꼭 올라가서 제일 먼저 팬분들께 자랑할게요!",
  },
};
const STAT_LABEL: Record<string, string> = { vocal: "보컬", dance: "춤", charm: "매력" };

export function storyAvailability(
  m: StoryMemberLike, game: { day: number; debuted: boolean },
): { ready: boolean; label: string; reason: string } {
  if (m.storyStage >= 3) return { ready: false, label: "스토리 완료", reason: "개인 스토리 3단계를 모두 마쳤어요" };
  const stageLabel = ["1단계 · 연습생 시절 고민", "2단계 · 성장의 계기", "3단계 · 팬과의 약속"][m.storyStage] ?? "";
  if (m.storyLastDay > 0 && game.day - m.storyLastDay < 2) {
    return { ready: false, label: stageLabel, reason: `다음 이야기는 ${2 - (game.day - m.storyLastDay)}일 뒤에 열려요` };
  }
  if (m.storyStage === 0) {
    if (game.day - m.joinedDay < 2) return { ready: false, label: stageLabel, reason: "합류 후 이틀이 지나면 고민 이야기가 열려요" };
    return { ready: true, label: stageLabel, reason: "지금 이야기를 들어줄 수 있어요" };
  }
  if (m.storyStage === 1) {
    const avg = (m.vocal + m.dance + m.charm) / 3;
    if (!game.debuted && avg < 50) return { ready: false, label: stageLabel, reason: `데뷔하거나 평균 능력치 50 달성 시 열려요 (현재 ${avg.toFixed(0)})` };
    if (m.affection < 35) return { ready: false, label: stageLabel, reason: `호감도 35 이상이면 열려요 (현재 ${Math.round(m.affection)})` };
    return { ready: true, label: stageLabel, reason: "성장의 계기가 찾아왔어요" };
  }
  if (!game.debuted) return { ready: false, label: stageLabel, reason: "데뷔 후 팬이 생기면 열려요" };
  if (m.fandom < 25) return { ready: false, label: stageLabel, reason: `개인 팬덤 25 이상이면 열려요 (현재 ${Math.floor(m.fandom)})` };
  return { ready: true, label: stageLabel, reason: "팬과의 약속을 나눌 때예요" };
}

export function storySceneFor(m: StoryMemberLike, debuted: boolean): MemberStoryScene {
  const p = PERSONALITY_STORY[m.personality] ?? PERSONALITY_STORY["열정형"]!;
  const statLabel = STAT_LABEL[p.stat];
  if (m.storyStage === 0) {
    return {
      stage: 0,
      title: `${m.name}의 고민`,
      subtitle: "개인 스토리 1단계 · 연습생 시절 고민",
      lines: [
        { speaker: m.name, text: p.worry },
        { speaker: "대표님", text: `연습이 끝난 밤, ${m.name}이(가) 조용히 찾아왔다. 어떻게 답해줄까?` },
      ],
      choices: [
        {
          label: "끝까지 공감하며 이야기를 들어준다",
          result: `${m.name}의 표정이 한결 풀렸어요. "대표님한테 말하길 잘했어요." 호감도가 크게 올랐어요.`,
          effect: { affection: 14, loyalty: 6, fatigue: -10 },
        },
        {
          label: `관심사(${m.interest}) 이야기로 기분을 전환해준다`,
          result: `${m.interest} 이야기에 ${m.name}이(가) 활짝 웃었어요. 대표님과의 거리가 가까워지고 매력이 늘었어요.`,
          effect: { affection: 10, loyalty: 4, stat: "charm", statGain: 1.5 },
        },
        {
          label: `${statLabel} 연습 계획을 함께 다시 짜준다`,
          result: `구체적인 계획에 ${m.name}의 눈빛이 살아났어요. ${statLabel} 실력이 붙었지만 조금 지쳤어요.`,
          effect: { affection: 7, loyalty: 5, stat: p.stat, statGain: 2.5, fatigue: 5 },
        },
      ],
    };
  }
  if (m.storyStage === 1) {
    return {
      stage: 1,
      title: `${m.name}, 성장의 계기`,
      subtitle: "개인 스토리 2단계 · 데뷔/성장 계기",
      lines: [
        { speaker: m.name, text: p.turning },
        { speaker: "대표님", text: debuted ? "데뷔 후 달라진 눈빛이다. 이 기세를 어떻게 이어줄까?" : "한 단계 성장한 모습이 보인다. 어떻게 응원해줄까?" },
      ],
      choices: [
        {
          label: "다음 무대의 비전을 함께 그려본다",
          result: `${m.name}이(가) 주먹을 불끈 쥐었어요. ${statLabel} 실력과 팬들의 기대가 함께 올랐어요.`,
          effect: { affection: 12, loyalty: 5, stat: p.stat, statGain: 2, fandom: debuted ? 6 : 0 },
        },
        {
          label: "잘한 점과 부족한 점을 솔직하게 짚어준다",
          result: `솔직한 피드백에 ${m.name}이(가) 고개를 끄덕였어요. 신뢰와 실력이 함께 자랐어요.`,
          effect: { affection: 9, loyalty: 9, stat: p.stat, statGain: 1.5 },
        },
        {
          label: "고생했다며 맛있는 한 끼를 대접한다 (-20만원)",
          result: `${m.name}이(가) 감동했어요. "대표님이 최고예요!" 피로가 풀리고 호감도가 크게 올랐어요.`,
          effect: { affection: 16, loyalty: 7, fatigue: -20, money: -20 },
        },
      ],
    };
  }
  return {
    stage: 2,
    title: `${m.name}, 팬과의 약속`,
    subtitle: "개인 스토리 3단계 · 팬과의 약속",
    lines: [
      { speaker: m.name, text: p.promise },
      { speaker: "대표님", text: `팬들을 향한 ${m.name}의 진심이 느껴진다. 이 약속을 어떻게 응원할까?` },
    ],
    choices: [
      {
        label: "팬레터를 함께 읽으며 답장을 쓴다",
        result: `팬레터 답장 소식이 알려지자 팬덤이 따뜻해졌어요. ${m.name}의 개인 팬덤이 올랐어요.`,
        effect: { affection: 14, loyalty: 6, fandom: 12 },
      },
      {
        label: "팬사인회에서 직접 약속을 전하게 한다",
        result: `팬들과 눈을 맞추며 약속을 전한 ${m.name}. 개인 팬덤이 크게 늘었지만 조금 지쳤어요.`,
        effect: { affection: 10, loyalty: 5, fandom: 18, fatigue: 8 },
      },
      {
        label: `관심사(${m.interest}) 콘텐츠로 팬들과 소통하게 한다`,
        result: `${m.interest} 콘텐츠가 팬들 사이에서 화제예요. 매력과 개인 팬덤이 함께 올랐어요.`,
        effect: { affection: 12, loyalty: 5, stat: "charm", statGain: 2, fandom: 8 },
      },
    ],
  };
}

export function MemberStoryModal({ member, scene, onChoose, onClose }: {
  member: StoryMemberLike & { look: Look };
  scene: MemberStoryScene;
  onChoose: (choice: StoryChoice) => void;
  onClose: () => void;
}) {
  const effectText = (e: StoryEffect) => [
    `호감도 +${e.affection}`,
    e.loyalty ? `충성도 +${e.loyalty}` : "",
    e.stat && e.statGain ? `${STAT_LABEL[e.stat]} +${e.statGain}` : "",
    e.fandom ? `개인 팬덤 +${e.fandom}` : "",
    e.fatigue ? `피로 ${e.fatigue > 0 ? "+" : ""}${e.fatigue}` : "",
    e.money ? `${e.money}만원` : "",
  ].filter(Boolean).join(" · ");
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#2b2430]/50 p-4 backdrop-blur-[2px]">
      <div className="modal-in max-h-[92%] w-full max-w-[420px] overflow-y-auto rounded-[28px] bg-white p-5 shadow-2xl" role="dialog" aria-label={scene.title}>
        <p className="flex items-center gap-1.5 font-display text-[13px] text-[#ff5a76]">
          <Heart size={15} fill="#ff5a76" aria-hidden /> {scene.subtitle}
        </p>
        <div className="mt-2 flex items-start gap-3">
          <div className="shrink-0 rounded-[24px] p-1" style={{ background: `${member.look.outfit}22` }}>
            <PersonAvatar look={member.look} size={84} mood="talk" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[21px] leading-tight">{scene.title}</h2>
            <p className="mt-0.5 text-[12px] font-bold text-[#8a7a88]">
              {member.name} · {member.personality} · 호감도 {Math.round(member.affection)} ({affectionLabel(member.affection)})
            </p>
            <div className="mt-1.5 flex gap-1" aria-label={`스토리 진행 ${scene.stage + 1}/3단계`}>
              {[0, 1, 2].map((i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= scene.stage ? "bg-[#ff5a76]" : "bg-[#f0ddcf]"}`} aria-hidden />
              ))}
            </div>
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {scene.lines.map((line, i) => (
            <div key={i} className={`rounded-2xl px-3.5 py-2.5 ${line.speaker === "대표님" ? "bg-[#f3efff]" : "rounded-tl-md bg-[#fff6ec]"}`}>
              <p className="text-[11.5px] font-bold text-[#8a7a88]">{line.speaker}</p>
              <p className="mt-0.5 text-[14.5px] leading-relaxed font-bold text-[#2b2430]">{line.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-3.5 text-center text-[12.5px] font-bold text-[#8a7a88]">대표님의 선택은?</p>
        <div className="mt-1.5 flex flex-col gap-2">
          {scene.choices.map((choice, i) => (
            <button key={i} type="button" onClick={() => onChoose(choice)}
              aria-label={`${choice.label} (${effectText(choice.effect)})`}
              className="rounded-2xl border-2 border-[#f0ddcf] bg-[#fffaf3] px-3.5 py-3 text-left transition active:scale-[0.98] active:border-[#ff5a76]">
              <span className="block text-[14px] font-bold text-[#5c4a58]">{choice.label}</span>
              <span className="mt-0.5 block text-[12px] font-bold text-[#e5484d]">{effectText(choice.effect)}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="mt-2 w-full py-1 text-[12.5px] font-bold text-[#8a7a88] active:scale-95">
          나중에 이야기하기
        </button>
      </div>
    </div>
  );
}

// ---------- 팬사인회 ----------
export const FANSIGN_COOLDOWN = 7;
export function fansignPreview(teamFandomValue: number, fame: number, memberCount: number) {
  const cost = 40 + memberCount * 10;
  const attendees = clamp(Math.round(20 + teamFandomValue * 0.45 + fame * 0.18), 0, 250);
  const ticket = 0.5 + Math.min(0.7, teamFandomValue / 600);
  const revenue = Math.round(attendees * ticket);
  return {
    cost, attendees, revenue,
    profit: revenue - cost,
    fandomGain: Math.round(attendees * 0.04),
    fameGain: Math.round(3 + attendees / 40),
    fatigue: 18,
  };
}

// ---------- 굿즈 제작/재고/판매 ----------
export interface MerchItem {
  id: string; label: string; batch: number; cost: number; price: number;
  weight: number; color: string; desc: string;
}
export const MERCH_ITEMS: MerchItem[] = [
  { id: "merch_photocard", label: "포토카드 세트", batch: 20, cost: 110, price: 8, weight: 0.4, color: "#ff5a76", desc: "멤버별 랜덤 포토카드" },
  { id: "merch_lightstick", label: "공식 응원봉", batch: 10, cost: 150, price: 21, weight: 0.3, color: "#7c5cff", desc: "공연 필수템" },
  { id: "merch_album", label: "앨범 굿즈 패키지", batch: 10, cost: 220, price: 31, weight: 0.2, color: "#f59e0b", desc: "앨범+굿즈 한정 패키지" },
  { id: "merch_hoodie", label: "공식 후디", batch: 5, cost: 260, price: 66, weight: 0.1, color: "#33415e", desc: "시즌 한정 의류" },
];
export const merchDailyDemand = (teamFandomValue: number, fame: number) =>
  clamp(Math.round(1 + teamFandomValue / 90 + fame / 180), 0, 12);

export function simulateMerchSales(
  stock: Record<string, number>, teamFandomValue: number, fame: number,
): { stock: Record<string, number>; sold: number; revenue: number } {
  const demand = merchDailyDemand(teamFandomValue, fame);
  const next = { ...stock };
  let sold = 0;
  let revenue = 0;
  for (const item of MERCH_ITEMS) {
    const have = next[item.id] ?? 0;
    if (have <= 0) continue;
    const expected = demand * item.weight;
    const units = Math.min(have, Math.floor(expected + Math.random()));
    if (units > 0) {
      next[item.id] = have - units;
      sold += units;
      revenue += units * item.price;
    }
  }
  return { stock: next, sold, revenue };
}

// ---------- 라이벌 주간 차트 ----------
export interface ChartEntry { name: string; score: number; rank: number; isPlayer: boolean }
export interface ChartResult {
  week: number; day: number; rank: number; score: number; entries: ChartEntry[];
  rewardMoney: number; rewardFame: number; rewardFandom: number;
  albumScore: number; promoDays: number; fandomGain: number; fameGain: number;
}
export interface ChartBaseline { fame: number; fandom: number; albums: number }
export const RIVALS = [
  { name: "네온벨", color: "#6366f1", base: 52 },
  { name: "루미너스", color: "#0ea5e9", base: 44 },
  { name: "비트웨이브", color: "#f97316", base: 38 },
] as const;

const hash01 = (seed: string) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
};
export const chartWeekOf = (day: number) => Math.floor((day - 1) / 7) + 1;
export const daysToChart = (day: number) => 7 - ((day - 1) % 7);
export function rivalWeeklyScore(rivalName: string, base: number, week: number, rivalFame: number): number {
  const jitter = hash01(`${rivalName}-${week}`) * 26;
  return Math.round(base + Math.min(30, rivalFame * 0.07) + jitter + Math.min(18, week * 0.8));
}
export function playerChartBreakdown(input: {
  fame: number; fandom: number; baseline: ChartBaseline;
  albums: { day: number; score: number }[]; weekStartDay: number; promoDays: number;
}) {
  const fameGain = Math.max(0, input.fame - input.baseline.fame);
  const fandomGain = Math.max(0, input.fandom - input.baseline.fandom);
  const albumScore = input.albums.filter((a) => a.day >= input.weekStartDay)
    .reduce((sum, a) => sum + a.score, 0);
  const score = Math.round(fameGain * 2 + fandomGain * 1.2 + albumScore * 0.7 + input.promoDays * 2.5);
  return { score, fameGain: Math.round(fameGain), fandomGain: Math.round(fandomGain), albumScore, promoDays: input.promoDays };
}
export function settleChart(input: {
  day: number; groupName: string; fame: number; fandom: number; rivalFame: number;
  baseline: ChartBaseline; albums: { day: number; score: number }[];
  weekStartDay: number; promoDays: number; debuted: boolean;
}): ChartResult {
  const week = chartWeekOf(input.day - 1);
  const breakdown = playerChartBreakdown(input);
  const entriesRaw = [
    { name: input.groupName, score: input.debuted ? breakdown.score : 0, isPlayer: true },
    ...RIVALS.map((r) => ({ name: r.name, score: rivalWeeklyScore(r.name, r.base, week, input.rivalFame), isPlayer: false })),
  ].sort((a, b) => b.score - a.score);
  const entries = entriesRaw.map((e, i) => ({ ...e, rank: i + 1 }));
  const rank = entries.find((e) => e.isPlayer)?.rank ?? 4;
  const rewards = [
    { money: 90, fame: 15, fandom: 20 },
    { money: 50, fame: 8, fandom: 10 },
    { money: 25, fame: 4, fandom: 5 },
    { money: 10, fame: 2, fandom: 2 },
  ];
  const reward = input.debuted ? rewards[rank - 1]! : { money: 0, fame: 0, fandom: 0 };
  return {
    week, day: input.day, rank, score: input.debuted ? breakdown.score : 0, entries,
    rewardMoney: reward.money + Math.min(60, Math.round(input.fandom * 0.05)),
    rewardFame: reward.fame, rewardFandom: reward.fandom,
    albumScore: breakdown.albumScore, promoDays: breakdown.promoDays,
    fandomGain: breakdown.fandomGain, fameGain: breakdown.fameGain,
  };
}

// ---------- 곡 커스터마이징 ----------
export type GenreKey = "dance" | "ballad" | "hiphop";
export interface GenreMix { dance: number; ballad: number; hiphop: number }
export const GENRES: { key: GenreKey; label: string; color: string; desc: string }[] = [
  { key: "dance", label: "댄스", color: "#ff5a76", desc: "인지도 반응이 빨라요" },
  { key: "ballad", label: "발라드", color: "#3b82f6", desc: "팬덤이 깊게 쌓여요" },
  { key: "hiphop", label: "힙합", color: "#7c5cff", desc: "곡 평가 변동폭이 커요" },
];
export const TITLE_SUGGESTIONS = ["새벽의 신호", "반짝이는 계절", "너에게 닿는 법", "심장의 비트", "별빛 아래서", "우리들의 여름", "도시의 불빛", "꿈의 조각"];
export const trendingGenre = (day: number): GenreKey =>
  GENRES[(chartWeekOf(day) - 1) % GENRES.length]!.key;
export function normalizeMix(mix: GenreMix): GenreMix {
  const total = Math.max(1, mix.dance + mix.ballad + mix.hiphop);
  return { dance: mix.dance / total, ballad: mix.ballad / total, hiphop: mix.hiphop / total };
}
export function genreBonus(
  mix: GenreMix, avgs: { vocal: number; dance: number; charm: number },
  conceptWeighted: number, day: number,
): { fit: number; trend: number; total: number; dominant: GenreKey } {
  const n = normalizeMix(mix);
  const genreStat = avgs.dance * n.dance + avgs.vocal * n.ballad + avgs.charm * n.hiphop;
  const fit = clamp(Math.round((genreStat - conceptWeighted) / 4), -6, 8);
  const dominant = (Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "dance") as GenreKey;
  const trend = dominant === trendingGenre(day) ? 4 : 0;
  return { fit, trend, total: fit + trend, dominant };
}

// ---------- 팬덤 경제 패널 (팬사인회 · 굿즈샵 · 주간 차트) ----------
export interface FandomPanelGame {
  day: number; money: number; debuted: boolean; groupName: string;
  fame: number; fandom: number; rivalFame: number;
  members: { name: string; fandom: number }[];
  merchStock: Record<string, number>; lastFansignDay: number; fansignCount: number;
  chartHistory: ChartResult[]; chartWeekStartDay: number; chartBaseline: ChartBaseline;
  weekPromoDays: number; albums: { day: number; score: number; title: string }[];
}
export function FandomPanel({ game, onFansign, onProduce }: {
  game: FandomPanelGame;
  onFansign: () => void;
  onProduce: (itemId: string) => void;
}) {
  const team = game.fandom;
  const preview = fansignPreview(team, game.fame, game.members.length);
  const cooldownLeft = game.lastFansignDay > 0 ? Math.max(0, FANSIGN_COOLDOWN - (game.day - game.lastFansignDay)) : 0;
  const demand = merchDailyDemand(team, game.fame);
  const totalStock = MERCH_ITEMS.reduce((sum, item) => sum + (game.merchStock[item.id] ?? 0), 0);
  const breakdown = playerChartBreakdown({
    fame: game.fame, fandom: team, baseline: game.chartBaseline,
    albums: game.albums, weekStartDay: game.chartWeekStartDay, promoDays: game.weekPromoDays,
  });
  const week = chartWeekOf(game.day);
  const projected = [
    { name: game.groupName, score: game.debuted ? breakdown.score : 0, isPlayer: true, color: "#ff5a76" },
    ...RIVALS.map((r) => ({ name: r.name, score: rivalWeeklyScore(r.name, r.base, week, game.rivalFame), isPlayer: false, color: r.color })),
  ].sort((a, b) => b.score - a.score);
  const lastChart = game.chartHistory[game.chartHistory.length - 1] ?? null;
  const chartWins = game.chartHistory.filter((c) => c.rank === 1).length;

  return (
    <div>
      <div className="rounded-3xl bg-gradient-to-br from-[#2b2430] to-[#4a2c4d] p-3.5 text-white shadow">
        <p className="flex items-center gap-1.5 font-display text-[18px]">
          <Heart size={19} className="text-[#ff9eb5]" fill="#ff5a76" aria-hidden />
          {game.debuted ? `팀 팬덤 ${Math.floor(team)} · 팬덤 경제` : "팬덤 경제는 데뷔 후 열려요"}
        </p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-white/85">
          {game.debuted
            ? "팬사인회와 굿즈 판매 수익은 팀 팬덤에 비례해요. 매주 차트 대결에서 라이벌과 순위를 겨루고 보상을 받아요."
            : "연습생 때는 팬덤이 없어요. 데뷔하면 팬사인회·굿즈샵·주간 차트가 열려요."}
        </p>
      </div>

      {/* 주간 차트 */}
      <h3 className="mt-4 mb-1.5 flex items-center gap-1.5 font-display text-[16px]">
        <Trophy size={18} className="text-[#f59e0b]" aria-hidden /> 라이벌 주간 차트 대결
      </h3>
      <div className="rounded-3xl bg-white p-3.5 shadow-[0_4px_16px_rgba(214,164,140,0.35)]">
        <p className="text-[12.5px] font-bold text-[#5c4a58]">
          {week}주차 진행 중 · 차트 발표까지 {daysToChart(game.day)}일
          {chartWins > 0 && ` · 통산 1위 ${chartWins}회`}
        </p>
        <p className="mt-0.5 text-[12px] text-[#8a7a88]">
          이번 주 점수 재료: 인지도 +{breakdown.fameGain} · 팬덤 +{breakdown.fandomGain} · 앨범 점수 합 {breakdown.albumScore} · 홍보 {breakdown.promoDays}일
          (앨범 발매·홍보 스케줄·팬덤 증가가 순위를 올려요)
        </p>
        <ol className="mt-2.5 space-y-1.5" aria-label="이번 주 차트 예상 순위">
          {projected.map((entry, i) => (
            <li key={entry.name}
              className={`flex items-center gap-2.5 rounded-2xl px-3 py-2 ${entry.isPlayer ? "bg-[#fff0f4] ring-2 ring-[#ff5a76]" : "bg-[#fdf1e7]"}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-[15px] text-white ${i === 0 ? "bg-[#f59e0b]" : "bg-[#8a7a88]"}`} aria-hidden>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-bold" style={{ color: entry.color }}>
                  {entry.name}{entry.isPlayer ? " (우리 팀)" : ""}
                </span>
                <span className="block h-1.5 overflow-hidden rounded-full bg-white" aria-hidden>
                  <span className="block h-full rounded-full" style={{ width: `${clamp((entry.score / Math.max(1, projected[0]!.score)) * 100, 4, 100)}%`, background: entry.color }} />
                </span>
              </span>
              <span className="shrink-0 font-display text-[16px]">{entry.score}점</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[12px] font-bold text-[#8a7a88]">
          순위 보상: 1위 150만원+인지도15+팬덤20 · 2위 80만원 · 3위 40만원 · 4위 15만원 (팀 팬덤 보너스 별도)
        </p>
        {lastChart && (
          <p className="mt-1.5 rounded-2xl bg-[#fff6ec] px-3 py-2 text-[12.5px] font-bold text-[#7a5c3e]">
            지난 차트: {lastChart.week}주차 {lastChart.rank}위 ({lastChart.score}점) · 보상 {fmtMoney(lastChart.rewardMoney)}
            {lastChart.rewardFame > 0 && ` · 인지도 +${lastChart.rewardFame}`}
            {lastChart.rewardFandom > 0 && ` · 팬덤 +${lastChart.rewardFandom}`}
          </p>
        )}
      </div>

      {/* 팬사인회 */}
      <h3 className="mt-4 mb-1.5 flex items-center gap-1.5 font-display text-[16px]">
        <PartyPopper size={18} className="text-[#ff5a76]" aria-hidden /> 팬사인회
      </h3>
      <div className="rounded-3xl bg-white p-3.5 shadow-[0_4px_16px_rgba(214,164,140,0.35)]">
        <p className="text-[13px] leading-relaxed text-[#5c4a58]">
          {game.debuted
            ? <>예상 참석 팬 <b className="text-[#e5484d]">{preview.attendees}명</b> · 티켓 수익 {fmtMoney(preview.revenue)} · 개최 비용 {fmtMoney(preview.cost)}
              <br />팀 팬덤 +{preview.fandomGain} · 인지도 +{preview.fameGain} · 전 멤버 피로 +{preview.fatigue} · 호감도 +3
              {game.fansignCount > 0 && <><br />지금까지 {game.fansignCount}회 개최했어요.</>}</>
            : "데뷔 후 팀 팬덤이 쌓이면 팬사인회를 열 수 있어요. 참석 팬과 수익은 팀 팬덤에 비례해요."}
        </p>
        <button type="button" onClick={onFansign}
          disabled={!game.debuted || cooldownLeft > 0 || game.money < preview.cost}
          aria-label={cooldownLeft > 0 ? `팬사인회 쿨다운 ${cooldownLeft}일 남음` : `팬사인회 개최하기, 비용 ${preview.cost}만원`}
          className="mt-2.5 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white shadow active:scale-95 disabled:opacity-45">
          {!game.debuted ? "데뷔 후 개최 가능"
            : cooldownLeft > 0 ? `다음 팬사인회까지 ${cooldownLeft}일`
            : game.money < preview.cost ? `개최 비용 ${fmtMoney(preview.cost)} 부족`
            : `팬사인회 개최하기 (${fmtMoney(preview.cost)})`}
        </button>
      </div>

      {/* 굿즈샵 */}
      <h3 className="mt-4 mb-1.5 flex items-center gap-1.5 font-display text-[16px]">
        <ShoppingBag size={18} className="text-[#7c5cff]" aria-hidden /> 굿즈샵 · 제작/재고
      </h3>
      <div className="rounded-3xl bg-white p-3.5 shadow-[0_4px_16px_rgba(214,164,140,0.35)]">
        <p className="text-[12.5px] font-bold text-[#5c4a58]">
          {game.debuted
            ? `현재 재고 ${totalStock}개 · 예상 일일 수요 약 ${demand}개 (팀 팬덤·인지도 비례). 재고가 있으면 매일 자동으로 팔려요.`
            : "데뷔 전에는 굿즈를 팔 팬이 없어요. 제작은 데뷔 후부터 가능해요."}
        </p>
        <div className="mt-2.5 flex flex-col gap-2">
          {MERCH_ITEMS.map((item) => {
            const stock = game.merchStock[item.id] ?? 0;
            const unitCost = Math.round((item.cost / item.batch) * 10) / 10;
            return (
              <div key={item.id} className="flex items-center gap-2.5 rounded-2xl bg-[#fdf1e7] p-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white" style={{ background: item.color }} aria-hidden>
                  {item.id === "merch_album" ? <Disc3 size={21} /> : item.id === "merch_lightstick" ? <Sparkles size={21} /> : item.id === "merch_hoodie" ? <Star size={21} /> : <Gift size={21} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold">
                    {item.label}
                    <span className={`ml-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${stock > 0 ? "bg-[#e6f8f3] text-[#1d7a6f]" : "bg-[#f3ece5] text-[#c9b8c0]"}`}>
                      재고 {stock}개
                    </span>
                  </p>
                  <p className="text-[11.5px] text-[#8a7a88]">
                    {item.desc} · 개당 제작 {unitCost}만원 → 판매 {item.price}만원
                  </p>
                </div>
                <button type="button" onClick={() => onProduce(item.id)}
                  disabled={!game.debuted || game.money < item.cost}
                  aria-label={`${item.label} ${item.batch}개 제작하기, ${item.cost}만원`}
                  className="shrink-0 rounded-full bg-[#7c5cff] px-3 py-2 text-[12.5px] font-bold text-white active:scale-95 disabled:opacity-45">
                  {item.batch}개 제작<br />{item.cost}만원
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-2 flex items-center gap-1 text-[12px] font-bold text-[#8a7a88]">
          <Music size={13} aria-hidden /> 굿즈 판매는 하루 진행 때 정산되고, 판매량만큼 팬덤도 조금 올라요.
        </p>
        {game.debuted && totalStock === 0 && (
          <p className="mt-1 rounded-2xl bg-[#fff0f4] px-3 py-2 text-[12.5px] font-bold text-[#a63a55]">
            재고가 없어요. 팬덤이 있을 때 굿즈를 제작해두면 매일 수익이 들어와요.
          </p>
        )}
      </div>
      <p className="mt-3 flex items-center justify-center gap-1 text-center text-[12px] font-bold text-[#8a7a88]">
        <Crown size={14} className="text-[#f59e0b]" aria-hidden />
        주간 목표와 함께: 차트 1위·팬사인회·굿즈 판매가 팬덤 경제의 축이에요
      </p>
    </div>
  );
}
