import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { OneScreen } from "@hatch/space-sdk/client";
import {
BedDouble, BookOpen, Building2, CalendarDays, ChartLine, Cloud, CloudRain, CloudSnow, Crown, Disc3, Footprints,
Gamepad2, Gift, Heart, Map as MapIcon, Megaphone, Menu, Mic, Moon, Music, Palette, PartyPopper, ReceiptText, RotateCcw, ScrollText, Search, Shirt, Sparkles, Star, Sun, Sunset, Target,
MessageCircle, Play, Square, TrendingDown, TrendingUp, TriangleAlert, Trophy, Tv, Users, Volume2, VolumeX, Wallet, X,
type LucideIcon,
} from "lucide-react";
import {
DISTRICTS, ENDINGS, EVENTS, FACILITY_DEFS, NPC_DEFS, OUTFITS, STAFF_DEFS, STORY, STRATEGIES, ZONES,
FanGame, RhythmGame, VocalGame,
type GameEvent, type MiniResult, type StoryChapter, type StoryEffect,
} from "./expansion";
import { api } from "./api";
import { PersonAvatar, genderLabel, genderOf, type Gender, type Look } from "./Character";
import { World3D, audienceCountForFame, DANCE_PATTERNS, type InteractPrompt } from "./World3D";
import {
ACCESSORIES, CAFE_MENU, DecoratePanel, FunPanel, GOAL_DEFS, GOODS, GoalsPanel, INTERIOR_ITEMS,
MemoryGame, PHOTOCARDS, QUEST_DEFS, QuestPanel, STAGE_OPTIONS, accessoryBonus, festivalForDay,
type ActiveQuestView, type DailyStats, type FunTab, type GoalView, type QuestInstance, type QuestOffer,
} from "./increment";
import {
FandomPanel, GENRES, MemberStoryModal, MERCH_ITEMS, TITLE_SUGGESTIONS,
affectionLabel, daysToChart, fansignPreview, genreBonus, normalizeMix,
settleChart, simulateMerchSales, storyAvailability, storySceneFor, trendingGenre,
type ChartBaseline, type ChartResult, type GenreMix, type StoryChoice
 } from "./fandom";
import {
BroadcastPanel, CfShootModal, TalkShowModal, TourEventModal,
TALKSHOW_COOLDOWN, TALKSHOW_FATIGUE, TOUR_COOLDOWN,
tourPreview, tourRegionOf,
type CfBillboard, type CfShootResult, type TalkShowResult,
type TourChoice, type TourRecord, type TourRegionId,
} from "./broadcast";
import {
IntroVideoScreen, loadIntroVideoPref, saveIntroVideoPref, shouldShowIntroVideo,
type IntroVideoPref,
} from "./IntroVideo";
import { bgm, loadBgmOn, saveBgmOn, type BgmScene } from "./bgm";

// ---------- types ----------
type Schedule = "vocal" | "dance" | "charm" | "rest" | "promo";
type Grade = "일반" | "우수" | "희귀";
// 영입 심리전은 가위바위보 대결이다. 멘트 내용은 전부 그럴싸하고,
// 승패(가시적 근거 표시)가 영입 에너지를 올리거나 "흥미를 잃게" 만든다.
type Hand = "scissors" | "rock" | "paper";
type RpsResult = "win" | "draw" | "lose";
interface Negotiation {
  affection: number; // 영입 에너지 게이지
  turn: number; message: string; lastDelta: number;
  nextThrow?: Hand; // 상대가 이번 턴 낼 수 (미리 굴려 두고 단서로 흘린다)
  tellHand?: Hand; // 표정/몸짓 단서가 가리키는 수 (가끔 빗나간다)
  history?: Hand[]; // 상대가 지금까지 낸 수
  lastPlayer?: Hand; lastOpponent?: Hand; lastResult?: RpsResult;
  streak?: number; // 연속 승리 수 (보너스)
  hintLine?: string; // 상대의 힌트성 발언 (가끔 블러프/무의미한 말 섞임)
}
interface NegDuel {
  id: number; player: Hand; opponent: Hand; result: RpsResult; delta: number;
}
interface Candidate {
  id: string; name: string; age: number; personality: string; interest: string;
  grade: Grade; vocal: number; dance: number; charm: number; potential: number; look: Look;
}
interface Member extends Candidate {
  fatigue: number; schedule: Schedule; joinedDay: number; loyalty: number;
  fandom: number; // 개인 팬덤지수 = 개인 레벨. 데뷔 전(연습생)에는 항상 0
  affection: number; // 대표와의 호감도 (상담/스토리/팬사인회로 상승, 연습 효율 보너스)
  storyStage: number; // 개인 스토리 완료 단계 0~3
  storyLastDay: number; // 마지막 개인 스토리 진행 날짜
}
// CF/섭외 오퍼: 개인 팬덤지수가 높을수록 자주, 비싸게 들어온다
interface Offer {
  id: string; memberId: string; memberName: string;
  kind: string; brand: string;
  reward: number; fameGain: number; fandomGain: number; fatigue: number;
  createdDay: number; expiresDay: number;
}
interface Album {
  title: string; concept: string; score: number; statScore: number; songScore: number; day: number; review: string;
  genreMix?: GenreMix; // 곡 커스터마이징 장르 비율 (댄스/발라드/힙합)
}
interface GameState {
  version: 8; money: number; day: number; fame: number; debuted: boolean; groupName: string;
  members: Member[]; candidate: Candidate | null;
  negotiation: Negotiation | null;
  albums: Album[]; history: { day: number; fame: number; income: number }[];
  bills: { day: number; rent: number; living: number; total: number }[];
  log: string[]; lastAlbumDay: number; gameOver: boolean; muted: boolean;
  totalEarned: number; scoutCount: number;
  chapter: number; storyDone: string[]; flags: string[];
  fandom: number; rivalFame: number;
  staff: { trainer: number; manager: number; promo: number };
  facilities: { practice: number; studio: number; dorm: number };
  outfits: string[]; equippedOutfit: string;
  endingsSeen: string[]; endingId: string | null;
  best: { rhythm: number; vocal: number; fan: number };
  strategy: string; district: string;
  trophies: string[]; claimedMissions: string[];
  counselDay: number; miniDay: number; miniCount: number;
  totalConcerts: number; fanMeetings: number;
  // 지속 확장 증분 1
  quests: QuestInstance[]; completedQuests: string[]; trackedQuestId: string | null;
  goalClaims: Record<string, string>; counters: Record<string, number>; daily: DailyStats;
  interiorOwned: string[]; interiorEquipped: string[];
  accessoriesOwned: string[]; equippedAccessory: string;
  stageOwned: string[]; stageEquipped: Record<string, string>;
  photocards: Record<string, number>; goods: Record<string, number>;
  festivalClaimed: string[];
  // 본격 개편 (v6)
  building: number; // 0 반지하 → 1 작은 사무실 → 2 중형 빌딩 → 3 대형 사옥
  offers: Offer[]; // 대기 중인 CF/섭외 오퍼
  lastManualPromoDay: number; // 대표 직접 홍보를 한 마지막 날짜 (하루 1회)
  // 팬덤 경제 증분 (v7)
  merchStock: Record<string, number>; // 굿즈 제작 재고 (판매용)
  lastFansignDay: number; fansignCount: number;
  chartHistory: ChartResult[]; // 라이벌 주간 차트 결과
  chartWeekStartDay: number; chartBaseline: ChartBaseline; weekPromoDays: number;
  // 방송·CF·투어 증분 (v8)
  lastTalkShowDay: number; talkShowCount: number;
  cfBillboard: CfBillboard | null; cfShootCount: number;
  lastTourDay: number; tourCount: number; tourHistory: TourRecord[];
  tourRegionFandom: { busan: number; jeju: number };
}

// ---------- constants (기획 수치) ----------
const START_MONEY = 500; // 만원
// 건물 단계: 반지하에서 시작해 돈 벌어 이사한다. 임대료·연습 환경·섭외 조건이 단계별로 달라진다.
const BUILDINGS = [
  { name: "반지하 연습실", rent: 30, moveCost: 0, practiceMult: 1, offerMult: 1,
    desc: "곰팡이 냄새 나는 반지하. 임대료는 싸지만 연습 환경이 열악해요." },
  { name: "작은 사무실", rent: 80, moveCost: 300, practiceMult: 1.12, offerMult: 1.1,
    desc: "햇빛 드는 작은 사무실. 연습 효율과 회사 이미지가 올라요." },
  { name: "중형 빌딩", rent: 170, moveCost: 1200, practiceMult: 1.28, offerMult: 1.3,
    desc: "번듯한 빌딩 한 층. 방송·CF 섭외가 눈에 띄게 늘어요." },
  { name: "대형 사옥", rent: 340, moveCost: 3500, practiceMult: 1.5, offerMult: 1.6,
    desc: "대형 기획사 사옥. 연습 환경 최고, 섭외 단가가 확 뛰어요." },
] as const;
const buildingOf = (g: GameState) => BUILDINGS[clamp(g.building, 0, BUILDINGS.length - 1)]!;
// 연습 밸런스: 연습생 때는 확 오르고, 데뷔 후에는 미미하게 오른다.
// 그래서 데뷔 전에 충분히 키워두는 게 공략이다.
const TRAINEE_PRACTICE_MULT = 1.6;
const DEBUTED_PRACTICE_MULT = 0.22;
const LIVING_PER_MEMBER = 20;
const MAX_MEMBERS = 5;
// 가위바위보 심리전 밸런스: 6턴 안에 영입 에너지 80.
// 단서(표정·성격 경향·직전 패턴)를 읽으면 약 6할, 무작위면 약 2할 성공하는 난이도.
const NEG_TURNS = 6;
const NEG_TARGET = 80;
const NEG_WIN = 24; // + 연속 승리 보너스 최대 +8
const NEG_DRAW = 7;
const NEG_LOSE = 14;
const HANDS: { key: Hand; emoji: string; label: string; beats: Hand }[] = [
  { key: "scissors", emoji: "✌️", label: "가위", beats: "paper" },
  { key: "rock", emoji: "✊", label: "바위", beats: "scissors" },
  { key: "paper", emoji: "✋", label: "보", beats: "rock" },
];
const handOf = (h: Hand) => HANDS.find((x) => x.key === h)!;
const counterOf = (h: Hand): Hand => HANDS.find((x) => x.beats === h)!.key;
const rpsResult = (player: Hand, opponent: Hand): RpsResult =>
  player === opponent ? "draw" : handOf(player).beats === opponent ? "win" : "lose";
const DEBUT_COST = 50;
const DEBUT_AVG_STAT = 35;
const AGE_UP_DAYS = 180; // 프로토타입 가속: 6개월마다 +1세
const DECLINE_AGE = 25;

const SCHEDULES: { key: Schedule; label: string; icon: LucideIcon; color: string }[] = [
  { key: "vocal", label: "보컬연습", icon: Mic, color: "#ff5a76" },
  { key: "dance", label: "춤연습", icon: Music, color: "#7c5cff" },
  { key: "charm", label: "매력관리", icon: Sparkles, color: "#f59e0b" },
  { key: "rest", label: "휴식", icon: BedDouble, color: "#2bb3a3" },
  { key: "promo", label: "홍보", icon: Megaphone, color: "#3b82f6" },
];

interface PersonalityDef {
  desc: string; hint: string; intro: string;
  good: [string, string]; bad: [string, string];
}
const PERSONALITIES: Record<string, PersonalityDef> = {
  "열정형": {
    desc: "무대 꿈이 크고 승부욕이 강해요",
    hint: "큰 꿈과 무대 비전에 마음이 움직여요. 안정만 강조하면 시들해져요.",
    intro: "저, 언젠가 큰 무대에서 노래하는 게 꿈이에요! 근데 정말 저한테 기회가 있을까요?",
    good: ["큰 무대에 설 비전과 데뷔 로드맵을 열정적으로 제시한다", "목표는 정상이라며, 함께 도전하자고 뜨겁게 응원한다"],
    bad: ["안정적인 월급과 편한 생활을 가장 강조한다", "꿈은 접어두고 현실적으로 생각하라고 조언한다"],
  },
  "차분형": {
    desc: "신중하고 계획적인 성격이에요",
    hint: "구체적인 계획과 계약 조건을 차분히 설명하면 신뢰해요. 과장된 약속은 경계해요.",
    intro: "아이돌이요…? 갑작스러워서요. 어떤 회사인지, 계획은 어떻게 되는지 알고 싶어요.",
    good: ["연습 계획과 계약 조건을 차분하고 구체적으로 설명한다", "무리하지 않는 단계별 육성 계획을 문서로 보여준다"],
    bad: ["무조건 대박 난다며 화려하게 과장해서 말한다", "지금 당장 결정하라며 재촉한다"],
  },
  "솔직형": {
    desc: "꾸밈없고 직설적인 성격이에요",
    hint: "솔직하고 담백한 말이 통해요. 돌려 말하거나 아첨하면 오히려 의심해요.",
    intro: "솔직히 말해봐요. 왜 하필 저예요? 포장 말고 진짜 이유요.",
    good: ["장점과 부족한 점을 솔직하게 짚어주며 가능성을 말한다", "힘든 점까지 숨기지 않고 담백하게 이야기한다"],
    bad: ["과한 아첨으로 무조건 최고라고 치켜세운다", "좋은 말만 골라 돌려서 이야기한다"],
  },
  "몽상형": {
    desc: "감성적이고 예술을 좋아해요",
    hint: "음악과 무대의 감성, 자기만의 색깔을 존중하면 마음이 열려요.",
    intro: "저는 제 노래로 누군가의 마음을 울리고 싶어요. 그런 무대가 가능할까요?",
    good: ["자기만의 색깔과 감성을 살리는 음악 방향을 이야기한다", "팬의 마음을 울리는 무대의 그림을 함께 그려본다"],
    bad: ["유행하는 곡만 따라 하면 된다고 말한다", "감성보다 숫자부터 보자며 차갑게 계산한다"],
  },
  "다정형": {
    desc: "사람들과 어울리는 걸 좋아해요",
    hint: "팀 분위기와 동료애를 강조하면 좋아해요. 경쟁만 강조하면 부담스러워해요.",
    intro: "혼자 하는 건 외로울 것 같은데… 같이 연습할 친구들이 있나요?",
    good: ["따뜻한 팀 분위기와 동료들과의 케미를 소개한다", "서로 응원하며 성장하는 연습실 문화를 이야기한다"],
    bad: ["멤버끼리 치열하게 경쟁해야 한다고 강조한다", "혼자 알아서 살아남아야 한다고 말한다"],
  },
  "승부욕형": {
    desc: "지고는 못 사는 성격이에요",
    hint: "도전 과제와 라이벌 이야기를 하면 불타올라요. 쉬운 길만 말하면 시시해해요.",
    intro: "저보다 잘하는 애들 많잖아요. 그래도 제가 이길 수 있을까요?",
    good: ["라이벌들을 이기고 정상에 서는 도전 과제를 제시한다", "실력으로 증명할 무대를 약속하며 승부욕을 자극한다"],
    bad: ["힘들지 않게 편하게 활동할 수 있다고만 말한다", "경쟁 없이 조용히 지내면 된다고 안심시킨다"],
  },
};

const INTERESTS: Record<string, { good: string; bad: string }> = {
  "노래방": { good: "노래방에서 즐겨 부르는 곡을 물어보고 함께 불러보자고 한다", bad: "노래방 취미는 시간 낭비라고 말한다" },
  "댄스영상": { good: "좋아하는 댄스 영상의 안무 이야기를 신나게 나눈다", bad: "댄스 영상은 그만 보고 공부나 하라고 한다" },
  "패션": { good: "무대 의상과 스타일링 취향을 존중하며 이야기한다", bad: "옷차림은 중요하지 않으니 신경 쓰지 말라고 한다" },
  "맛집": { good: "연습실 근처 맛집을 소개하며 밥 한 끼 하자고 한다", bad: "아이돌은 맛집 다닐 시간 없다고 딱 잘라 말한다" },
  "게임": { good: "좋아하는 게임 이야기를 공감하며 휴식 시간도 보장하겠다고 한다", bad: "게임은 당장 끊어야 한다고 훈계한다" },
  "독서": { good: "좋아하는 책과 가사에 담고 싶은 이야기를 나눈다", bad: "책 읽을 시간에 연습이나 하라고 말한다" },
  "운동": { good: "체력 관리와 운동 루틴을 함께 설계하자고 제안한다", bad: "운동은 알아서 하라며 관심을 보이지 않는다" },
  "사진": { good: "프로필 사진과 팬 소통 콘텐츠 아이디어를 함께 이야기한다", bad: "사진 찍는 취미는 접어두라고 말한다" },
  "축구": { good: "좋아하는 축구팀과 포지션 이야기를 신나게 나눈다", bad: "축구는 다칠 위험이 있으니 그만두라고 한다" },
  "작곡": { good: "직접 만든 곡을 들어보고 자작곡 무대 기회까지 이야기한다", bad: "작곡은 전문가에게 맡기고 노래만 하라고 한다" },
  "농구": { good: "농구로 다진 점프력과 무대 퍼포먼스를 연결해 이야기한다", bad: "농구는 키 크는 데나 좋지 무대와 상관없다고 한다" },
  "요리": { good: "멤버들에게 해주고 싶은 요리와 숙소 생활 이야기를 나눈다", bad: "요리할 시간에 연습이나 더 하라고 한다" },
};
// 성별별 관심사 풀 — 남자 후보는 축구/작곡/농구/요리도 자연스럽게 섞인다
const INTERESTS_F = ["노래방", "댄스영상", "패션", "맛집", "게임", "독서", "운동", "사진", "작곡", "요리"];
const INTERESTS_M = ["노래방", "댄스영상", "패션", "맛집", "게임", "운동", "축구", "작곡", "농구", "요리"];

// 성격별 선호 수 — 완전 운빨이 되지 않게 주는 약한 경향 단서 (선호 수 확률 약 46%)
const PERSONALITY_HAND: Record<string, { hand: Hand; text: string }> = {
  "열정형": { hand: "rock", text: "직진 기질이라 바위를 자주 내는 편이에요" },
  "차분형": { hand: "paper", text: "감싸 안듯 보를 자주 내는 편이에요" },
  "솔직형": { hand: "scissors", text: "날카롭게 가위를 자주 내는 편이에요" },
  "몽상형": { hand: "paper", text: "손짓이 커서 보를 자주 내는 편이에요" },
  "다정형": { hand: "scissors", text: "섬세하게 가위를 자주 내는 편이에요" },
  "승부욕형": { hand: "rock", text: "지고는 못 살아 바위를 자주 내는 편이에요" },
};

const NAMES_F = ["서연", "지우", "하린", "유나", "채원", "민서", "수아", "예린", "다은", "소율", "나연", "지민", "하윤", "서아", "윤서", "가은", "리안", "태희", "보라", "슬기", "아인", "연우", "혜린", "주아"];
const NAMES_M = ["준서", "도현", "지훈", "현우", "태민", "재민", "승현", "우진", "건우", "시우", "연준", "하준", "이준", "수호", "진우", "동현", "민규", "성민", "준혁", "예준", "지호", "현준", "태윤", "재윤"];
const HAIR_COLORS = ["#3b2a35", "#6b4226", "#b5651d", "#d94f70", "#7c5cff", "#2b6cb0", "#e8b4b8", "#4a4a4a", "#c98a2d", "#5b8c5a"];
const HAIR_COLORS_M = ["#2b2430", "#4a3428", "#6b4226", "#8a8f98", "#2b3a5c", "#7a2e3f", "#c98a2d", "#3f5a4a", "#5b4a8a", "#b5651d"];
const OUTFIT_COLORS = ["#ff5a76", "#7c5cff", "#2bb3a3", "#f59e0b", "#3b82f6", "#ec4899", "#14b8a6", "#f97316"];
const OUTFIT_COLORS_M = ["#2e3a5c", "#3f3f46", "#3b82f6", "#14b8a6", "#7c5cff", "#e5484d", "#f59e0b", "#64748b"];
const SKINS = ["#ffe3d3", "#ffd9c4", "#f7c8a8", "#ffe9dc"];

// choreo: 컨셉별 안무 패턴 순서 (World3D DANCE_PATTERNS 인덱스) — 공연/연습 군무가 이 순서로 순환한다
const ALBUM_CONCEPTS = [
  { key: "ballad", label: "감성 발라드", desc: "보컬 중심, 안정적인 평가", cost: 30, songMin: 28, songMax: 36, color: "#3b82f6", w: { vocal: 0.55, dance: 0.15, charm: 0.3 }, choreo: [2, 4, 7, 3] },
  { key: "dance", label: "트렌디 댄스팝", desc: "춤 중심, 터지면 대박", cost: 50, songMin: 22, songMax: 44, color: "#ff5a76", w: { vocal: 0.25, dance: 0.55, charm: 0.2 }, choreo: [0, 6, 1, 5, 7, 3] },
  { key: "hiphop", label: "실험적 힙합", desc: "호불호 갈리는 도전", cost: 40, songMin: 16, songMax: 48, color: "#7c5cff", w: { vocal: 0.4, dance: 0.35, charm: 0.25 }, choreo: [4, 0, 5, 6, 7] },
  { key: "fresh", label: "청량 서머송", desc: "매력 중심, 팬덤 반응 좋음", cost: 45, songMin: 25, songMax: 40, color: "#14b8a6", w: { vocal: 0.3, dance: 0.3, charm: 0.4 }, choreo: [6, 0, 3, 7, 1] },
  { key: "girlcrush", label: "카리스마 파워", desc: "춤+매력, 무대 장악력", cost: 60, songMin: 24, songMax: 46, color: "#b91c3f", w: { vocal: 0.2, dance: 0.45, charm: 0.35 }, choreo: [5, 7, 4, 1, 6] },
  { key: "retro", label: "레트로 시티팝", desc: "전 세대 공략, 꾸준한 인기", cost: 55, songMin: 30, songMax: 42, color: "#f59e0b", w: { vocal: 0.4, dance: 0.25, charm: 0.35 }, choreo: [0, 3, 2, 7, 5] },
];
const choreoForAlbum = (alb: Album | null): number[] => {
  if (!alb) return DANCE_PATTERNS.map((_, i) => i); // 앨범 전에는 8종 전체 순환
  return ALBUM_CONCEPTS.find((c) => c.label === alb.concept)?.choreo ?? DANCE_PATTERNS.map((_, i) => i);
};
const ALBUM_TITLES = ["새벽의 신호", "반짝이는 계절", "너에게 닿는 법", "도시의 불빛", "첫 번째 고백", "바람의 노래", "별빛 아래서", "우리들의 여름", "심장의 비트", "꿈의 조각"];

// ---------- helpers ----------
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fmtMoney = (v: number) => `${Math.round(v).toLocaleString("ko-KR")}만원`;
const dateLabel = (day: number) => {
  const y = Math.floor((day - 1) / 360) + 1;
  const m = Math.floor(((day - 1) % 360) / 30) + 1;
  const d = ((day - 1) % 30) + 1;
  return `${y}년 ${m}월 ${d}일`;
};
const daysToBill = (day: number) => 30 - ((day - 1) % 30);
// ---------- 낮/밤 사이클 ↔ 날짜 연동 ----------
// timePhase 0=자정, WAKE_PHASE=기상(아침), NIGHT_START=밤 시작(멤버 숙소 귀가·취침).
// 밤에서 아침으로 넘어가는 순간(자연 흐름이든 지도 시간 설정이든) 하루가 진행된다.
// 하루 넘기기/7일 버튼은 같은 advanceDays 공통 경로를 쓰되, 아침으로 시간을 맞출 때
// 밤→아침 전환으로 다시 세지 않아 이중 진행이 없다.
const WAKE_PHASE = 0.27;
const NIGHT_START = 0.84;
const isNightPhase = (phase: number) => phase >= NIGHT_START || phase < WAKE_PHASE;
const SLEEP_RECOVERY = 12; // 밤에 숙소에서 자고 나면 회복되는 피로 (하루 진행 공통 경로)
const avgStat = (members: Member[]) =>
  members.length === 0 ? 0 : members.reduce((s, m) => s + (m.vocal + m.dance + m.charm) / 3, 0) / members.length;
const latestAlbum = (g: GameState) => g.albums[g.albums.length - 1] ?? null;
// 팀 팬덤지수 = 개인 팬덤지수의 합산 = 팀 레벨의 근거
const teamFandom = (g: GameState) => g.members.reduce((sum, m) => sum + m.fandom, 0);
const dailyIncome = (g: GameState) => {
  if (!g.debuted) return 0; // 연습생 때는 수익이 없다
  const alb = latestAlbum(g);
  const fandomBonus = Math.sqrt(teamFandom(g)) * 1.2 * (g.strategy === "fandom" ? 1.5 : 1);
  if (!alb) return Math.round(2 + fandomBonus);
  return Math.round((g.fame * alb.score) / 420 + fandomBonus);
};
const monthlyBill = (g: GameState) => {
  const staffSalary = g.staff.trainer * 18 + g.staff.manager * 15 + g.staff.promo * 16;
  const facilityUpkeep = (g.facilities.practice + g.facilities.studio + g.facilities.dorm) * 8;
  const discount = g.staff.manager * 12;
  const rent = Math.max(30, buildingOf(g).rent + facilityUpkeep + staffSalary - discount);
  const living = LIVING_PER_MEMBER * g.members.length;
  return { rent, living, total: rent + living, staffSalary, facilityUpkeep, discount };
};
const SYNERGY_PAIRS: [string, string, string][] = [
  ["열정형", "차분형", "불과 얼음 케미"], ["솔직형", "다정형", "힐링 케미"],
  ["몽상형", "승부욕형", "꿈과 도전 케미"], ["열정형", "승부욕형", "열혈 케미"],
  ["차분형", "몽상형", "감성 케미"], ["솔직형", "열정형", "직진 케미"],
];
const synergyList = (members: Member[]) => {
  const out: string[] = [];
  // 혼성 그룹 케미: 남자·여자 멤버가 함께 있으면 무대 밸런스 보너스
  if (members.some((m) => genderOf(m.look) === "male") && members.some((m) => genderOf(m.look) === "female")) {
    out.push("혼성 그룹 밸런스 케미");
  }
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i]!.personality, b = members[j]!.personality;
      const pair = SYNERGY_PAIRS.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
      if (pair) out.push(`${members[i]!.name}×${members[j]!.name} ${pair[2]}`);
      else if (a === b) out.push(`${members[i]!.name}×${members[j]!.name} 동질감 케미`);
    }
  }
  return out;
};
const fandomLevel = (f: number) =>
  f >= 500 ? "전설의 팬덤" : f >= 300 ? "대형 팬덤" : f >= 150 ? "탄탄한 팬덤" : f >= 60 ? "성장하는 팬덤" : f >= 15 ? "작은 팬클럽" : "팬덤 형성 중";
// 개인 팬덤지수 → 개인 레벨/칭호, 팀 팬덤지수(합산) → 팀 레벨
const fandomLv = (f: number) => (f <= 0 ? 0 : 1 + Math.floor(Math.sqrt(f / 8)));
const memberTitle = (f: number) =>
  f >= 300 ? "슈퍼스타" : f >= 150 ? "스타" : f >= 70 ? "인기 아이돌" : f >= 30 ? "떠오르는 신인" : f > 0 ? "신인 아이돌" : "연습생";
// 팬덤 획득 공통 경로: 데뷔 전에는 쌓이지 않는다. 팀 단위 획득은 매력·인기 가중으로 개인에게 분배되고,
// game.fandom 캐시는 항상 개인 합산과 동기화된다.
function withFandomGain(g: GameState, amount: number, memberId?: string): Pick<GameState, "members" | "fandom"> {
  if (!g.debuted || amount === 0 || g.members.length === 0) {
    return { members: g.members, fandom: teamFandom(g) };
  }
  let members: Member[];
  if (memberId) {
    members = g.members.map((m) => m.id === memberId
      ? { ...m, fandom: clamp(m.fandom + amount, 0, 100000) } : m);
  } else if (amount > 0) {
    const weights = g.members.map((m) => 10 + m.charm * 0.4 + m.fandom * 0.6);
    const totalW = weights.reduce((a, b) => a + b, 0);
    members = g.members.map((m, i) => ({
      ...m, fandom: clamp(m.fandom + amount * ((weights[i] ?? 0) / totalW), 0, 100000),
    }));
  } else {
    const total = Math.max(1, teamFandom(g));
    members = g.members.map((m) => ({
      ...m, fandom: clamp(m.fandom + amount * (m.fandom / total), 0, 100000),
    }));
  }
  return { members, fandom: members.reduce((sum, m) => sum + m.fandom, 0) };
}
// CF/섭외 오퍼 종류
const OFFER_KINDS = [
  { kind: "CF 촬영", brands: ["청량 음료", "화장품", "운동화", "치킨 프랜차이즈", "스마트폰"], base: 90, fatigue: 14 },
  { kind: "예능 출연", brands: ["주말 버라이어티", "토크쇼", "먹방 예능", "음악 퀴즈쇼"], base: 55, fatigue: 10 },
  { kind: "화보 촬영", brands: ["패션 매거진", "뷰티 화보", "시즌 룩북"], base: 45, fatigue: 8 },
  { kind: "라디오 게스트", brands: ["심야 라디오", "아침 라디오", "음악 방송 라디오"], base: 30, fatigue: 6 },
  { kind: "브랜드 행사", brands: ["팝업스토어 오픈", "백화점 행사", "게임 쇼케이스"], base: 70, fatigue: 12 },
  { kind: "OST 참여", brands: ["드라마 OST", "웹툰 OST", "영화 OST"], base: 65, fatigue: 10 },
] as const;
const outfitOf = (g: GameState) => OUTFITS.find((o) => o.id === g.equippedOutfit) ?? OUTFITS[0]!;
// 성장 잠재력은 영입 전에는 숨긴다 — 미리 알면 골라 뽑기가 돼 가챠의 묘미가 사라진다.
// 등급(일반/우수/희귀)도 잠재력과 강하게 묶여 있어 함께 숨기고, 합류 직후 공개 연출씬에서 한꺼번에 공개한다.
type PotentialRank = "S" | "A" | "B" | "C";
const potentialRank = (p: number): PotentialRank => (p >= 1.35 ? "S" : p >= 1.15 ? "A" : p >= 0.95 ? "B" : "C");
const potentialLabel = (p: number) => `성장 잠재력 ${potentialRank(p)}`;
const gradeColor = (g: Grade) => (g === "희귀" ? "#f59e0b" : g === "우수" ? "#7c5cff" : "#8a7a88");

// 랭크별 공개 연출 — 높을수록 화려하게, 낮아도 기죽지 않게 따뜻하게
const RANK_META: Record<PotentialRank, {
  title: string; headline: string; desc: string; color: string; deep: string;
  cardBg: string; confetti: number; rays: boolean;
}> = {
  S: {
    title: "전설의 원석", headline: "대박! 전설의 원석 발견!",
    desc: "성장 속도가 남달라요. 제대로 키우면 그룹의 중심이 될 재능이에요.",
    color: "#f59e0b", deep: "#b97a0a",
    cardBg: "linear-gradient(180deg,#fff8e6,#ffe9b8)", confetti: 90, rays: true,
  },
  A: {
    title: "대형 유망주", headline: "빛나는 대형 유망주!",
    desc: "연습 효과가 쑥쑥 붙는 재능이에요. 데뷔 무대가 기대돼요.",
    color: "#7c5cff", deep: "#5b4a8a",
    cardBg: "linear-gradient(180deg,#f6f1ff,#e9e2ff)", confetti: 56, rays: false,
  },
  B: {
    title: "탄탄한 재능", headline: "탄탄한 재능의 소유자",
    desc: "꾸준히 연습하면 안정적으로 성장해요. 스케줄 관리가 관건이에요.",
    color: "#2bb3a3", deep: "#1d7a6f",
    cardBg: "linear-gradient(180deg,#eafaf6,#d7f3ec)", confetti: 30, rays: false,
  },
  C: {
    title: "노력형 원석", headline: "노력으로 빛날 원석",
    desc: "지금은 수수해 보여도 꾸준한 연습과 좋은 스케줄이면 얼마든지 빛날 수 있어요.",
    color: "#e88ca0", deep: "#a63a55",
    cardBg: "linear-gradient(180deg,#fff4f6,#ffe4ea)", confetti: 14, rays: false,
  },
};

let uidCounter = 0;
const uid = () => `c${Date.now().toString(36)}${(uidCounter++).toString(36)}`;

function makeCandidate(existingNames: Set<string>, districtId = "street"): Candidate {
  const district = DISTRICTS[districtId] ?? DISTRICTS.street!;
  const roll = Math.random();
  const grade: Grade = roll < 0.12 + district.rareBoost ? "희귀" : roll < 0.42 + district.rareBoost ? "우수" : "일반";
  // 어린 연습생부터 나이 있는 후보까지 — 어릴수록 잠재력↑ 초기 능력↓, 나이 많을수록 초기 능력↑ 하락 임박
  const age = randInt(district.ageMin, district.ageMax);
  const gradeBonus = grade === "희귀" ? 14 : grade === "우수" ? 7 : 0;
  const ageBonus = clamp((age - 15) * 1.6, 0, 18);
  const base = () => clamp(Math.round(rand(16, 30) + gradeBonus + ageBonus + rand(-4, 4)), 8, 85);
  const potential = clamp(
    (grade === "희귀" ? rand(1.3, 1.6) : grade === "우수" ? rand(1.05, 1.35) : rand(0.8, 1.1)) +
      (age <= 16 ? 0.15 : age >= 25 ? -0.15 : 0),
    0.6, 1.8,
  );
  // 남자/여자 후보 반반 — 혼성 그룹을 만들 수 있다
  const gender: Gender = Math.random() < 0.5 ? "male" : "female";
  const namePool = gender === "male" ? NAMES_M : NAMES_F;
  let name = pick(namePool);
  let guard = 0;
  while (existingNames.has(name) && guard++ < 20) name = pick(namePool);
  return {
    id: uid(), name, age,
    personality: pick(Object.keys(PERSONALITIES)),
    interest: pick(gender === "male" ? INTERESTS_M : INTERESTS_F),
    grade,
    vocal: base(), dance: base(), charm: clamp(base() + (age >= 20 && age <= 24 ? 4 : 0), 8, 88),
    potential: Math.round(potential * 100) / 100,
    look: gender === "male"
      ? { hair: pick(HAIR_COLORS_M), outfit: pick(OUTFIT_COLORS_M), style: randInt(0, 3), skin: pick(SKINS), gender }
      : { hair: pick(HAIR_COLORS), outfit: pick(OUTFIT_COLORS), style: randInt(0, 3), skin: pick(SKINS), gender },
  };
}

function defaultState(): GameState {
  const first: Member = {
    id: uid(), name: "서연", age: 17, personality: "열정형", interest: "노래방", grade: "우수",
    vocal: 34, dance: 30, charm: 36, potential: 1.2,
    look: { hair: "#6b4226", outfit: "#ff5a76", style: 0, skin: "#ffe3d3", gender: "female" },
    fatigue: 10, schedule: "dance", joinedDay: 1, loyalty: 60, fandom: 0,
    affection: 45, storyStage: 0, storyLastDay: 0,
  };
  return {
    version: 8, money: START_MONEY, day: 1, fame: 0, debuted: false, groupName: "새벽별",
    members: [first], candidate: null, negotiation: null,
    albums: [], history: [{ day: 1, fame: 0, income: 0 }], bills: [],
    log: ["반지하 연습실에서 기획사를 시작했어요. 일반인을 캐스팅해 연습생으로 키우고, 데뷔시켜 팬덤을 쌓아 더 큰 건물로 이사하세요!"],
    lastAlbumDay: 0, gameOver: false, muted: false, totalEarned: 0, scoutCount: 0,
    chapter: 0, storyDone: [], flags: [], fandom: 0, rivalFame: 25,
    staff: { trainer: 0, manager: 0, promo: 0 },
    facilities: { practice: 0, studio: 0, dorm: 0 },
    outfits: ["basic"], equippedOutfit: "basic",
    endingsSeen: [], endingId: null,
    best: { rhythm: 0, vocal: 0, fan: 0 },
    strategy: "balanced", district: "street",
    trophies: [], claimedMissions: [],
    counselDay: 0, miniDay: 0, miniCount: 0, totalConcerts: 0, fanMeetings: 0,
    quests: [], completedQuests: [], trackedQuestId: null,
    goalClaims: {}, counters: {}, daily: { day: 1, cafe: 0, photo: 0, scout: 0, mini: 0, shop: 0 },
    interiorOwned: [], interiorEquipped: [],
    accessoriesOwned: [], equippedAccessory: "",
    stageOwned: ["light_pink", "bg_curtain", "fx_none"],
    stageEquipped: { light: "light_pink", bg: "bg_curtain", fx: "fx_none" },
    photocards: {}, goods: {}, festivalClaimed: [],
    building: 0, offers: [], lastManualPromoDay: 0,
    merchStock: {}, lastFansignDay: 0, fansignCount: 0,
    chartHistory: [], chartWeekStartDay: 1,
    chartBaseline: { fame: 0, fandom: 0, albums: 0 }, weekPromoDays: 0,
    lastTalkShowDay: 0, talkShowCount: 0,
    cfBillboard: null, cfShootCount: 0,
    lastTourDay: 0, tourCount: 0, tourHistory: [],
    tourRegionFandom: { busan: 0, jeju: 0 },
  };
}

// 구 세이브 → v6 마이그레이션 (기존 진행 유지)
// - 성별 없는 기존 멤버/후보는 여자 기본값
// - 기존 팀 팬덤은 데뷔한 경우에만 개인 팬덤으로 나눠 이관 (연습생은 팬덤 0)
// - 기존 세이브의 거점은 작은 사무실(1단계)로 이관, 새 게임만 반지하(0단계)에서 시작
function migrateState(raw: unknown): GameState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<GameState> & { version?: number };
  const rawMembers = r.members ?? base.members;
  const legacyFandom = r.debuted ? (r.fandom ?? 0) : 0;
  const members = rawMembers.map((m) => ({
    ...m, loyalty: m.loyalty ?? 55,
    affection: m.affection ?? clamp(Math.round((m.loyalty ?? 55) * 0.7), 0, 100),
    storyStage: m.storyStage ?? 0, storyLastDay: m.storyLastDay ?? 0,
    fandom: r.debuted ? (m.fandom ?? legacyFandom / Math.max(1, rawMembers.length)) : 0,
    look: { ...m.look, gender: m.look.gender ?? "female" as Gender },
  }));
  const candidate = r.candidate
    ? { ...r.candidate, look: { ...r.candidate.look, gender: r.candidate.look.gender ?? "female" as Gender } }
    : null;
  // 가위바위보 심리전 이전 세이브: 진행 중이던 대화는 상대 수/단서를 새로 굴려 이어간다
  const migratedNextThrow = candidate ? (r.negotiation?.nextThrow ?? rollOpponentThrow(candidate)) : undefined;
  const negotiation: Negotiation | null = r.negotiation && candidate
    ? {
        history: [], streak: 0, ...r.negotiation,
        nextThrow: migratedNextThrow,
        tellHand: r.negotiation.tellHand ?? (migratedNextThrow ? rollTellHand(migratedNextThrow) : undefined),
        hintLine: r.negotiation.hintLine ?? (migratedNextThrow ? rollHintLine(candidate, migratedNextThrow, r.negotiation.lastResult) : undefined),
      }
    : null;
  return {
    ...base, ...r, version: 8,
    members,
    fandom: members.reduce((sum, m) => sum + m.fandom, 0),
    building: r.building ?? 1,
    offers: r.offers ?? [],
    lastManualPromoDay: r.lastManualPromoDay ?? 0,
    candidate,
    negotiation,
    staff: { ...base.staff, ...(r.staff ?? {}) },
    facilities: { ...base.facilities, ...(r.facilities ?? {}) },
    best: { ...base.best, ...(r.best ?? {}) },
    storyDone: r.storyDone ?? [], flags: r.flags ?? [],
    outfits: r.outfits ?? ["basic"], endingsSeen: r.endingsSeen ?? [],
    trophies: r.trophies ?? [], claimedMissions: r.claimedMissions ?? [],
    endingId: r.endingId ?? null,
    quests: r.quests ?? [], completedQuests: r.completedQuests ?? [],
    trackedQuestId: r.trackedQuestId ?? null,
    goalClaims: r.goalClaims ?? {}, counters: r.counters ?? {},
    daily: r.daily && r.daily.day === (r.day ?? base.day) ? r.daily : { ...base.daily, day: r.day ?? base.day },
    interiorOwned: r.interiorOwned ?? [], interiorEquipped: r.interiorEquipped ?? [],
    accessoriesOwned: r.accessoriesOwned ?? [], equippedAccessory: r.equippedAccessory ?? "",
    stageOwned: r.stageOwned ?? base.stageOwned,
    stageEquipped: { ...base.stageEquipped, ...(r.stageEquipped ?? {}) },
    photocards: r.photocards ?? {}, goods: r.goods ?? {},
    festivalClaimed: r.festivalClaimed ?? [],
    merchStock: r.merchStock ?? {}, lastFansignDay: r.lastFansignDay ?? 0,
    fansignCount: r.fansignCount ?? 0,
    chartHistory: r.chartHistory ?? [],
    chartWeekStartDay: r.chartWeekStartDay ?? (r.day ?? base.day),
    chartBaseline: r.chartBaseline ?? {
      fame: r.fame ?? 0,
      fandom: members.reduce((sum, m) => sum + m.fandom, 0),
      albums: (r.albums ?? []).length,
    },
    weekPromoDays: r.weekPromoDays ?? 0,
    // 방송·CF·투어 (v8): 구 세이브는 기본값으로 시작, 진행 중 오퍼/팬덤/건물/스태프는 그대로 유지
    lastTalkShowDay: r.lastTalkShowDay ?? 0,
    talkShowCount: r.talkShowCount ?? 0,
    cfBillboard: r.cfBillboard && r.cfBillboard.endDay >= (r.day ?? base.day) ? r.cfBillboard : null,
    cfShootCount: r.cfShootCount ?? 0,
    lastTourDay: r.lastTourDay ?? 0,
    tourCount: r.tourCount ?? 0,
    tourHistory: r.tourHistory ?? [],
    tourRegionFandom: { busan: r.tourRegionFandom?.busan ?? 0, jeju: r.tourRegionFandom?.jeju ?? 0 },
  };
}

// 가위바위보 심리전 선택지: 멘트 3개는 전부 그럴싸해서 내용만으로는 정답을 알 수 없다.
// 각 멘트 앞의 가위/바위/보가 실제 수이고, 상대 수와의 승패가 영입 에너지를 결정한다.
// 멘트를 잘못 고른 개념 = 상대에게 지는 수를 골라 흥미를 잃는 것. 가위바위보는 그 근거 표시다.
interface Choice { text: string; hand: Hand }
function negotiationLines(c: Candidate): string[] {
  const p = PERSONALITIES[c.personality]!;
  return [
    p.good[0],
    p.good[1],
    INTERESTS[c.interest]!.good,
    "데뷔까지의 단계별 육성 계획을 차분히 설명한다",
    "보컬·춤 전문 트레이너의 맞춤 레슨을 약속한다",
    "숙소와 식사, 휴식 시간까지 확실히 보장하겠다고 한다",
    "팬들과 소통할 콘텐츠를 함께 기획하자고 제안한다",
    "개인 무대와 자작곡 발표 기회까지 이야기한다",
    "무리하지 않는 스케줄로 건강을 챙기겠다고 한다",
    "선배 멤버들이 멘토처럼 도와줄 거라고 소개한다",
    "방송 출연 기회를 단계적으로 넓혀가자고 한다",
    "계약 조건을 투명하게 공개하고 궁금한 점에 답한다",
    "연습실 시설을 직접 보여주며 하루 일과를 설명한다",
    "지금 모습 그대로의 매력을 존중하겠다고 말한다",
    "함께 성장할 동료들과의 팀워크를 강조한다",
    "목표는 정상이라며, 함께 도전하자고 응원한다",
    "실력으로 증명할 무대를 차근차근 준비하자고 한다",
    "힘든 점까지 숨기지 않고 솔직하게 이야기한다",
  ];
}
function negotiationChoices(c: Candidate, turn: number): Choice[] {
  const lines = negotiationLines(c);
  const seed = c.name.charCodeAt(0) + c.age;
  // 가위/바위/보 고정 순서에 서로 다른 그럴싸한 멘트를 붙인다 (턴마다 멘트 교체)
  return HANDS.map((h, i) => ({
    hand: h.key,
    text: lines[(seed + turn * 3 + i * 5) % lines.length]!,
  }));
}

// 상대 수 생성: 성격 선호 수(약 46%) + 직전 패턴(이기면 반복, 지면 대표 수의 카운터로 교체 경향)
function rollOpponentThrow(
  c: Candidate,
  last?: { player: Hand; opponent: Hand; result: RpsResult },
): Hand {
  const preferred = PERSONALITY_HAND[c.personality]?.hand ?? "rock";
  const weights: number[] = HANDS.map((h) => (h.key === preferred ? 0.46 : 0.27));
  if (last) {
    const boost = (hand: Hand, amount: number) => {
      const i = HANDS.findIndex((h) => h.key === hand);
      weights[i] = (weights[i] ?? 0) + amount;
    };
    if (last.result === "lose") boost(last.opponent, 0.25); // 상대가 이김 → 기세로 같은 수 반복 경향
    else if (last.result === "win") boost(counterOf(last.player), 0.25); // 상대가 짐 → 대표 수를 이기는 수로 교체 경향
    else boost(counterOf(last.player), 0.15); // 비김 → 교체 경향 약하게
  }
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < HANDS.length; i++) {
    roll -= weights[i] ?? 0;
    if (roll <= 0) return HANDS[i]!.key;
  }
  return HANDS[HANDS.length - 1]!.key;
}
// 표정/몸짓 단서: 실제 다음 수와 약 58% 일치한다. 나머지는 빗나가는 페이크.
function rollTellHand(nextThrow: Hand): Hand {
  if (Math.random() < 0.58) return nextThrow;
  return pick(HANDS.filter((h) => h.key !== nextThrow)).key;
}
const TELL_TEXT: Record<Hand, string[]> = {
  scissors: [
    "손가락을 까딱이며 뭔가를 자르듯 리듬을 타고 있어요.",
    "검지와 중지를 번갈아 톡톡 두드리고 있어요.",
    "손가락으로 작은 가위질을 하며 생각에 잠겼어요.",
  ],
  rock: [
    "주먹을 꽉 쥐고 결심한 듯 바라보고 있어요.",
    "손을 단단히 말아쥐고 어깨에 힘이 들어갔어요.",
    "주먹을 무릎에 꾹 누르며 집중하고 있어요.",
  ],
  paper: [
    "손바닥을 펴 보이며 천천히 이야기하고 있어요.",
    "손을 활짝 펴고 제스처가 커졌어요.",
    "손바닥으로 공기를 감싸듯 부드럽게 움직여요.",
  ],
};
const tellTextOf = (neg: Negotiation, candidate: Candidate) => {
  const tell = neg.tellHand ?? PERSONALITY_HAND[candidate.personality]?.hand ?? "rock";
  const variants = TELL_TEXT[tell];
  return variants[(neg.turn + candidate.name.length) % variants.length]!;
};
// 직전 패턴 힌트 — 상대 수 생성 규칙과 같은 방향을 알려주는 약한 단서
function patternHintOf(neg: Negotiation): string {
  if (!neg.lastResult || !neg.lastOpponent || !neg.lastPlayer) {
    return "아직 패턴이 없어요. 첫 수는 성격 경향과 표정 단서를 참고하세요.";
  }
  if (neg.lastResult === "lose") {
    return `기세가 오른 상대는 같은 수(${handOf(neg.lastOpponent).emoji} ${handOf(neg.lastOpponent).label})를 반복할지도 몰라요.`;
  }
  if (neg.lastResult === "win") {
    return `방금 진 상대는 대표님의 지난 수(${handOf(neg.lastPlayer).emoji} ${handOf(neg.lastPlayer).label})를 이기는 수로 바꿀지도 몰라요.`;
  }
  return "비긴 상대는 다음 수를 바꿀 가능성이 있어요.";
}

// 힌트성 발언: 매 턴 상대가 한마디 한다. 다음 수를 은유로 흘리는 진실 발언 25%,
// 다른 수를 암시하는 블러프 20%, 성격/반응 위주의 무의미한 발언 55%.
// 시뮬레이션(6만 판, 베이지안 리더): 기존 단서만 읽으면 약 62%, 발언까지 읽으면 약 65%로
// 승산이 조금만 오른다. 발언만 믿으면 블러프에 당한다.
const HINT_LINES: Record<Hand, string[]> = {
  scissors: [
    "날카롭게 보고 있어요. 어설픈 말은 바로 잘라낼 거예요.",
    "결정할 땐 딱 잘라 말하는 편이에요. 지금도 그래요.",
    "섬세하게, 하지만 예리하게 판단하고 있어요.",
  ],
  rock: [
    "마음 단단히 먹고 왔어요. 쉽게 흔들리진 않아요.",
    "한번 정하면 묵직하게 밀고 가는 편이에요.",
    "속으로는 이미 단단히 굳힌 게 하나 있어요.",
  ],
  paper: [
    "마음은 활짝 열 준비가 돼 있어요. 어떻게 다가올래요?",
    "부드럽게 감싸주는 말에 약한 편이긴 해요.",
    "솔직하게 다 펼쳐놓고 이야기하는 게 좋아요.",
  ],
};
const NEUTRAL_LINES: Record<string, string[]> = {
  "열정형": ["심장이 두근거려요. 이런 얘기, 오랜만이에요!", "저도 모르게 주먹에 힘이 들어가네요. 흥분했나 봐요."],
  "차분형": ["천천히 생각 중이에요. 급하게 정하진 않을래요.", "조건을 하나하나 따져보고 있어요."],
  "솔직형": ["포장 말고, 진심만 말해줘요. 그게 통해요.", "저는 표정에 다 드러나는 편이에요. 아마도요."],
  "몽상형": ["무대 조명 아래 선 제 모습이 자꾸 떠올라요.", "이 대화, 왠지 노래 가사 같네요."],
  "다정형": ["같이 연습할 친구들 생각하면 마음이 놓여요.", "혼자보다 함께가 좋아요. 그건 확실해요."],
  "승부욕형": ["저, 지는 거 진짜 싫어해요. 각오하세요.", "이길 수 있다는 확신이 들면 바로 달려들 거예요."],
};
const REACTION_LINES: Record<RpsResult, string[]> = {
  win: ["방금 말은 좀 꽂혔어요. 인정할게요.", "그렇게 나오면… 저도 진지해져요."],
  draw: ["아직 저울질 중이에요. 한 방이 부족해요.", "나쁘진 않은데, 확신은 아직이에요."],
  lose: ["방금 건 좀 아쉬웠어요. 만회해봐요.", "음, 그 말은 제 취향이 아니었어요."],
};
function rollHintLine(c: Candidate, nextThrow: Hand, lastResult?: RpsResult): string {
  const roll = Math.random();
  if (roll < 0.25) return pick(HINT_LINES[nextThrow]); // 진실: 다음 수 은유
  if (roll < 0.45) return pick(HINT_LINES[pick(HANDS.filter((h) => h.key !== nextThrow)).key]); // 블러프
  if (lastResult && Math.random() < 0.45) return pick(REACTION_LINES[lastResult]);
  return pick(NEUTRAL_LINES[c.personality] ?? ["조금만 더 설득해봐요. 듣고 있어요."]);
}


// ---------- 증분 1: 퀘스트/목표/수집 헬퍼 ----------
const STAT_LABEL: Record<string, string> = { vocal: "보컬", dance: "춤", charm: "매력" };
const dailyOf = (g: GameState): DailyStats =>
  g.daily.day === g.day ? g.daily : { day: g.day, cafe: 0, photo: 0, scout: 0, mini: 0, shop: 0 };
const bumpDaily = (g: GameState, key: keyof Omit<DailyStats, "day">): DailyStats => {
  const d = dailyOf(g);
  return { ...d, [key]: d[key] + 1 };
};
const bumpCounter = (g: GameState, key: string, amount = 1): Record<string, number> => ({
  ...g.counters, [key]: (g.counters[key] ?? 0) + amount,
});
function metricValue(g: GameState, metric: string, memberId = "", stat = ""): number {
  const daily = dailyOf(g);
  switch (metric) {
    case "cafe": return g.counters.cafe ?? 0;
    case "photo": return g.counters.photo ?? 0;
    case "shop": return g.counters.shop ?? 0;
    case "scout": return g.scoutCount;
    case "fanmeet": return g.fanMeetings;
    case "mini_rhythm": return g.counters.mini_rhythm ?? 0;
    case "member_stat": {
      const m = g.members.find((x) => x.id === memberId);
      return m ? (stat === "vocal" ? m.vocal : stat === "dance" ? m.dance : m.charm) : 0;
    }
    case "daily_mini": return daily.mini;
    case "daily_cafe": return daily.cafe;
    case "daily_photo": return daily.photo;
    case "daily_scout": return daily.scout;
    case "members": return g.members.length;
    case "debuted": return g.debuted ? 1 : 0;
    case "albums": return g.albums.length;
    case "fame": return Math.floor(g.fame);
    case "fandom": return Math.floor(g.fandom);
    case "money": return Math.floor(g.money);
    case "quests_done": return g.completedQuests.length;
    case "cards": return PHOTOCARDS.filter((c) => (g.photocards[c.id] ?? 0) > 0).length;
    case "endings": return g.endingsSeen.length;
    case "chart_wins": return g.chartHistory.filter((c) => c.rank === 1).length;
    case "chart_best": return g.chartHistory.length === 0 ? 0 : 5 - Math.min(...g.chartHistory.map((c) => c.rank));
    case "fansigns": return g.fansignCount;
    case "merch_sold": return g.counters.merch_sold ?? 0;
    case "stories": return g.members.reduce((sum, m) => sum + m.storyStage, 0);
    default: return g.counters[metric] ?? 0;
  }
}
const rewardTextOf = (money: number, fame: number, fandom: number) =>
  [`${money}만원`, fame ? `인지도 +${fame}` : "", fandom ? `팬덤 +${fandom}` : ""].filter(Boolean).join(" · ");
function lowestStat(m: Member): "vocal" | "dance" | "charm" {
  if (m.vocal <= m.dance && m.vocal <= m.charm) return "vocal";
  if (m.dance <= m.charm) return "dance";
  return "charm";
}
function questOffers(g: GameState): QuestOffer[] {
  const activeIds = new Set(g.quests.map((q) => q.defId));
  const offers: QuestOffer[] = QUEST_DEFS
    .filter((d) => !g.completedQuests.includes(d.id) && !activeIds.has(d.id))
    .map((d) => ({
      id: d.id, title: d.title, giver: d.giver, category: d.category, desc: d.desc,
      target: d.target, rewardText: rewardTextOf(d.rewardMoney, d.rewardFame, d.rewardFandom),
      zoneId: d.zoneId, hint: d.hint,
    }));
  for (const m of g.members) {
    const defId = `member_${m.id}`;
    if (g.completedQuests.includes(defId) || activeIds.has(defId)) continue;
    const stat = lowestStat(m);
    offers.push({
      id: defId, title: `${m.name}의 성장 약속`, giver: `${m.name} (멤버)`, category: "멤버 개인",
      desc: `${m.name}의 ${STAT_LABEL[stat]} 능력치를 5 올려주세요. 스케줄 연습과 미니게임이 도움이 돼요.`,
      target: 5, rewardText: "40만원 · 충성도 +8", zoneId: "practice",
      hint: `현재 ${STAT_LABEL[stat]} ${Math.floor(m[stat])}`,
    });
  }
  return offers;
}
function makeQuest(g: GameState, offerId: string): QuestInstance | null {
  const def = QUEST_DEFS.find((d) => d.id === offerId);
  if (def) {
    return {
      id: uid(), defId: def.id, title: def.title, giver: def.giver, category: def.category,
      desc: def.desc, metric: def.metric, target: def.target,
      baseline: metricValue(g, def.metric),
      rewardMoney: def.rewardMoney, rewardFame: def.rewardFame, rewardFandom: def.rewardFandom,
      memberId: "", stat: "", zoneId: def.zoneId, acceptedDay: g.day,
    };
  }
  if (offerId.startsWith("member_")) {
    const member = g.members.find((m) => `member_${m.id}` === offerId);
    if (!member) return null;
    const stat = lowestStat(member);
    return {
      id: uid(), defId: offerId, title: `${member.name}의 성장 약속`, giver: `${member.name} (멤버)`,
      category: "멤버 개인",
      desc: `${member.name}의 ${STAT_LABEL[stat]} 능력치를 5 올려주세요.`,
      metric: "member_stat", target: 5,
      baseline: metricValue(g, "member_stat", member.id, stat),
      rewardMoney: 40, rewardFame: 0, rewardFandom: 0,
      memberId: member.id, stat, zoneId: "practice", acceptedDay: g.day,
    };
  }
  return null;
}
const questProgress = (g: GameState, q: QuestInstance): number =>
  Math.max(0, Math.round((metricValue(g, q.metric, q.memberId, q.stat) - q.baseline) * 10) / 10);
const activeQuestViews = (g: GameState): ActiveQuestView[] =>
  g.quests.map((quest) => {
    const progress = questProgress(g, quest);
    return { quest, progress, done: progress >= quest.target };
  });
function goalViews(g: GameState): GoalView[] {
  return GOAL_DEFS.map((def) => {
    const periodKey = def.period === "daily" ? `day-${g.day}` : "once";
    const claimed = g.goalClaims[def.id] === periodKey;
    const current = metricValue(g, def.metric);
    return {
      id: def.id, tier: def.tier, label: def.label, desc: def.desc,
      current, target: def.target,
      rewardText: rewardTextOf(def.rewardMoney, def.rewardFame, def.rewardFandom),
      claimed, canClaim: !claimed && current >= def.target,
    };
  });
}
function grantPhotocard(g: GameState, preferredId = ""): { photocards: Record<string, number>; cardLabel: string } {
  let card = PHOTOCARDS.find((c) => c.id === preferredId);
  if (!card || Math.random() < 0.45) {
    const roll = Math.random();
    const rarity = roll < 0.12 ? "홀로" : roll < 0.42 ? "레어" : "일반";
    const pool = PHOTOCARDS.filter((c) => c.rarity === rarity);
    card = pool[Math.floor(Math.random() * pool.length)] ?? PHOTOCARDS[0]!;
  }
  return {
    photocards: { ...g.photocards, [card.id]: (g.photocards[card.id] ?? 0) + 1 },
    cardLabel: card.label,
  };
}

// ---------- day advance ----------
interface AdvanceResult {
  state: GameState; bill: GameState["bills"][number] | null; summary: string;
  event: GameEvent | null; charts: ChartResult[];
}
function advanceDays(input: GameState, days: number): AdvanceResult {
  let g: GameState = {
    ...input,
    members: input.members.map((m) => ({ ...m })),
    albums: [...input.albums], history: [...input.history], bills: [...input.bills], log: [...input.log],
    offers: [...input.offers],
  };
  let bill: AdvanceResult["bill"] = null;
  let earned = 0;
  let merchEarned = 0;
  let chartEarned = 0;
  const charts: ChartResult[] = [];
  const events: string[] = [];
  const synergyBonus = Math.min(0.3, synergyList(g.members).length * 0.05);

  for (let step = 0; step < days && !g.gameOver; step++) {
    const promoMembers: Member[] = [];
    for (const m of g.members) {
      if (m.fatigue >= 100) {
        // 강제 휴식 + 밤 숙소 취침 회복
        m.fatigue = clamp(m.fatigue - 50 - SLEEP_RECOVERY, 0, 100);
        events.push(`${m.name}은(는) 피로가 쌓여 강제 휴식했어요.`);
        continue;
      }
      const eff = (m.fatigue >= 80 ? 0.5 : 1) * (1 + g.staff.trainer * 0.12 + synergyBonus);
      const fatigueGain = Math.max(10, 30 - g.staff.manager * 4 - g.facilities.dorm * 3);
      // 연습생 때는 능력치가 확 오르고, 데뷔 후에는 미미하게 오른다 (건물 환경 보너스 포함)
      const practiceMult = (g.debuted ? DEBUTED_PRACTICE_MULT : TRAINEE_PRACTICE_MULT) * buildingOf(g).practiceMult;
      const affectionMult = 1 + m.affection / 500; // 호감도가 높으면 연습 효율 최대 +20%
      const gain = (facility = 0) => Math.round(rand(2, 4) * m.potential * eff * practiceMult * affectionMult * (1 + facility * 0.1) * 10) / 10;
      switch (m.schedule) {
        case "vocal": m.vocal = clamp(m.vocal + gain(g.facilities.studio), 0, 150); m.fatigue = clamp(m.fatigue + fatigueGain, 0, 100); break;
        case "dance": m.dance = clamp(m.dance + gain(g.facilities.practice), 0, 150); m.fatigue = clamp(m.fatigue + fatigueGain, 0, 100); break;
        case "charm": m.charm = clamp(m.charm + gain() * 0.85, 0, 150); m.fatigue = clamp(m.fatigue + Math.max(8, fatigueGain - 10), 0, 100); break;
        case "rest":
          m.fatigue = clamp(m.fatigue - (45 + g.facilities.dorm * 12), 0, 100);
          m.loyalty = clamp(m.loyalty + g.facilities.dorm * 0.4, 0, 100);
          break;
        case "promo": m.fatigue = clamp(m.fatigue + Math.max(8, fatigueGain - 10), 0, 100); promoMembers.push(m); break;
      }
      // 밤에는 숙소에서 자고 일어나 피로가 조금 회복된다 (스케줄과 별개, 숙소 시설 보너스)
      m.fatigue = clamp(m.fatigue - SLEEP_RECOVERY - g.facilities.dorm * 3, 0, 100);
      // 호감도가 깊은 멤버는 충성도가 조금씩 오른다
      if (m.affection >= 70) m.loyalty = clamp(m.loyalty + 0.3, 0, 100);
    }

    // 인지도 & idle 수익
    const alb = latestAlbum(g);
    let income = 0;
    const promoMult = 1 + g.staff.promo * 0.35 + (g.strategy === "broadcast" ? 0.4 : 0);
    if (g.debuted && alb) {
      const momentum = (alb.score - 55) * 0.04;
      const promoBoost = promoMembers.length * 0.35 * promoMult;
      const decay = (promoMembers.length === 0 ? 0.4 : 0.1) + g.fame * 0.006;
      g.fame = clamp(g.fame + momentum + promoBoost - decay, 0, 3000);
      income = dailyIncome(g);
    } else if (g.debuted) {
      g.fame = clamp(g.fame + promoMembers.length * 0.5 * promoMult - 0.5, 0, 3000);
      income = dailyIncome(g);
    } else {
      g.fame = clamp(g.fame + promoMembers.length * 0.25 * promoMult, 0, 3000);
    }
    // 개인 팬덤지수 성장 (데뷔 후에만): 홍보 스케줄 멤버 본인 팬덤이 오르고, 마케팅 실장이 자동 홍보를 더한다
    if (g.debuted) {
      const promoGain = (g.strategy === "fandom" ? 1.3 : 0.8) * (1 + g.staff.promo * 0.3);
      for (const m of promoMembers) m.fandom = clamp(m.fandom + promoGain, 0, 100000);
      if (g.staff.promo > 0) {
        const auto = withFandomGain(g, g.staff.promo * 0.9);
        g.members = auto.members;
      }
      if (alb && alb.score >= 65) {
        const albumFan = withFandomGain(g, 0.8);
        g.members = albumFan.members;
      }
      if (promoMembers.length === 0 && g.staff.promo === 0) {
        const decayed = withFandomGain(g, -0.5);
        g.members = decayed.members;
      }
      // 매니저가 공연·방송 일정을 자동 관리해 출연료 보너스가 매일 들어온다
      if (g.staff.manager > 0) {
        income += Math.round(g.staff.manager * (2 + Math.sqrt(teamFandom(g)) * 0.35));
      }
    }
    g.weekPromoDays += promoMembers.length;
    // 굿즈샵 일일 판매: 재고가 있으면 팀 팬덤·인지도 비례 수요만큼 자동으로 팔린다
    if (g.debuted) {
      const sales = simulateMerchSales(g.merchStock, teamFandom(g), g.fame);
      if (sales.sold > 0) {
        g.merchStock = sales.stock;
        income += sales.revenue;
        merchEarned += sales.revenue;
        g.counters = { ...g.counters, merch_sold: (g.counters.merch_sold ?? 0) + sales.sold };
        const fanGain = withFandomGain(g, sales.sold * 0.15);
        g.members = fanGain.members;
      }
    }
    // CF 광고판: 걸려 있는 동안 모델 개인 팬덤이 매일 조금씩 오르고, 기간이 지나면 내려간다
    if (g.cfBillboard) {
      const model = g.members.find((m) => m.id === g.cfBillboard!.memberId);
      if (model) model.fandom = clamp(model.fandom + 0.4, 0, 100000);
    }
    g.fandom = teamFandom(g);
    g.rivalFame = clamp(g.rivalFame + rand(0.15, 0.75) + (g.day > 120 ? 0.35 : 0), 0, 3000);
    if (g.debuted && g.fame > g.rivalFame && !g.trophies.includes("라이벌 추월")) {
      g.trophies = [...g.trophies, "라이벌 추월"];
      events.push("라이벌 그룹 네온벨의 인지도를 추월했어요! 트로피 획득: 라이벌 추월");
    }
    if (income > 0) {
      g.money += income;
      g.totalEarned += income;
      earned += income;
    }
    g.history = [...g.history.slice(-119), { day: g.day, fame: Math.round(g.fame * 10) / 10, income }];

    g.day += 1;
    if (g.cfBillboard && g.day > g.cfBillboard.endDay) {
      events.push(`${g.cfBillboard.brand} CF 광고판이 기간 만료로 내려갔어요. (모델 ${g.cfBillboard.memberName})`);
      g.cfBillboard = null;
    }

    // CF/섭외 오퍼: 개인 팬덤이 높을수록 자주 들어오고, 마케팅 실장·건물이 확률을, 매니저가 단가를 올린다
    g.offers = g.offers.filter((o) => o.expiresDay >= g.day);
    if (g.debuted && !g.gameOver) {
      for (const m of g.members) {
        if (m.fandom < 12 || g.offers.length >= 6) continue;
        if (g.offers.some((o) => o.memberId === m.id)) continue;
        const chance = Math.min(0.25, (0.14 + m.fandom / 500) * (1 + g.staff.promo * 0.35) * buildingOf(g).offerMult);
        if (Math.random() < chance) {
          const def = pick(OFFER_KINDS);
          const reward = Math.round(def.base * (0.7 + Math.sqrt(m.fandom) / 16) * (1 + g.staff.manager * 0.2) * buildingOf(g).offerMult * rand(0.85, 1.3));
          g.offers = [...g.offers, {
            id: uid(), memberId: m.id, memberName: m.name,
            kind: def.kind, brand: pick(def.brands),
            reward, fameGain: Math.round(2 + Math.min(10, m.fandom / 80)), fandomGain: Math.round(3 + Math.min(12, m.fandom / 60)),
            fatigue: def.fatigue, createdDay: g.day, expiresDay: g.day + 5,
          }];
          events.push(`${m.name}에게 ${def.kind} 섭외가 들어왔어요! (보수 ${reward}만원, 섭외 오퍼 메뉴에서 확인)`);
        }
      }
    }

    // 라이벌 주간 차트 발표 (7일마다): 그 주 앨범/홍보/팬덤 증가량으로 순위 결정 + 보상
    if ((g.day - 1) % 7 === 0 && g.day > 1 && !g.gameOver) {
      const chart = settleChart({
        day: g.day, groupName: g.groupName, fame: g.fame, fandom: teamFandom(g),
        rivalFame: g.rivalFame, baseline: g.chartBaseline, albums: g.albums,
        weekStartDay: g.chartWeekStartDay, promoDays: g.weekPromoDays, debuted: g.debuted,
      });
      charts.push(chart);
      g.chartHistory = [...g.chartHistory.slice(-59), chart];
      if (g.debuted) {
        g.money += chart.rewardMoney;
        g.totalEarned += chart.rewardMoney;
        chartEarned += chart.rewardMoney;
        g.fame = clamp(g.fame + chart.rewardFame, 0, 3000);
        const fanGain = withFandomGain(g, chart.rewardFandom);
        g.members = fanGain.members;
        g.fandom = fanGain.fandom;
        events.push(`주간 차트 ${chart.week}주차 발표: ${g.groupName} ${chart.rank}위 (${chart.score}점) · 보상 ${chart.rewardMoney}만원 · 인지도 +${chart.rewardFame} · 팬덤 +${chart.rewardFandom}`);
        if (chart.rank === 1 && !g.trophies.includes("주간 차트 1위")) {
          g.trophies = [...g.trophies, "주간 차트 1위"];
          events.push("트로피 획득: 주간 차트 1위");
        }
      } else {
        events.push(`주간 차트 ${chart.week}주차 발표: 라이벌 그룹들이 차트를 차지했어요. 데뷔하면 우리도 순위에 오를 수 있어요.`);
      }
      g.chartWeekStartDay = g.day;
      g.chartBaseline = { fame: g.fame, fandom: teamFandom(g), albums: g.albums.length };
      g.weekPromoDays = 0;
    }

    // 월 납부 (30일마다)
    if ((g.day - 1) % 30 === 0 && g.day > 1) {
      const mb = monthlyBill(g);
      g.money -= mb.total;
      bill = { day: g.day, rent: mb.rent, living: mb.living, total: mb.total };
      g.bills = [...g.bills.slice(-23), bill];
      events.push(`${dateLabel(g.day)} 월 납부: 임대료·공과금·인건비 ${mb.rent}만원 + 생활비 ${mb.living}만원 = ${mb.total}만원`);
      if (g.money < 0) {
        g.gameOver = true;
        events.push("자산이 마이너스가 되어 기획사가 문을 닫았어요…");
      }
    }

    // 나이 증가 (프로토타입 가속: 6개월마다 +1세) & 하락
    if ((g.day - 1) % AGE_UP_DAYS === 0 && g.day > 1) {
      for (const m of g.members) {
        m.age += 1;
        if (m.age >= DECLINE_AGE) {
          const charmDrop = m.age >= 30 ? 4 : 2;
          const danceDrop = m.age >= 30 ? 3 : 1;
          m.charm = clamp(m.charm - charmDrop, 5, 150);
          m.dance = clamp(m.dance - danceDrop, 5, 150);
          events.push(`${m.name} ${m.age}세 — 나이 영향으로 매력 -${charmDrop}, 춤 -${danceDrop} (보컬은 유지)`);
        }
      }
      events.push("멤버들의 나이가 1살씩 올랐어요. (프로토타입 가속: 6개월 = 1년)");
    }
  }

  const summaryParts: string[] = [];
  if (earned > 0) summaryParts.push(`수익 +${fmtMoney(earned)}`);
  if (merchEarned > 0) summaryParts.push(`굿즈 판매 ${fmtMoney(merchEarned)} 포함`);
  if (chartEarned > 0) summaryParts.push(`차트 보상 +${fmtMoney(chartEarned)}`);
  if (bill) summaryParts.push(`월 납부 -${fmtMoney(bill.total)}`);
  const summary = summaryParts.length > 0 ? summaryParts.join(" · ") : `${days}일이 지났어요`;
  g.log = [...events.reverse(), ...g.log].slice(0, 40);
  // 돌발/고민/기회 이벤트 (하루 진행 시 확률, 7일 진행 시 더 높게)
  let event: GameEvent | null = null;
  if (!g.gameOver && g.members.length > 0 && Math.random() < (days >= 7 ? 0.75 : 0.3)) {
    event = EVENTS[Math.floor(Math.random() * EVENTS.length)] ?? null;
  }
  return { state: g, bill, summary, event, charts };
}

// ---------- sound ----------
let audioCtx: AudioContext | null = null;
function tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slideTo?: number) {
  try {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const t0 = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch { /* sound optional */ }
}
const sfx = {
  pop: () => tone(620, 0.13, "sine", 0.14, 0, 920),
  good: () => { tone(659, 0.15, "sine", 0.16); tone(880, 0.2, "sine", 0.16, 0.09); },
  bad: () => tone(330, 0.25, "sine", 0.14, 0, 220),
  scout: () => { tone(523, 0.12, "triangle", 0.14); tone(784, 0.16, "triangle", 0.14, 0.09); },
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, "triangle", 0.17, i * 0.13)),
  coin: () => tone(1320, 0.1, "square", 0.045, 0, 1760),
  day: () => tone(440, 0.14, "triangle", 0.12, 0, 554),
  // 잠재력 공개 연출: 봉인(두구두구) → 랭크별 팡파레
  drumroll: () => { for (let i = 0; i < 14; i++) tone(150 + i * 9, 0.07, "triangle", 0.13, i * 0.075); },
  revealS: () => {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.42, "triangle", 0.18, i * 0.12));
    [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.5, "sine", 0.12, 0.72 + i * 0.11));
    for (let i = 0; i < 8; i++) tone(1568 + (i % 3) * 260, 0.09, "square", 0.035, 0.5 + i * 0.09);
  },
  revealA: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.36, "triangle", 0.17, i * 0.12)),
  revealB: () => [523, 659, 880].forEach((f, i) => tone(f, 0.3, "triangle", 0.15, i * 0.12)),
  revealC: () => { tone(659, 0.24, "sine", 0.14); tone(784, 0.34, "sine", 0.14, 0.14); },
};

// ---------- small components ----------
function StatBar({ label, value, color, icon: Icon }: { label: string; value: number; color: string; icon: LucideIcon }) {
  return (
    <div className="flex items-center gap-1.5">
      <Icon size={13} style={{ color }} aria-hidden />
      <span className="w-8 text-[11px] font-bold text-[#8a7a88]">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#f6e8dd]">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${clamp(value, 0, 100)}%`, background: color }} />
      </div>
      <span className="w-7 text-right font-display text-[13px]" style={{ color }}>{Math.floor(value)}</span>
    </div>
  );
}

function FameChart({ history }: { history: GameState["history"] }) {
  const data = history.slice(-45);
  const W = 340, H = 150, PAD = 8;
  const maxFame = Math.max(10, ...data.map((d) => d.fame));
  const maxIncome = Math.max(5, ...data.map((d) => d.income));
  const x = (i: number) => PAD + (data.length <= 1 ? W / 2 : (i / (data.length - 1)) * (W - PAD * 2));
  const yFame = (v: number) => H - 18 - (v / maxFame) * (H - 36);
  const yIncome = (v: number) => H - 18 - (v / maxIncome) * (H - 36);
  const fameLine = data.map((d, i) => `${x(i)},${yFame(d.fame)}`).join(" ");
  const incomeLine = data.map((d, i) => `${x(i)},${yIncome(d.income)}`).join(" ");
  const last = data[data.length - 1];
  const first = data[0];
  const trend = last && first ? last.fame - first.fame : 0;
  return (
    <div>
      <div className="mb-1 flex items-center gap-3 text-[12px] font-bold">
        <span className="flex items-center gap-1 text-[#ff5a76]"><span className="inline-block h-1 w-4 rounded bg-[#ff5a76]" /> 인지도 {last ? Math.floor(last.fame) : 0}</span>
        <span className="flex items-center gap-1 text-[#2bb3a3]"><span className="inline-block h-1 w-4 rounded bg-[#2bb3a3]" /> 일일 수익 {last ? fmtMoney(last.income) : "0만원"}</span>
        <span className={`ml-auto flex items-center gap-0.5 ${trend >= 0 ? "text-[#2bb3a3]" : "text-[#e5484d]"}`}>
          {trend >= 0 ? <TrendingUp size={14} aria-hidden /> : <TrendingDown size={14} aria-hidden />}
          {trend >= 0 ? "상승세" : "하락세"}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-2xl bg-[#fffaf3]" role="img" aria-label={`인지도 그래프, 현재 인지도 ${last ? Math.floor(last.fame) : 0}, 일일 수익 ${last ? last.income : 0}만원`}>
        {[0.25, 0.5, 0.75].map((r) => (
          <line key={r} x1={PAD} x2={W - PAD} y1={H - 18 - r * (H - 36)} y2={H - 18 - r * (H - 36)} stroke="#f0ddcf" strokeDasharray="3 4" />
        ))}
        <polyline points={incomeLine} fill="none" stroke="#2bb3a3" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" opacity="0.85" />
        <polyline points={fameLine} fill="none" stroke="#ff5a76" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {last && <circle cx={x(data.length - 1)} cy={yFame(last.fame)} r="4.5" fill="#ff5a76" stroke="#fff" strokeWidth="2" />}
        {last && <circle cx={x(data.length - 1)} cy={yIncome(last.income)} r="4" fill="#2bb3a3" stroke="#fff" strokeWidth="2" />}
        <text x={PAD} y={H - 4} fontSize="10" fill="#8a7a88">{first ? dateLabel(first.day) : ""}</text>
        <text x={W - PAD} y={H - 4} fontSize="10" fill="#8a7a88" textAnchor="end">{last ? dateLabel(last.day) : ""}</text>
        <text x={PAD} y={12} fontSize="10" fill="#c9a68f">최고 인지도 {Math.floor(maxFame)} · 최고 수익 {fmtMoney(maxIncome)}/일</text>
      </svg>
    </div>
  );
}

// ---------- app: 3D 맵 탐험 + 패널 UI ----------
type Panel = "desk" | "schedule" | "stage" | "candidate" | "negotiation" | "story" | "minigame" | "map" | "collection" | "company" | "quest" | "goals" | "decorate" | "fun" | "offers" | "fandom" | "broadcast" | null;
type MiniKind = "rhythm" | "vocal" | "fan" | "memory";
type Weather = "sunny" | "cloudy" | "rain" | "snow";

const MEMBER_LINES: Record<Schedule, string> = {
  vocal: "대표님! 오늘 고음 파트 연습 중이에요. 들어보실래요?",
  dance: "대표님, 안무 어때요? 거울 보면서 계속 맞추고 있어요!",
  charm: "대표님! 오늘 스타일링 어때요? 팬들이 좋아할까요?",
  rest: "대표님… 잠깐만 쉬고 바로 연습할게요. 충전 중이에요.",
  promo: "대표님! 지나가는 분들께 전단지 나눠드리고 있어요!",
};

export function App() {
  const loaded = useQuery({ queryKey: ["game-state"], queryFn: () => api.getState({}) });
  const [game, setGame] = useState<GameState | null>(null);
  const [hasSave, setHasSave] = useState(false);
  const [started, setStarted] = useState(false);
  // 게임 시작 시 인트로 CF 영상 먼저 (설정: 매번/첫 실행만/보지 않기, 기본 매번)
  const [screen, setScreen] = useState<"cf" | "title" | "intro" | "settings" | null>(
    () => (shouldShowIntroVideo() ? "cf" : "title"),
  );
  const [introVideoPref, setIntroVideoPref] = useState<IntroVideoPref>(() => loadIntroVideoPref());
  const [bgmOn, setBgmOn] = useState<boolean>(() => loadBgmOn());
  const [introStep, setIntroStep] = useState(0);
  const [confirmNewStart, setConfirmNewStart] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmScout, setConfirmScout] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [prompt, setPrompt] = useState<InteractPrompt | null>(null);
  const [performing, setPerforming] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<{ title: string; body: string; ok: boolean } | null>(null);
  // 합류 직후 잠재력 공개 연출씬 (sealed: 봉인/측정 중 → open: 랭크 공개)
  const [reveal, setReveal] = useState<{ member: Member; stage: "sealed" | "open" } | null>(null);
  const [billNotice, setBillNotice] = useState<GameState["bills"][number] | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [groupDraft, setGroupDraft] = useState("");
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [storyScene, setStoryScene] = useState<{ chapter: StoryChapter; line: number } | null>(null);
  const [eventModal, setEventModal] = useState<GameEvent | null>(null);
  const [miniGame, setMiniGame] = useState<MiniKind | null>(null);
  const [miniMemberId, setMiniMemberId] = useState<string>("");
  const [audition, setAudition] = useState<Candidate[] | null>(null);
  const [npcTalk, setNpcTalk] = useState<(typeof NPC_DEFS)[number] | null>(null);
  const [endingModal, setEndingModal] = useState<string | null>(null);
  const [teleport, setTeleport] = useState<{ x: number; z: number; nonce: number } | null>(null);
  const [playerPos, setPlayerPos] = useState({ x: 0, z: 2.7 });
  const [timePhase, setTimePhase] = useState(0.36);
  const [weather, setWeather] = useState<Weather>("sunny");
  const [negDuel, setNegDuel] = useState<NegDuel | null>(null); // 가위바위보 대결 연출 (결과 적용 전)
  const negDuelTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(negDuelTimer.current), []);
  const [funTab, setFunTab] = useState<FunTab>("game");
  const [memberStoryId, setMemberStoryId] = useState<string | null>(null);
  const [chartNotice, setChartNotice] = useState<ChartResult | null>(null);
  // 방송·CF·투어 모달 상태
  const [talkShowMemberId, setTalkShowMemberId] = useState<string | null>(null);
  const [cfShootOfferId, setCfShootOfferId] = useState<string | null>(null);
  const [tourPending, setTourPending] = useState<TourRegionId | null>(null);
  const [funNonce, setFunNonce] = useState(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const teleportSeq = useRef(0);
  const performTimer = useRef<number | undefined>(undefined);
  const lastSaveRef = useRef(0);
  const joystickRef = useRef({ x: 0, y: 0 });
  const joyPointer = useRef<number | null>(null);
  // 시간 사이클: phaseRef가 시간의 단일 기준, 밤→아침 전환 감지에 쓴다
  const phaseRef = useRef(0.36);
  const startedRef = useRef(false);
  const pausedRef = useRef(false);
  const pendingDawnRef = useRef(false); // 패널/모달이 열려 있을 때 맞은 아침은 닫힌 뒤 하루 진행
  const advanceRef = useRef<(days: number, dawn: boolean) => void>(() => {});

  const save = useMutation({ mutationFn: (state: GameState) => api.saveState({ state }), onError: () => {} });
  const saveRef = useRef(save.mutate);
  saveRef.current = save.mutate;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    if (game || loaded.isPending) return;
    const saved = loaded.data?.state ?? null;
    const initial = migrateState(saved);
    setGame(initial);
    setGroupDraft(initial.groupName);
    setMiniMemberId(initial.members[0]?.id ?? "");
    // 타이틀 메뉴에서 이어하기/새 게임을 고른다
    setHasSave(saved !== null);
  }, [loaded.isPending, loaded.data, game]);

  // 낮/밤 사이클 (실시간으로 천천히 흐름, 한 바퀴 ≈ 4.8분 = 게임 하루)
  // 밤에서 아침(WAKE_PHASE)으로 넘어가는 순간 하루가 진행된다.
  useEffect(() => {
    const id = window.setInterval(() => {
      const prev = phaseRef.current;
      const next = (prev + 0.0035) % 1;
      phaseRef.current = next;
      setTimePhase(next);
      if (!startedRef.current) return;
      if (prev < WAKE_PHASE && next >= WAKE_PHASE) {
        // 새벽 → 아침: 하루 진행 (패널이 열려 있으면 닫힌 뒤로 미룬다)
        if (pausedRef.current) pendingDawnRef.current = true;
        else advanceRef.current(1, true);
      } else if (prev < NIGHT_START && next >= NIGHT_START && !pausedRef.current) {
        showToast("밤이 됐어요. 멤버들이 숙소로 돌아가 자요");
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [showToast]);

  // 패널/모달이 닫히면 미뤄둔 아침 하루 진행을 처리한다
  useEffect(() => {
    if (!pendingDawnRef.current || !started) return;
    if (game?.gameOver) { pendingDawnRef.current = false; return; }
    // paused는 아래 렌더 계산값이라 ref로 확인한다
    if (pausedRef.current) return;
    pendingDawnRef.current = false;
    advanceRef.current(1, true);
  });

  useEffect(() => {
    // 시작 선택 전에는 세이브를 건드리지 않는다
    if (!game || !started) return;
    const now = Date.now();
    if (now - lastSaveRef.current > 1200) {
      lastSaveRef.current = now;
      saveRef.current(game);
    } else {
      const id = window.setTimeout(() => {
        lastSaveRef.current = Date.now();
        saveRef.current(game);
      }, 1300);
      return () => window.clearTimeout(id);
    }
  }, [game, started]);

  const sound = useCallback((fn: () => void) => {
    if (game && !game.muted) fn();
  }, [game]);

  const startPerformance = useCallback((seconds: number) => {
    setPerforming(true);
    window.clearTimeout(performTimer.current);
    performTimer.current = window.setTimeout(() => setPerforming(false), seconds * 1000);
  }, []);
  const stopPerformance = useCallback(() => {
    window.clearTimeout(performTimer.current);
    setPerforming(false);
  }, []);

  // 상황별 BGM (WebAudio 합성 루프): 인트로 영상 중 정지, 타이틀/월드/무대 전환.
  // 자동재생 정책: 첫 탭/클릭 전에는 재생을 시도하지 않는다.
  useEffect(() => {
    const unlock = () => bgm.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  const bgmScene: BgmScene | null =
    screen === "cf" ? null : performing ? "stage" : started ? "world" : "title";
  useEffect(() => {
    bgm.setScene(bgmScene, !bgmOn || (game?.muted ?? false));
  }, [bgmScene, bgmOn, game?.muted]);

  const nextBillTotal = useMemo(() => (game ? monthlyBill(game).total : 0), [game]);

  // 인트로 CF는 세이브 로딩을 기다리지 않고 바로 재생, 끝나면 타이틀 메뉴로
  if (screen === "cf") {
    return (
      <OneScreen>
        <IntroVideoScreen onDone={() => setScreen("title")} />
      </OneScreen>
    );
  }

  if (!game) {
    return (
      <OneScreen>
        <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#fff6ec]">
          <Disc3 className="float-slow text-[#ff5a76]" size={54} aria-hidden />
          <p className="font-display text-lg text-[#8a7a88]">기획사 문 여는 중…</p>
        </div>
      </OneScreen>
    );
  }

  const alb = latestAlbum(game);
  const incomeToday = dailyIncome(game);
  const debutReady = game.members.length >= 2 && avgStat(game.members) >= DEBUT_AVG_STAT;
  const albumCooldown = game.lastAlbumDay > 0 && game.day - game.lastAlbumDay < 14;
  const paused = panel !== null || billNotice !== null || confirmReset || confirmScout !== null || game.gameOver || resultMsg !== null || reveal !== null || storyScene !== null || eventModal !== null || miniGame !== null || audition !== null || npcTalk !== null || endingModal !== null || memberStoryId !== null || chartNotice !== null || talkShowMemberId !== null || cfShootOfferId !== null || tourPending !== null;
  startedRef.current = started;
  pausedRef.current = paused;
  const night = isNightPhase(timePhase);
  const avg = avgStat(game.members);
  const albumWaitDays = albumCooldown ? 14 - (game.day - game.lastAlbumDay) : 0;
  // 목표 배너는 어느 구간에서도 끊기지 않는다 (성장 구간 포함)
  const objective: "candidate" | "scout" | "train" | "stage" | "grow" | "album" | null =
    performing ? null
    : game.candidate ? "candidate"
    : !game.debuted && game.members.length < 2 ? "scout"
    : !game.debuted && !debutReady ? "train"
    : !game.debuted ? "stage"
    : !alb ? "stage"
    : albumCooldown ? "grow"
    : "album";
  const objectiveText =
    performing ? `군무 공연 중! 팀 팬덤 ${Math.floor(teamFandom(game))} · 관객 ${audienceCountForFame(teamFandom(game))}명이 모였어요`
    : game.candidate ? `${game.candidate.name} 후보가 길거리에 있어요. 다가가서 말 걸어보세요`
    : objective === "scout" ? `멤버 ${game.members.length}/${MAX_MEMBERS}명 — 길거리 탐색으로 후보를 찾으세요 (데뷔는 2명부터)`
    : objective === "train" ? `데뷔 기준 평균 ${DEBUT_AVG_STAT}까지 ${(DEBUT_AVG_STAT - avg).toFixed(1)} 남았어요 (현재 ${avg.toFixed(1)}) — 스케줄로 연습시키세요`
    : objective === "stage" && !game.debuted ? `평균 ${avg.toFixed(1)} 달성! 무대에서 데뷔 쇼케이스를 여세요`
    : objective === "stage" ? "데뷔 완료! 무대에서 첫 앨범을 발매하세요"
    : objective === "grow" ? `앨범 「${alb?.title}」 활동 중 · 다음 앨범까지 ${albumWaitDays}일 — 홍보·미니게임으로 팬덤을 키우세요`
    : objective === "album" ? `새 앨범을 발매할 수 있어요 (지난 앨범 ${alb?.score}점)`
    : null;
  const questViewsNow = activeQuestViews(game);
  const trackedQuest = questViewsNow.find((v) => v.quest.id === game.trackedQuestId) ?? null;
  const claimableQuest = questViewsNow.find((v) => v.done) ?? null;
  const goalsNow = goalViews(game);
  const claimableGoal = goalsNow.find((g) => g.canClaim) ?? null;
  const nearestGoal = goalsNow.filter((g) => !g.claimed)
    .sort((a, b) => (b.current / b.target) - (a.current / a.target))[0] ?? null;
  const storyReadyMember = game.members.find((m) => storyAvailability(m, game).ready) ?? null;
  const objectiveSub = claimableQuest
    ? `퀘스트 완료! 「${claimableQuest.quest.title}」 보상을 받으세요`
    : storyReadyMember
      ? `${storyReadyMember.name} 개인 스토리 열림 · 이야기하기`
    : trackedQuest
      ? `추적 퀘스트 「${trackedQuest.quest.title}」 ${Math.min(trackedQuest.progress, trackedQuest.quest.target)}/${trackedQuest.quest.target}`
      : claimableGoal
        ? `${claimableGoal.tier} 목표 달성! 「${claimableGoal.label}」 보상 대기 중`
        : nearestGoal
          ? `${nearestGoal.tier} 목표 「${nearestGoal.label}」 ${Math.min(nearestGoal.current, nearestGoal.target)}/${nearestGoal.target}`
          : null;

  // ---------- actions ----------
  const scout = (districtId?: string, force = false) => {
    if (game.gameOver) return;
    const dist = DISTRICTS[districtId ?? game.district] ?? DISTRICTS.street!;
    if (game.members.length >= MAX_MEMBERS) { showToast(`멤버는 최대 ${MAX_MEMBERS}명까지예요`); return; }
    if (game.money < dist.cost) { showToast(`${dist.label} 탐색 비용 ${dist.cost}만원이 부족해요`); return; }
    // 후보가 기다리는 중이면 확인 없이 교체·차감하지 않는다
    if (game.candidate && !force) { setConfirmScout(dist.id); return; }
    setConfirmScout(null);
    const candidate = makeCandidate(new Set(game.members.map((m) => m.name)), dist.id);
    sound(sfx.scout);
    setResultMsg(null);
    setPanel(null);
    setTeleport({ x: dist.x, z: dist.z + 2.2, nonce: ++teleportSeq.current });
    setGame({
      ...game, money: game.money - dist.cost, candidate, negotiation: null, district: dist.id,
      scoutCount: game.scoutCount + 1,
      counters: bumpCounter(game, `scout_${dist.id}`), daily: bumpDaily(game, "scout"),
      log: [`${dist.label}에서 ${candidate.name}(${candidate.age}세 · ${genderLabel(candidate.look)} 후보)를 발견했어요. 잠재력은 영입 후 공개돼요.`, ...game.log].slice(0, 40),
    });
    showToast(`${dist.label}: ${candidate.name}(${candidate.age}세 · ${genderLabel(candidate.look)} 후보) 발견! 잠재력은 영입 후 공개`);
  };

  const startNegotiation = () => {
    if (!game.candidate) return;
    const c = game.candidate;
    sound(sfx.pop);
    setPanel("negotiation");
    const nextThrow = rollOpponentThrow(c);
    setGame({
      ...game,
      negotiation: {
        affection: 0, turn: 0, lastDelta: 0, history: [], streak: 0,
        nextThrow, tellHand: rollTellHand(nextThrow), hintLine: rollHintLine(c, nextThrow),
        message: c.age < 17
          ? `${PERSONALITIES[c.personality]!.intro} (어린 연습생이라 보호자와 함께 상담 중이에요)`
          : PERSONALITIES[c.personality]!.intro,
      },
    });
  };

  // 멘트 선택 = 가위바위보 한 판. 양쪽 손 대결 연출을 먼저 보여주고 결과를 적용한다.
  const chooseNegotiation = (choice: Choice) => {
    const c = game.candidate;
    const neg = game.negotiation;
    if (!c || !neg || negDuel) return;
    const opponent = neg.nextThrow ?? rollOpponentThrow(c);
    const result = rpsResult(choice.hand, opponent);
    const streak = neg.streak ?? 0;
    const delta = result === "win" ? NEG_WIN + Math.min(8, streak * 4)
      : result === "draw" ? NEG_DRAW : -NEG_LOSE;
    const affection = clamp(neg.affection + delta, 0, 100);
    const turn = neg.turn + 1;
    sound(sfx.pop);
    setNegDuel({ id: Date.now() * 10 + turn, player: choice.hand, opponent, result, delta });
    window.clearTimeout(negDuelTimer.current);
    negDuelTimer.current = window.setTimeout(() => {
      setNegDuel(null);
      if (result === "win") sound(sfx.good); else if (result === "lose") sound(sfx.bad);
      if (affection >= NEG_TARGET) {
        const member: Member = { ...c, fatigue: 0, schedule: "dance", joinedDay: game.day, loyalty: 55, fandom: 0, affection: 40, storyStage: 0, storyLastDay: 0 };
        sound(sfx.drumroll);
        setPanel(null);
        setGame({
          ...game, candidate: null, negotiation: null,
          members: [...game.members, member],
          log: [`${c.name}이(가) 합류했어요! (${c.age}세 · ${c.grade} · ${potentialLabel(c.potential)})`, ...game.log].slice(0, 40),
        });
        // 숨겨뒀던 잠재력을 랭크 연출씬으로 공개한다 (환영 공연은 연출을 닫은 뒤 시작)
        setReveal({ member, stage: "sealed" });
        return;
      }
      if (turn >= NEG_TURNS) {
        sound(sfx.bad);
        setPanel(null);
        setGame({
          ...game, candidate: null, negotiation: null,
          log: [`${c.name} 영입에 실패했어요. 후보가 떠났어요.`, ...game.log].slice(0, 40),
        });
        setResultMsg({
          title: "영입 실패…",
          body: `${c.name}의 마음이 열리지 않았어요 (영입 에너지 ${affection}/${NEG_TARGET}). 표정 단서와 성격 경향, 직전 패턴을 읽어 이기는 멘트를 골라보세요.`,
          ok: false,
        });
        return;
      }
      const reaction =
        result === "win"
          ? pick([
              "눈이 반짝여요! \"정말요? 그 말, 마음에 들어요.\" 몸을 기울이며 이야기에 빠져들어요.",
              "\"와… 제 마음을 정확히 아시네요!\" 영입 에너지가 확 올랐어요.",
              "표정이 확 밝아졌어요. 멘트가 제대로 꽂혔어요!",
            ])
          : result === "draw"
            ? pick([
                "\"음, 그렇군요.\" 반응은 나쁘지 않지만 아직 저울질 중이에요.",
                "고개를 끄덕여요. 관심은 있지만 확신은 아직이에요.",
              ])
            : pick([
                "흥미를 잃고 있어요… 시선이 멀어지고 대답이 짧아졌어요.",
                "표정이 굳었어요. \"그건 좀… 아닌 것 같아요.\" 흥미를 잃고 있어요.",
                "\"음… 생각해볼게요.\" 거리가 멀어졌어요. 흥미를 잃고 있어요.",
              ]);
      const nextThrow = rollOpponentThrow(c, { player: choice.hand, opponent, result });
      setGame({
        ...game,
        negotiation: {
          affection, turn, message: reaction, lastDelta: delta,
          history: [...(neg.history ?? []), opponent],
          lastPlayer: choice.hand, lastOpponent: opponent, lastResult: result,
          streak: result === "win" ? streak + 1 : 0,
          nextThrow, tellHand: rollTellHand(nextThrow), hintLine: rollHintLine(c, nextThrow, result),
        },
      });
    }, 1700);
  };

  const giveUpCandidate = () => {
    window.clearTimeout(negDuelTimer.current);
    setNegDuel(null);
    setGame({ ...game, candidate: null, negotiation: null });
    setPanel(null);
    setResultMsg(null);
  };

  const setSchedule = (memberId: string, schedule: Schedule) => {
    sound(sfx.pop);
    setGame({ ...game, members: game.members.map((m) => (m.id === memberId ? { ...m, schedule } : m)) });
  };

  // 하루 진행 공통 경로: 버튼(1일/7일)과 밤→아침 자동 진행이 모두 여기를 거친다.
  // 스케줄 효과·취침 회복·수익·납부·나이·이벤트·날씨가 일관되게 처리된다.
  const advanceGameDays = (days: number, dawn: boolean) => {
    if (game.gameOver) return;
    sound(sfx.day);
    const { state, bill, summary, event, charts } = advanceDays(game, days);
    setGame(state);
    const wRoll = Math.random();
    setWeather(wRoll < 0.55 ? "sunny" : wRoll < 0.75 ? "cloudy" : wRoll < 0.92 ? "rain" : "snow");
    if (bill && !state.gameOver) setBillNotice(bill);
    else if (!state.gameOver) {
      showToast(dawn
        ? `아침이 밝았어요! 멤버들이 일어나 활동을 시작해요 · ${dateLabel(state.day)} · ${summary}`
        : `${dateLabel(state.day)} · ${summary}`);
    }
    const latestChart = charts[charts.length - 1] ?? null;
    if (latestChart && state.debuted && !state.gameOver) {
      window.setTimeout(() => setChartNotice(latestChart), bill ? 900 : 350);
      if (latestChart.rank === 1) sound(sfx.fanfare);
    } else if (event && !state.gameOver) window.setTimeout(() => setEventModal(event), bill ? 900 : 350);
    if (state.gameOver) {
      sound(sfx.bad); stopPerformance();
      if (!state.endingsSeen.includes("bankrupt")) {
        setGame({ ...state, endingsSeen: [...state.endingsSeen, "bankrupt"], endingId: "bankrupt" });
      }
    }
  };
  advanceRef.current = advanceGameDays;

  const nextDay = (days: number) => {
    if (game.gameOver) return;
    // 버튼으로 넘긴 하루는 밤→아침 전환으로 다시 세지 않는다 (이중 진행 방지)
    pendingDawnRef.current = false;
    advanceGameDays(days, false);
    phaseRef.current = 0.34;
    setTimePhase(0.34);
  };

  // 지도 패널 시간 설정: 밤에서 아침/낮으로 바꾸면 하루가 지난 것으로 처리한다
  const setPhaseManually = (t: number) => {
    const prev = phaseRef.current;
    phaseRef.current = t;
    setTimePhase(t);
    if (!started || game.gameOver) return;
    if (isNightPhase(prev) && t >= WAKE_PHASE && t < 0.68) {
      pendingDawnRef.current = false;
      setPanel(null); // 아침 장면(기상·날짜 진행)을 바로 보여준다
      advanceGameDays(1, true);
    } else if (!isNightPhase(prev) && isNightPhase(t)) {
      setPanel(null); // 멤버들이 숙소로 돌아가는 모습을 바로 보여준다
      showToast("밤이 됐어요. 멤버들이 숙소로 돌아가 자요");
    }
  };

  const applyEffect = (base: GameState, effect: StoryEffect): GameState => {
    const withFan = withFandomGain(base, effect.fandom ?? 0);
    return {
      ...base,
      money: base.money + (effect.money ?? 0),
      fame: clamp(base.fame + (effect.fame ?? 0), 0, 3000),
      fandom: withFan.fandom,
      flags: effect.flag && !base.flags.includes(effect.flag) ? [...base.flags, effect.flag] : base.flags,
      members: withFan.members.map((m) => ({ ...m, loyalty: clamp(m.loyalty + (effect.loyalty ?? 0), 0, 100) })),
    };
  };

  const debut = () => {
    if (!debutReady || game.debuted) return;
    if (game.money < DEBUT_COST) { showToast(`데뷔 쇼케이스 비용 ${DEBUT_COST}만원이 필요해요`); return; }
    const name = groupDraft.trim().slice(0, 16) || game.groupName;
    sound(sfx.fanfare);
    setPanel(null);
    // 데뷔 순간부터 개인 팬덤지수가 쌓이기 시작한다 (쇼케이스 첫 팬)
    const seedMembers = game.members.map((m) => ({ ...m, fandom: 6 + m.charm * 0.08 }));
    setGame({
      ...game, debuted: true, groupName: name, money: game.money - DEBUT_COST,
      members: seedMembers,
      fandom: seedMembers.reduce((sum, m) => sum + m.fandom, 0),
      fame: clamp(game.fame + 18, 0, 2000),
      history: [...game.history.slice(-119), { day: game.day, fame: Math.round(clamp(game.fame + 18, 0, 2000) * 10) / 10, income: 2 }],
      log: [`${name} 데뷔! 이제부터 멤버 개인 팬덤지수가 쌓이고, 합산이 팀 팬덤지수가 돼요. 앨범과 홍보로 팬덤을 키워 CF 섭외를 받으세요!`, ...game.log].slice(0, 40),
    });
    showToast(`${name} 데뷔! 이제 팬덤지수가 쌓여요. 앨범을 발매하세요`);
    startPerformance(16);
  };

  const releaseAlbum = (conceptKey: string, customTitle: string, mix: GenreMix) => {
    const concept = ALBUM_CONCEPTS.find((c) => c.key === conceptKey)!;
    if (game.money < concept.cost) { showToast(`앨범 제작비 ${concept.cost}만원이 부족해요`); return; }
    if (albumCooldown) { showToast(`다음 앨범은 ${14 - (game.day - game.lastAlbumDay)}일 뒤에 발매할 수 있어요`); return; }
    const avg = (k: "vocal" | "dance" | "charm") =>
      game.members.reduce((sum, m) => sum + m[k], 0) / Math.max(1, game.members.length);
    const weighted = avg("vocal") * concept.w.vocal + avg("dance") * concept.w.dance + avg("charm") * concept.w.charm;
    const synergyScore = Math.min(8, synergyList(game.members).length * 2);
    const outfitBonus = outfitOf(game).fame + accessoryBonus(game.equippedAccessory);
    const statScore = Math.round(weighted * 0.65) + synergyScore + outfitBonus;
    // 곡 커스터마이징: 장르 믹스가 멤버 강점과 맞으면 보너스, 이번 주 트렌드 장르가 주력이면 추가 보너스,
    // 힙합 비중이 높을수록 곡 평가 변동폭이 커진다. 댄스는 인지도 반응, 발라드는 팬덤 반응을 키운다.
    const normalized = normalizeMix(mix);
    const bonus = genreBonus(mix, { vocal: avg("vocal"), dance: avg("dance"), charm: avg("charm") }, weighted, game.day);
    const hiphopSwing = Math.round(rand(-5, 7) * normalized.hiphop);
    const songScore = Math.max(5, randInt(concept.songMin, concept.songMax) + game.facilities.studio * 2
      + (game.strategy === "performance" ? 3 : 0) + bonus.total + hiphopSwing);
    const score = statScore + songScore;
    const review =
      score >= 80 ? "대박! 차트 상위권을 노리는 명반이라는 평가예요."
      : score >= 65 ? "좋은 앨범! 팬덤이 빠르게 커지고 있어요."
      : score >= 50 ? "무난한 앨범. 홍보를 꾸준히 해야 인지도가 유지돼요."
      : "아쉬운 평가… 홍보 없이는 인지도가 빠르게 떨어져요.";
    const title = customTitle.trim().slice(0, 20) || ALBUM_TITLES[game.albums.length % ALBUM_TITLES.length]!;
    const mixLabel = GENRES.map((g) => `${g.label} ${Math.round(normalized[g.key] * 100)}%`).join(" · ");
    const fameGain = score * 0.18 * (1 + normalized.dance * 0.3);
    const fandomGain = score * (concept.key === "fresh" ? 0.4 : 0.32) * (1 + normalized.ballad * 0.4);
    sound(score >= 65 ? sfx.fanfare : sfx.coin);
    setPanel(null);
    setGame({
      ...game,
      money: game.money - concept.cost,
      fame: clamp(game.fame + fameGain, 0, 3000),
      ...withFandomGain(game, fandomGain),
      history: [...game.history.slice(-119), { day: game.day, fame: Math.round(clamp(game.fame + fameGain, 0, 3000) * 10) / 10, income: Math.round((clamp(game.fame + fameGain, 0, 3000) * score) / 420 + Math.sqrt(teamFandom(game) + fandomGain) * 1.2 * (game.strategy === "fandom" ? 1.5 : 1)) }],
      albums: [...game.albums, { title, concept: concept.label, score, statScore, songScore, day: game.day, review, genreMix: normalized }],
      lastAlbumDay: game.day,
      log: [`앨범 「${title}」(${concept.label} · ${mixLabel}) 발매! 멤버 능력 ${statScore} + 곡 평가 ${songScore}(장르 보너스 ${bonus.total >= 0 ? "+" : ""}${bonus.total}) = 앨범 점수 ${score}. ${review} 주간 차트 점수에도 반영돼요.`, ...game.log].slice(0, 40),
    });
    showToast(`앨범 「${title}」 점수 ${score}점! ${review}`);
    startPerformance(16);
  };

  const resetGame = async () => {
    await api.resetState({});
    const fresh = defaultState();
    setGame(fresh);
    setGroupDraft(fresh.groupName);
    setPanel(null);
    setMiniMemberId(fresh.members[0]?.id ?? "");
    setStoryScene(null); setEventModal(null); setEndingModal(null);
    setTalkShowMemberId(null); setCfShootOfferId(null); setTourPending(null); setChartNotice(null);
    setConfirmReset(false);
    setConfirmNewStart(false);
    setConfirmScout(null);
    setMenuOpen(false);
    setHasSave(false);
    setIntroStep(0);
    setScreen("intro");
    setResultMsg(null);
    pendingDawnRef.current = false;
    phaseRef.current = 0.36;
    setTimePhase(0.36);
    stopPerformance();
    saveRef.current(fresh);
  };

  // ---------- 확장 액션 ----------
  const storyUnlocked = (ch: StoryChapter) => {
    switch (ch.id) {
      case "ch1": return true;
      case "ch2": return game.members.length >= 2;
      case "ch3": return game.debuted;
      case "ch4": return game.albums.length >= 1;
      case "ch5": return game.fame >= 80 || game.day >= 90;
      case "ch6": return game.fame >= 200 || game.albums.length >= 3;
      default: return false;
    }
  };
  const nextChapter = STORY.find((ch) => !game.storyDone.includes(ch.id) && storyUnlocked(ch)) ?? null;

  const chooseStory = (choiceIdx: number) => {
    if (!storyScene) return;
    const ch = storyScene.chapter;
    const choice = ch.choices[choiceIdx]!;
    sound(sfx.fanfare);
    let next = applyEffect(game, choice.effect);
    next = {
      ...next, storyDone: [...next.storyDone, ch.id], chapter: next.chapter + 1,
      log: [`${ch.title} — ${choice.result}`, ...next.log].slice(0, 40),
    };
    if (ch.id === "ch6" && !next.trophies.includes("정상 도전")) next.trophies = [...next.trophies, "정상 도전"];
    setGame(next);
    setStoryScene(null);
    setResultMsg({ title: ch.title, body: choice.result, ok: true });
  };

  const chooseEvent = (choiceIdx: number) => {
    if (!eventModal) return;
    const choice = eventModal.choices[choiceIdx]!;
    sound(sfx.good);
    const next = applyEffect(game, choice.effect);
    setGame({ ...next, log: [`[${eventModal.kind}] ${eventModal.title} — ${choice.result}`, ...next.log].slice(0, 40) });
    setEventModal(null);
    showToast(choice.result);
  };

  const endingProgress = (id: string): { met: boolean; text: string } => {
    switch (id) {
      case "worldtour": return { met: game.fame >= 600 && game.albums.length >= 4, text: `인지도 ${Math.floor(game.fame)}/600 · 앨범 ${game.albums.length}/4장` };
      case "acquisition": return { met: game.money >= 3000, text: `자산 ${fmtMoney(game.money)}/3,000만원` };
      case "crisis": return { met: game.flags.includes("crisis_overcome") && game.fame >= 250, text: `${game.flags.includes("crisis_overcome") ? "위기 극복 완료" : "위기 극복 전"} · 인지도 ${Math.floor(game.fame)}/250` };
      case "independent": return { met: game.fandom >= 500 && game.fame >= 400, text: `팬덤 ${Math.floor(game.fandom)}/500 · 인지도 ${Math.floor(game.fame)}/400` };
      case "daily": return { met: game.day >= 360, text: `운영 ${game.day}/360일` };
      case "bankrupt": return { met: game.gameOver, text: game.gameOver ? "파산…" : "자산 마이너스 시" };
      default: return { met: false, text: "" };
    }
  };
  const claimEnding = (id: string) => {
    if (!endingProgress(id).met || id === "bankrupt") return;
    sound(sfx.fanfare);
    setGame({
      ...game, endingId: id,
      endingsSeen: game.endingsSeen.includes(id) ? game.endingsSeen : [...game.endingsSeen, id],
      log: [`엔딩 달성: ${ENDINGS.find((e) => e.id === id)?.title}`, ...game.log].slice(0, 40),
    });
    setPanel(null);
    setEndingModal(id);
    startPerformance(14);
  };

  const miniRewardScale = () => (game.miniDay === game.day ? Math.max(0.3, 1 - game.miniCount * 0.18) : 1);
  const finishMini = (kind: MiniKind, result: MiniResult) => {
    const scale = miniRewardScale();
    const member = game.members.find((m) => m.id === miniMemberId) ?? game.members[0];
    let next: GameState = {
      ...game,
      miniDay: game.day,
      miniCount: game.miniDay === game.day ? game.miniCount + 1 : 1,
      best: kind === "memory" ? game.best : { ...game.best, [kind]: Math.max(game.best[kind], result.score) },
      counters: kind === "memory"
        ? { ...bumpCounter(game, `mini_${kind}`), best_memory: Math.max(game.counters.best_memory ?? 0, result.score) }
        : bumpCounter(game, `mini_${kind}`),
      daily: bumpDaily(game, "mini"),
      members: game.members.map((m) => ({ ...m })),
    };
    let rewardText = "";
    const miniPracticeMult = game.debuted ? 0.3 : 1.3;
    if (kind === "rhythm" && member) {
      const gain = Math.round((result.score / 100) * 6 * scale * miniPracticeMult * 10) / 10;
      const fameGain = Math.round(result.score / 12 * scale * (game.strategy === "performance" ? 1.5 : 1));
      const moneyGain = game.debuted ? Math.round(result.score * 0.35 * scale) : 0;
      next.members = next.members.map((m) => m.id === member.id
        ? { ...m, dance: clamp(m.dance + gain, 0, 150), fatigue: clamp(m.fatigue + 12, 0, 100) } : m);
      next = { ...next, fame: clamp(next.fame + fameGain, 0, 3000), money: next.money + moneyGain, totalConcerts: next.totalConcerts + 1 };
      rewardText = game.debuted
        ? `${member.name} 춤 +${gain} · 인지도 +${fameGain} · 공연 수익 +${moneyGain}만원`
        : `${member.name} 춤 +${gain} · 인지도 +${fameGain} (연습생은 아직 수익이 없어요)`;
      startPerformance(10);
    } else if (kind === "vocal" && member) {
      const gain = Math.round((result.score / 100) * 6 * scale * miniPracticeMult * 10) / 10;
      next.members = next.members.map((m) => m.id === member.id
        ? { ...m, vocal: clamp(m.vocal + gain, 0, 150), fatigue: clamp(m.fatigue + 10, 0, 100) } : m);
      rewardText = `${member.name} 보컬 +${gain}`;
    } else if (kind === "memory") {
      const moneyGain = game.debuted ? Math.round(result.score * 0.45 * scale) : 0;
      const fandomGain = Math.round(result.score * 0.22 * scale);
      next = {
        ...next, money: next.money + moneyGain, totalEarned: next.totalEarned + moneyGain,
        ...withFandomGain(next, fandomGain),
      };
      rewardText = game.debuted ? `굿즈 판매 수익 +${moneyGain}만원 · 팬덤 +${fandomGain}` : "굿즈를 정리했어요 (데뷔 전에는 팬덤·수익이 없어요)";
      if (result.score >= 80) {
        const granted = grantPhotocard(next);
        next = { ...next, photocards: granted.photocards };
        rewardText += ` · 포토카드 「${granted.cardLabel}」 획득`;
      }
    } else if (kind === "fan") {
      const fandomGain = Math.round(result.score * 0.55 * scale * (game.strategy === "fandom" ? 1.6 : 1));
      const moneyGain = game.debuted ? Math.round(result.score * 0.5 * scale) : 0;
      next = {
        ...next, ...withFandomGain(next, fandomGain),
        fame: clamp(next.fame + Math.round(result.score / 14 * scale), 0, 3000),
        money: next.money + moneyGain, totalEarned: next.totalEarned + moneyGain,
        fanMeetings: next.fanMeetings + 1,
      };
      rewardText = game.debuted ? `팬덤 +${fandomGain} · 굿즈 수익 +${moneyGain}만원` : "아직 팬덤이 없어요. 데뷔하면 팬미팅으로 팬덤이 쌓여요";
    }
    if (result.score >= 90 && !next.trophies.includes("미니게임 마스터")) {
      next.trophies = [...next.trophies, "미니게임 마스터"];
      rewardText += " · 트로피: 미니게임 마스터";
    }
    sound(result.score >= 60 ? sfx.fanfare : sfx.pop);
    setGame({ ...next, log: [`미니게임 ${result.score}점 — ${result.detail}. ${rewardText}`, ...next.log].slice(0, 40) });
    setMiniGame(null);
    setResultMsg({ title: `미니게임 ${result.score}점!`, body: `${result.detail}
${rewardText}`, ok: result.score >= 50 });
  };

  const startAudition = () => {
    const cost = 80;
    if (game.members.length >= MAX_MEMBERS) { showToast(`멤버는 최대 ${MAX_MEMBERS}명까지예요`); return; }
    if (game.money < cost) { showToast(`오디션 개최 비용 ${cost}만원이 부족해요`); return; }
    const names = new Set(game.members.map((m) => m.name));
    const cands: Candidate[] = [];
    for (let i = 0; i < 3; i++) {
      const c = makeCandidate(names, "broadcast");
      names.add(c.name);
      cands.push(c);
    }
    sound(sfx.scout);
    setPanel(null);
    setGame({ ...game, money: game.money - cost, log: ["방송국 오디션을 열었어요. 후보 3명 중 한 명을 골라 영입 대화를 시작하세요.", ...game.log].slice(0, 40) });
    setAudition(cands);
  };
  const pickAudition = (c: Candidate) => {
    setAudition(null);
    setGame({ ...game, candidate: c, negotiation: null, district: "broadcast" });
    setTeleport({ x: 13, z: 22.7, nonce: ++teleportSeq.current });
    showToast(`${c.name} 후보를 선택했어요. 다가가서 말 걸어보세요`);
  };

  const counsel = (member: Member) => {
    if (game.counselDay === game.day) { showToast("상담은 하루에 한 번만 할 수 있어요"); return; }
    sound(sfx.good);
    setGame({
      ...game, counselDay: game.day,
      members: game.members.map((m) => m.id === member.id
        ? { ...m, loyalty: clamp(m.loyalty + 10, 0, 100), affection: clamp(m.affection + 6, 0, 100), fatigue: clamp(m.fatigue - 18, 0, 100) } : m),
      log: [`${member.name}와 고민 상담을 했어요. 충성도 +10, 호감도 +6, 피로 -18`, ...game.log].slice(0, 40),
    });
    showToast(`${member.name}: "대표님, 이야기 들어주셔서 고마워요!" 충성도 +10 · 호감도 +6`);
  };

  // 멤버 개인 스토리 선택 적용 (호감도/충성도/능력치/개인 팬덤)
  const chooseMemberStory = (choice: StoryChoice) => {
    const member = game.members.find((m) => m.id === memberStoryId);
    if (!member) { setMemberStoryId(null); return; }
    const e = choice.effect;
    if ((e.money ?? 0) < 0 && game.money < -(e.money ?? 0)) {
      showToast(`비용 ${-(e.money ?? 0)}만원이 부족해요. 다른 선택을 골라주세요`);
      return;
    }
    sound(sfx.good);
    const withFan = withFandomGain(game, e.fandom ?? 0, member.id);
    setGame({
      ...game,
      money: game.money + (e.money ?? 0),
      fandom: withFan.fandom,
      members: withFan.members.map((m) => m.id === member.id ? {
        ...m,
        affection: clamp(m.affection + e.affection, 0, 100),
        loyalty: clamp(m.loyalty + (e.loyalty ?? 0), 0, 100),
        fatigue: clamp(m.fatigue + (e.fatigue ?? 0), 0, 100),
        ...(e.stat && e.statGain ? { [e.stat]: clamp(m[e.stat] + e.statGain, 0, 150) } : {}),
        storyStage: Math.min(3, m.storyStage + 1),
        storyLastDay: game.day,
      } : m),
      log: [`${member.name} 개인 스토리 ${member.storyStage + 1}단계 — ${choice.result}`, ...game.log].slice(0, 40),
    });
    setMemberStoryId(null);
    setResultMsg({ title: `${member.name}의 이야기`, body: choice.result, ok: true });
  };

  // 팬사인회 개최: 팀 팬덤 비례 참석/수익, 멤버 피로, 쿨다운 7일
  const holdFansign = () => {
    if (!game.debuted) { showToast("팬사인회는 데뷔 후 열 수 있어요"); return; }
    const preview = fansignPreview(teamFandom(game), game.fame, game.members.length);
    if (game.lastFansignDay > 0 && game.day - game.lastFansignDay < 7) {
      showToast(`다음 팬사인회까지 ${7 - (game.day - game.lastFansignDay)}일 남았어요`);
      return;
    }
    if (game.money < preview.cost) { showToast(`팬사인회 개최 비용 ${preview.cost}만원이 부족해요`); return; }
    sound(sfx.fanfare);
    const withFan = withFandomGain(game, preview.fandomGain);
    setGame({
      ...game,
      money: game.money - preview.cost + preview.revenue,
      totalEarned: game.totalEarned + preview.revenue,
      fame: clamp(game.fame + preview.fameGain, 0, 3000),
      fandom: withFan.fandom,
      members: withFan.members.map((m) => ({
        ...m,
        fatigue: clamp(m.fatigue + preview.fatigue, 0, 100),
        affection: clamp(m.affection + 3, 0, 100),
      })),
      lastFansignDay: game.day,
      fansignCount: game.fansignCount + 1,
      weekPromoDays: game.weekPromoDays + 1,
      counters: bumpCounter(game, "fansign"),
      log: [`팬사인회 개최! 팬 ${preview.attendees}명 참석 · 티켓 수익 +${preview.revenue}만원 (비용 -${preview.cost}만원) · 팀 팬덤 +${preview.fandomGain} · 인지도 +${preview.fameGain}`, ...game.log].slice(0, 40),
    });
    setPanel(null);
    setResultMsg({
      title: "팬사인회 대성공!",
      body: `팬 ${preview.attendees}명이 찾아왔어요. 티켓 수익 +${preview.revenue}만원, 팀 팬덤 +${preview.fandomGain}, 인지도 +${preview.fameGain}. 멤버들은 조금 지쳤지만 팬들과 가까워졌어요.`,
      ok: true,
    });
    startPerformance(10);
  };

  // 굿즈 제작: 재고를 쌓아두면 하루 진행 때 팀 팬덤 비례로 자동 판매된다
  const produceMerch = (itemId: string) => {
    const item = MERCH_ITEMS.find((i) => i.id === itemId);
    if (!item) return;
    if (!game.debuted) { showToast("굿즈 제작은 데뷔 후 가능해요"); return; }
    if (game.money < item.cost) { showToast(`${item.label} 제작비 ${item.cost}만원이 부족해요`); return; }
    sound(sfx.coin);
    setGame({
      ...game, money: game.money - item.cost,
      merchStock: { ...game.merchStock, [item.id]: (game.merchStock[item.id] ?? 0) + item.batch },
      counters: bumpCounter(game, "shop"), daily: bumpDaily(game, "shop"),
      log: [`굿즈 제작: ${item.label} ${item.batch}개 (-${item.cost}만원) · 재고 ${(game.merchStock[item.id] ?? 0) + item.batch}개. 매일 팀 팬덤에 비례해 팔려요.`, ...game.log].slice(0, 40),
    });
    showToast(`${item.label} ${item.batch}개 제작 완료! 재고 ${(game.merchStock[item.id] ?? 0) + item.batch}개`);
  };

  const buyStaff = (key: "trainer" | "manager" | "promo") => {
    const def = STAFF_DEFS.find((d) => d.key === key)!;
    const level = game.staff[key];
    if (level >= 3) { showToast("이미 최고 레벨이에요"); return; }
    const cost = def.baseCost * (level + 1);
    if (game.money < cost) { showToast(`${def.label} 섭외 비용 ${cost}만원이 부족해요`); return; }
    sound(sfx.coin);
    setGame({ ...game, money: game.money - cost, staff: { ...game.staff, [key]: level + 1 },
      log: [`${def.label} ${level === 0 ? "섭외" : `Lv.${level + 1} 승급`} (-${cost}만원, 월급 ${def.salary * (level + 1)}만원)`, ...game.log].slice(0, 40) });
    showToast(level === 0 ? `${def.label} 섭외 완료! ${def.desc}` : `${def.label} Lv.${level + 1}! ${def.desc}`);
  };
  const buyFacility = (key: "practice" | "studio" | "dorm") => {
    const def = FACILITY_DEFS.find((d) => d.key === key)!;
    const level = game.facilities[key];
    if (level >= 3) { showToast("이미 최고 레벨이에요"); return; }
    const cost = def.baseCost * (level + 1);
    if (game.money < cost) { showToast(`${def.label} 비용 ${cost}만원이 부족해요`); return; }
    sound(sfx.coin);
    setGame({ ...game, money: game.money - cost, facilities: { ...game.facilities, [key]: level + 1 },
      log: [`${def.label} Lv.${level + 1} 완료 (-${cost}만원)`, ...game.log].slice(0, 40) });
    showToast(`${def.label} Lv.${level + 1}! ${def.desc}`);
  };
  const buyOutfit = (outfitId: string) => {
    const outfit = OUTFITS.find((o) => o.id === outfitId)!;
    if (game.outfits.includes(outfitId)) {
      sound(sfx.pop);
      setGame({ ...game, equippedOutfit: outfitId });
      showToast(`${outfit.label} 착용! 매력 보너스 +${outfit.charm}, 앨범 보너스 +${outfit.fame}`);
      return;
    }
    if (game.money < outfit.cost) { showToast(`${outfit.label} 가격 ${outfit.cost}만원이 부족해요`); return; }
    sound(sfx.fanfare);
    setGame({ ...game, money: game.money - outfit.cost, outfits: [...game.outfits, outfitId], equippedOutfit: outfitId,
      members: game.members.map((m) => ({ ...m, charm: clamp(m.charm + outfit.charm, 0, 150) })),
      log: [`의상 「${outfit.label}」 구매·착용 (-${outfit.cost}만원)`, ...game.log].slice(0, 40) });
    showToast(`${outfit.label} 구매! 전 멤버 매력 +${outfit.charm}`);
  };
  // 건물 이사: 반지하 → 작은 사무실 → 중형 빌딩 → 대형 사옥
  const moveBuilding = () => {
    const next = BUILDINGS[game.building + 1];
    if (!next) { showToast("이미 대형 사옥이에요"); return; }
    if (game.money < next.moveCost) { showToast(`이사 비용 ${fmtMoney(next.moveCost)}이 부족해요 (자산 ${fmtMoney(game.money)})`); return; }
    sound(sfx.fanfare);
    setGame({
      ...game, money: game.money - next.moveCost, building: game.building + 1,
      fame: clamp(game.fame + 5, 0, 3000),
      log: [`${buildingOf(game).name}에서 ${next.name}(으)로 이사했어요! 월 임대료 ${next.rent}만원, 연습 환경과 섭외 조건이 좋아졌어요.`, ...game.log].slice(0, 40),
    });
    setPanel(null);
    setTeleport({ x: 11.5, z: -1.5, nonce: ++teleportSeq.current });
    showToast(`${next.name}(으)로 이사 완료! 연습 효율·섭외 조건 상승`);
    startPerformance(8);
  };

  // CF/섭외 오퍼 수락·거절
  const acceptOffer = (offerId: string) => {
    const offer = game.offers.find((o) => o.id === offerId);
    if (!offer) return;
    // CF 촬영 오퍼는 즉시 돈이 들어오지 않고 촬영 미니게임(포즈+셔터 타이밍)을 거친다.
    // 예능/화보/라디오 등 비CF 오퍼는 기존 흐름 그대로 수락 즉시 완료된다.
    if (offer.kind === "CF 촬영") {
      sound(sfx.pop);
      setPanel(null);
      setCfShootOfferId(offerId);
      showToast(`${offer.memberName} ${offer.brand} CF 촬영장으로 이동해요`);
      return;
    }
    sound(sfx.coin);
    const withFan = withFandomGain(game, offer.fandomGain, offer.memberId);
    setGame({
      ...game,
      money: game.money + offer.reward, totalEarned: game.totalEarned + offer.reward,
      fame: clamp(game.fame + offer.fameGain, 0, 3000),
      members: withFan.members.map((m) => m.id === offer.memberId
        ? { ...m, fatigue: clamp(m.fatigue + offer.fatigue, 0, 100) } : m),
      fandom: withFan.fandom,
      offers: game.offers.filter((o) => o.id !== offerId),
      log: [`${offer.memberName} ${offer.brand} ${offer.kind} 완료! 보수 +${offer.reward}만원, 개인 팬덤 +${offer.fandomGain}`, ...game.log].slice(0, 40),
    });
    showToast(`${offer.memberName} ${offer.kind} 완료! +${offer.reward}만원`);
  };
  const declineOffer = (offerId: string) => {
    const offer = game.offers.find((o) => o.id === offerId);
    setGame({ ...game, offers: game.offers.filter((o) => o.id !== offerId) });
    if (offer) showToast(`${offer.memberName} ${offer.kind} 섭외를 거절했어요`);
  };

  // ---------- 방송 토크쇼 ----------
  const startTalkShow = (memberId: string) => {
    const member = game.members.find((m) => m.id === memberId);
    if (!member) return;
    if (!game.debuted) { showToast("토크쇼는 데뷔한 멤버만 출연할 수 있어요"); return; }
    if (game.lastTalkShowDay > 0 && game.day - game.lastTalkShowDay < TALKSHOW_COOLDOWN) {
      showToast(`다음 토크쇼 섭외까지 ${TALKSHOW_COOLDOWN - (game.day - game.lastTalkShowDay)}일 남았어요`);
      return;
    }
    if (member.fatigue >= 85) { showToast(`${member.name} 피로가 너무 쌓였어요. 휴식 스케줄로 회복시켜 주세요`); return; }
    sound(sfx.pop);
    setPanel(null);
    setTeleport({ x: 13, z: 19.2, nonce: ++teleportSeq.current });
    setTalkShowMemberId(memberId);
  };
  const finishTalkShow = (result: TalkShowResult) => {
    const member = game.members.find((m) => m.id === talkShowMemberId);
    setTalkShowMemberId(null);
    if (!member) return;
    const { score, tier } = result;
    const fee = tier === "밈" ? Math.round(score * 0.2) : Math.round(15 + score * 0.7);
    const fameGain = tier === "대박" ? Math.round(16 + score / 5)
      : tier === "호평" ? Math.round(9 + score / 8)
      : tier === "무난" ? 5 : 3;
    const fandomGain = tier === "대박" ? Math.round(14 + score * 0.25)
      : tier === "호평" ? Math.round(8 + score * 0.18)
      : tier === "무난" ? Math.round(4 + score * 0.08) : 3;
    const fatigueGain = TALKSHOW_FATIGUE + (tier === "밈" ? 6 : 0);
    const affectionGain: number = tier === "대박" ? 4 : tier === "호평" ? 3 : tier === "무난" ? 1 : -2;
    sound(tier === "대박" || tier === "호평" ? sfx.fanfare : tier === "무난" ? sfx.pop : sfx.bad);
    const withFan = withFandomGain(game, fandomGain, member.id);
    setGame({
      ...game,
      money: game.money + fee, totalEarned: game.totalEarned + fee,
      fame: clamp(game.fame + fameGain, 0, 3000),
      fandom: withFan.fandom,
      members: withFan.members.map((m) => m.id === member.id ? {
        ...m,
        fatigue: clamp(m.fatigue + fatigueGain, 0, 100),
        affection: clamp(m.affection + affectionGain, 0, 100),
      } : m),
      lastTalkShowDay: game.day, talkShowCount: game.talkShowCount + 1,
      weekPromoDays: game.weekPromoDays + 2,
      counters: bumpCounter(game, "talkshow"),
      log: [`${member.name} 토크쇼 출연 ${score}점 (${tier}) — ${result.detail} 출연료 +${fee}만원 · 인지도 +${fameGain} · ${member.name} 개인 팬덤 +${fandomGain} · 피로 +${fatigueGain}`, ...game.log].slice(0, 40),
    });
    setResultMsg({
      title: `토크쇼 ${tier}! ${score}점`,
      body: `${result.detail}\n출연료 +${fee}만원 · 인지도 +${fameGain} · ${member.name} 개인 팬덤 +${fandomGain} · 피로 +${fatigueGain}${affectionGain !== 0 ? ` · 호감도 ${affectionGain > 0 ? "+" : ""}${affectionGain}` : ""}\n다음 토크쇼는 ${TALKSHOW_COOLDOWN}일 뒤에 섭외가 와요.`,
      ok: tier !== "밈",
    });
    if (tier === "대박") startPerformance(10);
  };

  // ---------- CF 촬영 완료: 보수 배율 + 광고판 게시 ----------
  const finishCfShoot = (result: CfShootResult) => {
    const offer = game.offers.find((o) => o.id === cfShootOfferId);
    const member = offer ? game.members.find((m) => m.id === offer.memberId) : undefined;
    setCfShootOfferId(null);
    if (!offer || !member) return;
    const reward = Math.round(offer.reward * result.mult);
    const fandomGain = Math.round(offer.fandomGain * result.fandomMult) + (result.grade === "S" ? 8 : result.grade === "A" ? 4 : 0);
    const fameGain = Math.round(offer.fameGain * (0.7 + result.mult * 0.5));
    const replaced = game.cfBillboard && game.cfBillboard.endDay >= game.day ? game.cfBillboard : null;
    sound(result.grade === "S" || result.grade === "A" ? sfx.fanfare : sfx.coin);
    const withFan = withFandomGain(game, fandomGain, member.id);
    setGame({
      ...game,
      money: game.money + reward, totalEarned: game.totalEarned + reward,
      fame: clamp(game.fame + fameGain, 0, 3000),
      fandom: withFan.fandom,
      members: withFan.members.map((m) => m.id === member.id
        ? { ...m, fatigue: clamp(m.fatigue + offer.fatigue, 0, 100) } : m),
      offers: game.offers.filter((o) => o.id !== offer.id),
      cfBillboard: {
        memberId: member.id, memberName: member.name, brand: offer.brand,
        grade: result.grade, score: result.score,
        startDay: game.day, endDay: game.day + result.billboardDays - 1,
        hair: member.look.hair, outfit: member.look.outfit, skin: member.look.skin,
      },
      cfShootCount: game.cfShootCount + 1,
      weekPromoDays: game.weekPromoDays + 1,
      counters: bumpCounter(game, "cf_shoot"),
      log: [`${member.name} ${offer.brand} CF 촬영 ${result.score}점 ${result.grade}등급! 보수 ${offer.reward}만원 ×${result.mult} = +${reward}만원 · 개인 팬덤 +${fandomGain} · 거리 광고판에 ${result.billboardDays}일간 게시${replaced ? ` (기존 ${replaced.brand} 광고 교체)` : ""}`, ...game.log].slice(0, 40),
    });
    setResultMsg({
      title: `CF 촬영 ${result.grade}등급! ${result.score}점`,
      body: `${offer.brand} CF 완성! 보수 ${offer.reward}만원 ×${result.mult} = +${reward}만원, ${member.name} 개인 팬덤 +${fandomGain}, 인지도 +${fameGain}.\n완성된 광고가 거리 포스터 보드 광고판에 ${result.billboardDays}일간 걸려요. 걸려 있는 동안 ${member.name} 개인 팬덤이 매일 조금씩 올라요. 메뉴 → 방송·투어 → CF 광고판에서 확인하세요.`,
      ok: result.grade !== "C",
    });
    showToast(`${offer.brand} CF 광고가 거리 광고판에 걸렸어요! (${result.billboardDays}일)`);
  };
  const goBillboard = () => {
    sound(sfx.pop);
    setPanel(null);
    setTeleport({ x: 14, z: 6.4, nonce: ++teleportSeq.current });
    showToast(game.cfBillboard
      ? `거리 광고판: ${game.cfBillboard.brand} × ${game.cfBillboard.memberName} (${game.cfBillboard.endDay - game.day + 1}일 남음)`
      : "여기가 CF 광고판(포스터 보드)이에요. CF 촬영을 마치면 광고가 걸려요");
  };

  // ---------- 부산·제주 투어 ----------
  const startTour = (regionId: TourRegionId) => {
    const region = tourRegionOf(regionId);
    const preview = tourPreview(region, {
      teamFandom: teamFandom(game), fame: game.fame,
      manager: game.staff.manager, regionFandom: game.tourRegionFandom[regionId],
    });
    if (!game.debuted) { showToast("투어는 데뷔 후 출발할 수 있어요"); return; }
    if (teamFandom(game) < region.reqTeamFandom) {
      showToast(`${region.label} 조건: 팀 팬덤 ${region.reqTeamFandom} 이상 (현재 ${Math.floor(teamFandom(game))})`);
      return;
    }
    if (game.staff.manager < region.reqManager) {
      showToast(`${region.label}은 매니저 Lv.${region.reqManager} 이상이 필요해요. 회사 메뉴에서 섭외하세요`);
      return;
    }
    if (game.lastTourDay > 0 && game.day - game.lastTourDay < TOUR_COOLDOWN) {
      showToast(`투어 쿨다운 중이에요. 다음 투어까지 ${TOUR_COOLDOWN - (game.day - game.lastTourDay)}일 남았어요`);
      return;
    }
    if (game.money < preview.cost) { showToast(`${region.label} 비용 ${fmtMoney(preview.cost)}이 부족해요`); return; }
    const avgFatigue = game.members.reduce((sum, m) => sum + m.fatigue, 0) / Math.max(1, game.members.length);
    if (avgFatigue >= 90) { showToast("멤버들 피로가 너무 쌓였어요. 휴식 후 투어를 떠나세요"); return; }
    sound(sfx.fanfare);
    setPanel(null);
    // 비용을 먼저 내고 투어 기간만큼 날짜를 진행한다 (스케줄·수익·납부·차트는 공통 경로)
    const paid: GameState = {
      ...game, money: game.money - preview.cost,
      counters: bumpCounter(game, `tour_start_${regionId}`),
      log: [`${region.label} 출발! 비용 -${preview.cost}만원${preview.managerCostOff > 0 ? ` (매니저 할인 -${preview.managerCostOff}만원)` : ""} · ${region.days}일 일정 (${region.place})`, ...game.log].slice(0, 40),
    };
    const { state, bill, charts } = advanceDays(paid, region.days);
    setGame(state);
    const wRoll = Math.random();
    setWeather(wRoll < 0.55 ? "sunny" : wRoll < 0.75 ? "cloudy" : wRoll < 0.92 ? "rain" : "snow");
    setTeleport({ x: 26, z: 19.4, nonce: ++teleportSeq.current });
    if (state.gameOver) {
      sound(sfx.bad); stopPerformance();
      if (!state.endingsSeen.includes("bankrupt")) {
        setGame({ ...state, endingsSeen: [...state.endingsSeen, "bankrupt"], endingId: "bankrupt" });
      }
      return;
    }
    if (bill) setBillNotice(bill);
    const latestChart = charts[charts.length - 1] ?? null;
    if (latestChart && state.debuted) setChartNotice(latestChart);
    // 투어 현지 이벤트가 돌발 이벤트를 대신한다
    setTourPending(regionId);
    showToast(`${region.label} 도착! 현지 핵심 일정을 골라주세요`);
  };
  const finishTourChoice = (choice: TourChoice) => {
    const regionId = tourPending;
    setTourPending(null);
    if (!regionId) return;
    const region = tourRegionOf(regionId);
    const preview = tourPreview(region, {
      teamFandom: teamFandom(game), fame: game.fame,
      manager: game.staff.manager, regionFandom: game.tourRegionFandom[regionId],
    });
    const avgOf = (k: "vocal" | "dance" | "charm") =>
      game.members.reduce((sum, m) => sum + m[k], 0) / Math.max(1, game.members.length);
    let success: boolean | null = null;
    if (choice.stat) {
      const prob = clamp(0.35 + avgOf(choice.stat) / 140, 0.35, 0.92);
      success = Math.random() < prob;
    }
    const rollMult = success === null ? 1 : success ? 1.25 : 0.8;
    const revenue = Math.round(preview.revenue * choice.revenueMult * rollMult);
    const fandomGain = Math.round(preview.fandomGain * choice.fandomMult * (success === null ? 1 : success ? 1.2 : 0.85));
    const fameGain = choice.fameGain + (success ? 4 : 0);
    const fatigueGain = preview.fatigue + choice.fatigue;
    // 현지 굿즈 판매: 재고가 있으면 팀 팬덤·일정 배율만큼 팔린다
    const merchStock = { ...game.merchStock };
    let merchSold = 0;
    let merchRevenue = 0;
    const merchDemand = Math.round((4 + teamFandom(game) / 35) * choice.merchBoost);
    for (const item of MERCH_ITEMS) {
      const have = merchStock[item.id] ?? 0;
      if (have <= 0) continue;
      const units = Math.min(have, Math.round(merchDemand * item.weight));
      if (units > 0) {
        merchStock[item.id] = have - units;
        merchSold += units;
        merchRevenue += units * item.price;
      }
    }
    sound(success === false ? sfx.pop : sfx.fanfare);
    const withFan = withFandomGain(game, fandomGain);
    const totalRevenue = revenue + merchRevenue;
    setGame({
      ...game,
      money: game.money + totalRevenue, totalEarned: game.totalEarned + totalRevenue,
      fame: clamp(game.fame + fameGain, 0, 3000),
      fandom: withFan.fandom,
      members: withFan.members.map((m) => ({
        ...m,
        fatigue: clamp(m.fatigue + fatigueGain, 0, 100),
        affection: clamp(m.affection + choice.affection, 0, 100),
      })),
      merchStock,
      lastTourDay: game.day, tourCount: game.tourCount + 1,
      tourHistory: [...game.tourHistory.slice(-29), {
        region: regionId, day: game.day, revenue: totalRevenue, fandomGain, choice: choice.title,
      }],
      tourRegionFandom: {
        ...game.tourRegionFandom,
        [regionId]: game.tourRegionFandom[regionId] + fandomGain,
      },
      weekPromoDays: game.weekPromoDays + region.days,
      counters: {
        ...bumpCounter(game, "tour"),
        [`tour_${regionId}`]: (game.counters[`tour_${regionId}`] ?? 0) + 1,
        merch_sold: (game.counters.merch_sold ?? 0) + merchSold,
      },
      log: [`${region.label} 완료 — ${choice.title}${success === null ? "" : success ? " 대성공!" : " 아쉬운 결과…"} 수익 +${revenue}만원${merchSold > 0 ? ` · 굿즈 ${merchSold}개 판매 +${merchRevenue}만원` : ""} · 지역 팬덤 +${fandomGain} · 인지도 +${fameGain} · 전 멤버 피로 +${fatigueGain}`, ...game.log].slice(0, 40),
    });
    setResultMsg({
      title: `${region.label} 완료!`,
      body: `${choice.title}${success === null ? "을(를) 마쳤어요." : success ? " 대성공! 현지 팬들이 열광했어요." : "은(는) 아쉬웠지만 무사히 마쳤어요."}\n수익 +${revenue}만원${merchSold > 0 ? ` · 굿즈 ${merchSold}개 판매 +${merchRevenue}만원` : " · 굿즈 재고가 없어 판매는 없었어요"} · 지역 팬덤 +${fandomGain} · 인지도 +${fameGain} · 전 멤버 피로 +${fatigueGain} · 호감도 +${choice.affection}\n다음 투어는 ${TOUR_COOLDOWN}일 쿨다운 후 출발할 수 있어요. 공연장 앞 투어 포스터도 확인해보세요.`,
      ok: success !== false,
    });
    startPerformance(12);
  };

  // 대표 직접 홍보: 스태프가 없을 때는 대표가 아이돌을 데리고 다니며 홍보한다 (하루 1회).
  // 마케팅 실장이 있으면 효과가 커지고, 자동 홍보까지 더해진다.
  const manualPromo = () => {
    if (game.lastManualPromoDay === game.day) { showToast("대표 직접 홍보는 하루에 한 번만 할 수 있어요"); return; }
    if (game.members.length === 0) { showToast("먼저 멤버를 영입하세요"); return; }
    sound(sfx.good);
    const marketing = game.staff.promo;
    if (!game.debuted) {
      setGame({
        ...game, lastManualPromoDay: game.day,
        fame: clamp(game.fame + 1 + marketing, 0, 3000),
        log: [`대표님이 연습생들을 데리고 거리 홍보를 했어요. 인지도 +${1 + marketing} (팬덤은 데뷔 후부터 쌓여요)`, ...game.log].slice(0, 40),
      });
      showToast(`대표 직접 홍보 완료! 인지도 +${1 + marketing}`);
    } else {
      const gain = 3 + marketing * 2;
      setGame({
        ...game, lastManualPromoDay: game.day, weekPromoDays: game.weekPromoDays + 2,
        fame: clamp(game.fame + 2 + marketing, 0, 3000),
        ...withFandomGain(game, gain),
        log: [`대표님이 멤버들과 동행 홍보를 했어요. 팀 팬덤 +${gain}${marketing > 0 ? ` (마케팅 실장 Lv.${marketing} 동행)` : ""}`, ...game.log].slice(0, 40),
      });
      showToast(`대표 동행 홍보 완료! 팀 팬덤 +${gain}`);
    }
    startPerformance(6);
  };

  const setStrategy = (id: string) => {
    if (game.strategy === id) return;
    sound(sfx.pop);
    setGame({ ...game, strategy: id, log: [`사업 방향을 「${STRATEGIES.find((x) => x.id === id)?.label}」으로 바꿨어요.`, ...game.log].slice(0, 40) });
    showToast(`사업 방향: ${STRATEGIES.find((x) => x.id === id)?.label}`);
  };

  const missions = [
    { id: "m_members", label: "멤버 4명 모으기", cur: game.members.length, target: 4, reward: 100 },
    { id: "m_debut", label: "데뷔하기", cur: game.debuted ? 1 : 0, target: 1, reward: 80 },
    { id: "m_albums", label: "앨범 3장 발매", cur: game.albums.length, target: 3, reward: 200 },
    { id: "m_fame", label: "인지도 300 달성", cur: Math.floor(game.fame), target: 300, reward: 300 },
    { id: "m_fandom", label: "팬덤 200 달성", cur: Math.floor(game.fandom), target: 200, reward: 200 },
    { id: "m_concert", label: "리듬 공연 5회", cur: game.totalConcerts, target: 5, reward: 120 },
    { id: "m_fanmeet", label: "팬미팅 3회", cur: game.fanMeetings, target: 3, reward: 120 },
    { id: "m_story", label: "스토리 4장 완료", cur: game.storyDone.length, target: 4, reward: 150 },
    { id: "m_chart1", label: "주간 차트 1위", cur: game.chartHistory.filter((c) => c.rank === 1).length, target: 1, reward: 200 },
    { id: "m_fansign2", label: "팬사인회 3회", cur: game.fansignCount, target: 3, reward: 150 },
    { id: "m_talkshow", label: "토크쇼 출연 3회", cur: game.talkShowCount, target: 3, reward: 150 },
    { id: "m_cfshoot", label: "CF 촬영 3회", cur: game.cfShootCount, target: 3, reward: 200 },
    { id: "m_tour", label: "부산·제주 투어 2회", cur: game.tourCount, target: 2, reward: 250 },
  ];
  const claimMission = (id: string, reward: number) => {
    sound(sfx.coin);
    setGame({ ...game, money: game.money + reward, claimedMissions: [...game.claimedMissions, id] });
    showToast(`미션 보상 +${reward}만원!`);
  };


  // ---------- 증분 1 액션: 퀘스트/목표/꾸미기/즐길거리 ----------
  const openFun = (tab: FunTab) => {
    setFunTab(tab);
    setFunNonce((n) => n + 1);
    setMenuOpen(false);
    setPanel("fun");
  };
  const acceptQuest = (offerId: string) => {
    const quest = makeQuest(game, offerId);
    if (!quest) { showToast("받을 수 없는 퀘스트예요"); return; }
    if (game.quests.length >= 6) { showToast("진행 중 퀘스트는 최대 6개예요. 먼저 완료하거나 포기하세요"); return; }
    sound(sfx.scout);
    setGame({
      ...game, quests: [...game.quests, quest],
      trackedQuestId: game.trackedQuestId ?? quest.id,
      log: [`퀘스트 수락: 「${quest.title}」 (${quest.giver})`, ...game.log].slice(0, 40),
    });
    showToast(`퀘스트 수락: ${quest.title}`);
  };
  const claimQuest = (questId: string) => {
    const view = activeQuestViews(game).find((v) => v.quest.id === questId);
    if (!view || !view.done) { showToast("아직 퀘스트 조건을 채우지 못했어요"); return; }
    const q = view.quest;
    sound(sfx.fanfare);
    setGame({
      ...game,
      money: game.money + q.rewardMoney,
      fame: clamp(game.fame + q.rewardFame, 0, 3000),
      ...withFandomGain(game, q.rewardFandom),
      quests: game.quests.filter((x) => x.id !== questId),
      completedQuests: [...game.completedQuests, q.defId],
      trackedQuestId: game.trackedQuestId === questId ? null : game.trackedQuestId,
      members: q.category === "멤버 개인"
        ? game.members.map((m) => m.id === q.memberId ? { ...m, loyalty: clamp(m.loyalty + 8, 0, 100), affection: clamp(m.affection + 6, 0, 100) } : m)
        : game.members,
      log: [`퀘스트 완료: 「${q.title}」 보상 ${rewardTextOf(q.rewardMoney, q.rewardFame, q.rewardFandom)}${q.category === "멤버 개인" ? " · 충성도 +8" : ""}`, ...game.log].slice(0, 40),
    });
    showToast(`퀘스트 완료! +${q.rewardMoney}만원${q.rewardFame ? ` · 인지도 +${q.rewardFame}` : ""}${q.rewardFandom ? ` · 팬덤 +${q.rewardFandom}` : ""}`);
  };
  const abandonQuest = (questId: string) => {
    const q = game.quests.find((x) => x.id === questId);
    setGame({
      ...game, quests: game.quests.filter((x) => x.id !== questId),
      trackedQuestId: game.trackedQuestId === questId ? null : game.trackedQuestId,
    });
    if (q) showToast(`「${q.title}」 퀘스트를 포기했어요. 다시 받을 수 있어요`);
  };
  const claimGoal = (goalId: string) => {
    const def = GOAL_DEFS.find((d) => d.id === goalId);
    const view = goalViews(game).find((g) => g.id === goalId);
    if (!def || !view || !view.canClaim) { showToast("아직 목표를 달성하지 못했어요"); return; }
    sound(sfx.coin);
    setGame({
      ...game,
      money: game.money + def.rewardMoney,
      fame: clamp(game.fame + def.rewardFame, 0, 3000),
      ...withFandomGain(game, def.rewardFandom),
      goalClaims: { ...game.goalClaims, [def.id]: def.period === "daily" ? `day-${game.day}` : "once" },
      log: [`${def.tier} 목표 달성: 「${def.label}」 보상 ${rewardTextOf(def.rewardMoney, def.rewardFame, def.rewardFandom)}`, ...game.log].slice(0, 40),
    });
    showToast(`${def.tier} 목표 달성! +${def.rewardMoney}만원`);
  };
  const buyInterior = (itemId: string) => {
    const item = INTERIOR_ITEMS.find((i) => i.id === itemId);
    if (!item) return;
    const owned = game.interiorOwned.includes(itemId);
    const equipped = game.interiorEquipped.includes(itemId);
    if (equipped) {
      sound(sfx.pop);
      setGame({ ...game, interiorEquipped: game.interiorEquipped.filter((id) => id !== itemId) });
      showToast(`${item.label} 해제했어요`);
      return;
    }
    if (!owned && game.money < item.cost) { showToast(`${item.label} 가격 ${item.cost}만원이 부족해요`); return; }
    sound(owned ? sfx.pop : sfx.coin);
    const withoutSlot = item.slot === "wallpaper"
      ? game.interiorEquipped.filter((id) => {
          const other = INTERIOR_ITEMS.find((i) => i.id === id);
          return !(other && other.room === item.room && other.slot === "wallpaper");
        })
      : game.interiorEquipped;
    setGame({
      ...game,
      money: owned ? game.money : game.money - item.cost,
      interiorOwned: owned ? game.interiorOwned : [...game.interiorOwned, itemId],
      interiorEquipped: [...withoutSlot, itemId],
      log: [`${item.roomLabel} 꾸미기: 「${item.label}」 ${owned ? "적용" : `구매·적용 (-${item.cost}만원)`}`, ...game.log].slice(0, 40),
    });
    showToast(`${item.label} 적용! ${item.roomLabel}에서 확인하세요`);
  };
  const buyAccessory = (accessoryId: string) => {
    const acc = ACCESSORIES.find((a) => a.id === accessoryId);
    if (!acc) return;
    if (game.equippedAccessory === accessoryId) {
      sound(sfx.pop);
      setGame({ ...game, equippedAccessory: "" });
      showToast(`${acc.label} 해제했어요`);
      return;
    }
    const owned = game.accessoriesOwned.includes(accessoryId);
    if (!owned && game.money < acc.cost) { showToast(`${acc.label} 가격 ${acc.cost}만원이 부족해요`); return; }
    sound(owned ? sfx.pop : sfx.fanfare);
    setGame({
      ...game,
      money: owned ? game.money : game.money - acc.cost,
      accessoriesOwned: owned ? game.accessoriesOwned : [...game.accessoriesOwned, accessoryId],
      equippedAccessory: accessoryId,
      log: [`액세서리 「${acc.label}」 ${owned ? "착용" : `구매·착용 (-${acc.cost}만원)`}`, ...game.log].slice(0, 40),
    });
    showToast(`${acc.label} 착용! 멤버들을 확인하세요`);
  };
  const buyStageOption = (optionId: string) => {
    const opt = STAGE_OPTIONS.find((o) => o.id === optionId);
    if (!opt) return;
    const owned = game.stageOwned.includes(optionId);
    if (!owned && game.money < opt.cost) { showToast(`${opt.label} 가격 ${opt.cost}만원이 부족해요`); return; }
    sound(owned ? sfx.pop : sfx.coin);
    setGame({
      ...game,
      money: owned ? game.money : game.money - opt.cost,
      stageOwned: owned ? game.stageOwned : [...game.stageOwned, optionId],
      stageEquipped: { ...game.stageEquipped, [opt.kind]: optionId },
      log: [`무대 꾸미기: 「${opt.label}」 ${owned ? "적용" : `구매·적용 (-${opt.cost}만원)`}`, ...game.log].slice(0, 40),
    });
    showToast(`${opt.label} 적용! 무대에서 공연해 확인하세요`);
  };
  const cafeOrder = (itemId: string) => {
    const item = CAFE_MENU.find((i) => i.id === itemId);
    if (!item) return;
    if (game.money < item.cost) { showToast(`${item.label} 가격 ${item.cost}만원이 부족해요`); return; }
    sound(sfx.coin);
    const fatigueCut = itemId === "americano" ? 8 : itemId === "cake" ? 12 : itemId === "sandwich" ? 15 : itemId === "tea" ? 6 : 0;
    const loyaltyGain = itemId === "latte" ? 3 : itemId === "cake" ? 4 : 0;
    setGame({
      ...game, money: game.money - item.cost,
      members: game.members.map((m) => ({
        ...m,
        fatigue: clamp(m.fatigue - fatigueCut, 0, 100),
        loyalty: clamp(m.loyalty + loyaltyGain, 0, 100),
      })),
      counters: bumpCounter(game, "cafe"), daily: bumpDaily(game, "cafe"),
      log: [`카페 별빛에서 ${item.label} 주문 (-${item.cost}만원) · ${item.desc}`, ...game.log].slice(0, 40),
    });
    showToast(`${item.label} 주문 완료! ${item.desc}`);
  };
  const buyGoods = (goodsId: string) => {
    const item = GOODS.find((g) => g.id === goodsId);
    if (!item) return;
    if (game.money < item.cost) { showToast(`${item.label} 가격 ${item.cost}만원이 부족해요`); return; }
    sound(sfx.coin);
    setGame({
      ...game, money: game.money - item.cost,
      ...withFandomGain(game, item.fandom),
      goods: { ...game.goods, [item.id]: (game.goods[item.id] ?? 0) + 1 },
      counters: bumpCounter(game, "shop"), daily: bumpDaily(game, "shop"),
      log: [`상점에서 ${item.label} 구매 (-${item.cost}만원) · 팬덤 +${item.fandom}`, ...game.log].slice(0, 40),
    });
    showToast(`${item.label} 구매! 팬덤 +${item.fandom}`);
  };
  const buyPhotocardPack = (): string | null => {
    const cost = 30;
    if (game.money < cost) { showToast(`포토카드 팩 가격 ${cost}만원이 부족해요`); return null; }
    sound(sfx.fanfare);
    const granted = grantPhotocard(game);
    setGame({
      ...game, money: game.money - cost, photocards: granted.photocards,
      counters: bumpCounter(game, "shop"), daily: bumpDaily(game, "shop"),
      log: [`랜덤 포토카드 팩에서 「${granted.cardLabel}」 획득 (-${cost}만원)`, ...game.log].slice(0, 40),
    });
    return granted.cardLabel;
  };
  const takePhoto = (memberId: string, poseId: string, backdropId: string) => {
    const member = game.members.find((m) => m.id === memberId) ?? game.members[0];
    const preferred = backdropId === "park" ? "card_park"
      : backdropId === "stage" ? "card_stage"
      : backdropId === "cafe" ? "card_cafe"
      : poseId === "dance" ? "card_night" : "card_fan";
    const granted = grantPhotocard(game, preferred);
    const fandomGain = 4 + accessoryBonus(game.equippedAccessory);
    sound(sfx.fanfare);
    setGame({
      ...game, photocards: granted.photocards,
      ...withFandomGain(game, fandomGain, member?.id),
      fame: clamp(game.fame + 2, 0, 3000),
      counters: bumpCounter(game, "photo"), daily: bumpDaily(game, "photo"),
      log: [`포토존에서 ${member?.name ?? "멤버"} 사진 촬영 · 포토카드 「${granted.cardLabel}」 획득 · 팬덤 +${fandomGain}`, ...game.log].slice(0, 40),
    });
    return { cardLabel: granted.cardLabel, rewardText: `팬덤 +${fandomGain} · 인지도 +2` };
  };
  const joinFestival = () => {
    const festival = festivalForDay(game.day);
    if (game.festivalClaimed.includes(festival.periodKey)) { showToast("이번 달 축제는 이미 참여했어요"); return; }
    const preferred = festival.month === 12 ? "card_winter" : festival.month === 3 ? "card_park" : festival.month === 7 ? "card_summer" : "card_fan";
    const granted = grantPhotocard(game, preferred);
    sound(sfx.fanfare);
    setPanel(null);
    setGame({
      ...game, money: game.money + 40, totalEarned: game.totalEarned + 40,
      ...withFandomGain(game, 18),
      fame: clamp(game.fame + 8, 0, 3000),
      photocards: granted.photocards,
      festivalClaimed: [...game.festivalClaimed, festival.periodKey],
      counters: bumpCounter(game, "festival"),
      log: [`${festival.name} 참여 공연 · 수익 +40만원 · 팬덤 +18 · 인지도 +8 · 포토카드 「${granted.cardLabel}」`, ...game.log].slice(0, 40),
    });
    setResultMsg({
      title: festival.name,
      body: `축제 공연 대성공! 수익 +40만원, 팬덤 +18, 인지도 +8, 포토카드 「${granted.cardLabel}」을 얻었어요.`,
      ok: true,
    });
    startPerformance(14);
  };

  const goZone = (zoneId: string) => {
    const zone = ZONES.find((z) => z.id === zoneId);
    if (!zone) return;
    sound(sfx.pop);
    setPanel(null);
    setGame({ ...game, counters: bumpCounter(game, `visit_${zoneId}`) });
    setTeleport({ x: zone.x, z: zone.z, nonce: ++teleportSeq.current });
    showToast(`${zone.label} 도착 — ${zone.desc}`);
  };

  const handleInteract = (id: string) => {
    sound(sfx.pop);
    if (id === "candidate") setPanel(game.negotiation ? "negotiation" : "candidate");
    else if (id === "scout") scout("street");
    else if (id === "desk") setPanel("desk");
    else if (id === "mirror") setPanel("schedule");
    else if (id === "stage") setPanel("stage");
    else if (id.startsWith("member:")) {
      const m = game.members.find((x) => x.id === id.slice(7));
      if (m) {
        showToast(night && !performing
          ? `${m.name}은(는) 숙소에서 쿨쿨 자고 있어요. 아침에 일어나면 스케줄대로 활동해요`
          : `${m.name}: "${MEMBER_LINES[m.schedule]}"`);
      }
      setPanel("schedule");
    } else if (id.startsWith("npc:")) {
      const npc = NPC_DEFS.find((n) => n.name === id.slice(4));
      if (npc) setNpcTalk(npc);
    } else if (id.startsWith("zone:")) {
      const zid = id.slice(5);
      if (zid === "hongdae" || zid === "school" || zid === "gangnam" || zid === "daehakro" || zid === "seongsu") scout(zid);
      else if (zid === "studio") { setPanel("minigame"); }
      else if (zid === "dorm") setPanel("decorate");
      else if (zid === "cafe") openFun("cafe");
      else if (zid === "shop") openFun("shop");
      else if (zid === "park") openFun("photo");
      else if (zid === "broadcast") setPanel("broadcast");
      else if (zid === "venue") setPanel("minigame");
    }
  };

  // ---------- joystick ----------
  const joyHandlers = {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      joyPointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      joyMove(e);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (joyPointer.current === e.pointerId) joyMove(e);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (joyPointer.current === e.pointerId) {
        joyPointer.current = null;
        joystickRef.current = { x: 0, y: 0 };
        setKnob({ x: 0, y: 0 });
      }
    },
    onPointerCancel: () => {
      joyPointer.current = null;
      joystickRef.current = { x: 0, y: 0 };
      setKnob({ x: 0, y: 0 });
    },
  };
  const joyMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    const max = 42;
    if (dist > max) { dx = (dx / dist) * max; dy = (dy / dist) * max; }
    setKnob({ x: dx, y: dy });
    joystickRef.current = { x: dx / max, y: dy / max };
  };

  const panelTitle: Record<Exclude<Panel, null>, string> = {
    desk: "경영 데스크",
    schedule: "멤버 · 스케줄/상담",
    stage: game.debuted ? `${game.groupName} 무대 · 앨범/차트` : "데뷔 무대",
    candidate: "길거리 후보",
    negotiation: "영입 심리전",
    story: "메인 스토리",
    minigame: "미니게임 · 오디션",
    map: "월드 맵 · 구역 이동",
    collection: "도감 · 엔딩/미션",
    company: "회사 · 스태프/시설/의상",
    quest: "서브 퀘스트",
    goals: "목표",
    decorate: "꾸미기",
    fun: "즐길거리",
    offers: "CF · 섭외 오퍼",
    fandom: "팬덤 경제 · 차트/팬사인회/굿즈샵",
    broadcast: "방송 · CF · 투어",
  };
  const timeLabel = night ? "밤" : timePhase < 0.38 ? "아침" : timePhase < 0.68 ? "낮" : "노을";
  const TimeIcon = timeLabel === "밤" ? Moon : timeLabel === "노을" ? Sunset : Sun;
  const weatherLabel = weather === "sunny" ? "맑음" : weather === "cloudy" ? "흐림" : weather === "rain" ? "비" : "눈";
  const WeatherIcon = weather === "rain" ? CloudRain : weather === "snow" ? CloudSnow : weather === "cloudy" ? Cloud : Sun;
  const candidateDistrict = DISTRICTS[game.district] ?? DISTRICTS.street!;
  const equipped = outfitOf(game);

  // ---------- 타이틀 메뉴 · 인트로 · 설정 ----------
  const INTRO_SCENES = [
    {
      bg: "linear-gradient(180deg,#2b2430 0%,#4a2c4d 55%,#7a3b5e 100%)",
      speaker: "대표님", look: { hair: "#2b2430", outfit: "#2e3a5c", style: 1, skin: "#ffe3d3", gender: "male" as Gender },
      title: "반지하에서 시작하는 꿈",
      text: "대형 기획사를 그만두고 나온 대표. 남은 건 반지하 연습실 하나와 통장 잔고 500만원뿐이다.",
    },
    {
      bg: "linear-gradient(180deg,#3b2a4a 0%,#6b3a5e 55%,#b85c7a 100%)",
      speaker: "서연", look: { hair: "#6b4226", outfit: "#ff5a76", style: 0, skin: "#ffe3d3", gender: "female" as Gender },
      title: "첫 번째 연습생",
      text: "\"대표님, 저 정말 아이돌이 되고 싶어요.\" 길거리에서 만난 일반인 서연이 첫 연습생이 됐다. 캐스팅은 언제나 일반인부터 시작한다.",
    },
    {
      bg: "linear-gradient(180deg,#24304d 0%,#3b4a7a 55%,#7a6bb8 100%)",
      speaker: "대표님", look: { hair: "#2b2430", outfit: "#2e3a5c", style: 1, skin: "#ffe3d3", gender: "male" as Gender },
      title: "연습생 때 확 키워라",
      text: "연습생 때는 능력치가 확 오르지만 수익도 팬덤도 없다. 데뷔하면 팬덤지수가 쌓이고 CF 섭외가 들어오지만, 능력치 상승은 미미해진다. 데뷔 타이밍이 공략의 핵심이다.",
    },
    {
      bg: "linear-gradient(180deg,#4d2a3a 0%,#8a4a5e 55%,#ff9e6b 100%)",
      speaker: "대표님", look: { hair: "#2b2430", outfit: "#2e3a5c", style: 1, skin: "#ffe3d3", gender: "male" as Gender },
      title: "반지하에서 대형 사옥까지",
      text: "개인 팬덤지수의 합이 팀 팬덤지수다. 돈을 벌어 작은 사무실, 중형 빌딩, 대형 사옥으로 이사 가자. 매니저와 마케팅 실장을 섭외하면 대표 혼자 뛰지 않아도 된다.",
    },
  ];
  if (screen === "intro") {
    const scene = INTRO_SCENES[introStep] ?? INTRO_SCENES[0]!;
    const last = introStep >= INTRO_SCENES.length - 1;
    const finishIntro = () => {
      setScreen(null);
      setStarted(true);
      setTeleport({ x: 11.5, z: -1.5, nonce: ++teleportSeq.current });
      showToast("반지하 연습실에서 시작해요! 거리를 돌며 멤버를 캐스팅하세요");
    };
    return (
      <OneScreen>
        <div className="mx-auto flex h-full w-full max-w-[520px] flex-col select-none" style={{ background: scene.bg }}>
          <div className="flex items-center justify-between px-4 pt-4">
            <span className="rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold text-white">
              인트로 {introStep + 1}/{INTRO_SCENES.length}
            </span>
            <button type="button" onClick={finishIntro} aria-label="인트로 건너뛰기"
              className="rounded-full bg-white/15 px-3.5 py-1.5 text-[12.5px] font-bold text-white active:scale-95">
              건너뛰기
            </button>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="pop-in rounded-[36px] bg-white/12 p-3 shadow-2xl" key={introStep}>
              <PersonAvatar look={scene.look} size={150} />
            </div>
            <p className="mt-5 rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold text-[#ffd166]">{scene.speaker}</p>
            <h1 className="mt-2 font-display text-[28px] leading-tight text-white">{scene.title}</h1>
            <p className="mt-3 max-w-[380px] text-[15px] leading-relaxed font-bold text-white/90">{scene.text}</p>
          </div>
          <div className="px-5 pb-8">
            <div className="mb-4 flex justify-center gap-1.5" aria-hidden>
              {INTRO_SCENES.map((_, i) => (
                <span key={i} className={`h-2 rounded-full transition-all ${i === introStep ? "w-7 bg-[#ffd166]" : "w-2 bg-white/35"}`} />
              ))}
            </div>
            <button type="button" aria-label={last ? "반지하에서 시작하기" : "인트로 다음 장면"}
              onClick={() => { sound(sfx.pop); if (last) finishIntro(); else setIntroStep(introStep + 1); }}
              className="w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-4 font-display text-[18px] text-white shadow-[0_10px_28px_rgba(255,90,118,0.55)] active:scale-95">
              {last ? "반지하에서 시작하기" : "다음"}
            </button>
          </div>
        </div>
      </OneScreen>
    );
  }
  if (screen === "settings") {
    return (
      <OneScreen>
        <div className="mx-auto flex h-full w-full max-w-[520px] flex-col bg-gradient-to-b from-[#fff6ec] via-[#ffeef2] to-[#e6f8f3] px-5 py-6 select-none">
          <h1 className="font-display text-[26px]">설정 · 게임 방법</h1>
          <div className="mt-4 rounded-[28px] bg-white p-4 shadow">
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-bold">사운드</span>
              <button type="button" aria-label={game.muted ? "사운드 켜기" : "사운드 끄기"} aria-pressed={!game.muted}
                onClick={() => setGame({ ...game, muted: !game.muted })}
                className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-bold text-white active:scale-95 ${game.muted ? "bg-[#8a7a88]" : "bg-[#2bb3a3]"}`}>
                {game.muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
                {game.muted ? "꺼짐" : "켜짐"}
              </button>
            </div>
            <div className="mt-3.5 flex items-center justify-between border-t border-[#f0ddcf] pt-3.5">
              <div>
                <span className="text-[15px] font-bold">배경음악 (BGM)</span>
                <p className="mt-0.5 text-[12px] text-[#8a7a88]">타이틀·탐험·무대 상황에 따라 곡이 바뀌어요.</p>
              </div>
              <button type="button" aria-label={bgmOn ? "배경음악 끄기" : "배경음악 켜기"} aria-pressed={bgmOn}
                onClick={() => { const next = !bgmOn; setBgmOn(next); saveBgmOn(next); }}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-bold text-white active:scale-95 ${bgmOn ? "bg-[#2bb3a3]" : "bg-[#8a7a88]"}`}>
                <Music size={16} aria-hidden />
                {bgmOn ? "켜짐" : "꺼짐"}
              </button>
            </div>
            <div className="mt-4 border-t border-[#f0ddcf] pt-3.5">
              <span className="text-[15px] font-bold">인트로 영상</span>
              <p className="mt-0.5 text-[12px] text-[#8a7a88]">게임을 시작할 때 홍보 CF 영상을 보여줘요.</p>
              <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label="인트로 영상 표시 설정">
                {([
                  { key: "always", label: "매번 보기" },
                  { key: "first", label: "첫 실행만" },
                  { key: "never", label: "보지 않기" },
                ] as { key: IntroVideoPref; label: string }[]).map((opt) => (
                  <button key={opt.key} type="button" aria-label={`인트로 영상 ${opt.label}`}
                    aria-pressed={introVideoPref === opt.key}
                    onClick={() => { setIntroVideoPref(opt.key); saveIntroVideoPref(opt.key); }}
                    className={`rounded-full py-2 text-[13px] font-bold active:scale-95 ${introVideoPref === opt.key ? "bg-[#ff5a76] text-white" : "bg-[#fff1e6] text-[#8a7a88]"}`}>
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-3 flex-1 overflow-y-auto rounded-[28px] bg-white p-4 shadow">
            <h2 className="font-display text-[17px]">이렇게 키워요</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-[#5c4a58]">
              <li><b>캐스팅</b>: 길거리 일반인을 가위바위보 심리전으로 설득해 연습생으로 영입해요. 멘트 3개는 전부 그럴싸하고, 앞의 가위/바위/보 승패가 영입 에너지를 결정해요. 표정 단서·성격 경향·직전 패턴과 상대의 한마디(가끔 블러프)를 읽어 이기는 멘트를 고르세요. 잠재력은 합류 후 공개돼요.</li>
              <li><b>연습생 육성</b>: 연습으로 능력치가 확 올라요. 대신 수익·팬덤은 없어요. 데뷔 전에 충분히 키워두세요.</li>
              <li><b>데뷔</b>: 멤버 2명 이상, 평균 능력치 {DEBUT_AVG_STAT} 이상이면 데뷔. 이후 개인 팬덤지수(=개인 레벨)가 쌓이고 합산이 팀 팬덤지수가 돼요. 능력치 상승은 미미해져요.</li>
              <li><b>수익</b>: 앨범·공연·방송·CF 섭외. 개인 팬덤이 높을수록 섭외가 자주, 비싸게 들어와요.</li>
              <li><b>이사</b>: 반지하 → 작은 사무실 → 중형 빌딩 → 대형 사옥. 임대료는 오르지만 연습 환경과 섭외 조건이 좋아져요.</li>
              <li><b>스태프</b>: 처음엔 대표가 직접 동행 홍보해요. 매니저·마케팅 실장·트레이너를 섭외하면 자동화와 보너스가 붙고 월급이 나가요.</li>
              <li><b>하루의 흐름</b>: 밤에는 멤버가 숙소에서 자고, 아침이 되면 하루가 지나 스케줄·수익·납부가 처리돼요.</li>
              <li><b>경영</b>: 매월 임대료·공과금·월급·생활비 납부. 자산이 마이너스가 되면 게임오버예요.</li>
              <li><b>멤버 애착</b>: 멤버마다 성격·관심사 기반 개인 스토리 3단계가 열려요. 선택으로 호감도·충성도·능력치·개인 팬덤이 변하고, 호감도가 높으면 연습 효율이 올라요.</li>
              <li><b>팬덤 경제</b>: 데뷔 후 팬사인회(팀 팬덤 비례 수익, 7일 쿨다운)와 굿즈 제작/재고/일일 판매, 라이벌 주간 차트 대결(앨범·홍보·팬덤 증가로 순위·보상)이 열려요. 메뉴 → 팬덤에서 확인하세요.</li>
              <li><b>토크쇼</b>: 메뉴 → 방송·투어에서 데뷔 멤버를 골라 출연해요. MC 질문 답변(성격 궁합·매력·호감도)과 리액션 타이밍으로 점수가 정해지고, 성공하면 인지도·개인 팬덤·출연료, 실패하면 밈 인지도만 조금 올라요. 쿨다운 {TALKSHOW_COOLDOWN}일.</li>
              <li><b>CF 촬영</b>: CF 섭외를 수락하면 포즈 선택+셔터 타이밍 촬영 미니게임을 거쳐 등급(S~C)별 보수 배율이 정해지고, 완성된 광고가 거리 광고판에 기간 동안 걸려 모델 개인 팬덤이 매일 올라요. 비CF 섭외는 기존처럼 즉시 완료돼요.</li>
              <li><b>부산·제주 투어</b>: 메뉴 → 방송·투어에서 지역·비용·기간·조건(팀 팬덤/매니저)을 확인하고 출발해요. 현지 일정 선택으로 지역 팬덤·인지도·수익·굿즈 판매가 달라지고, 쿨다운 {TOUR_COOLDOWN}일과 완료 기록이 남아요.</li>
              <li><b>곡 커스터마이징</b>: 앨범 발매 시 곡 제목과 장르 믹스(댄스/발라드/힙합)를 정해요. 멤버 강점·주간 트렌드와 맞으면 곡 평가 보너스가 붙어요.</li>
            </ul>
          </div>
          <button type="button" onClick={() => setScreen("title")} aria-label="타이틀로 돌아가기"
            className="mt-4 w-full rounded-full bg-[#2b2430] py-3.5 font-display text-[16px] text-white active:scale-95">
            타이틀로 돌아가기
          </button>
        </div>
      </OneScreen>
    );
  }
  if (screen === "title") {
    return (
      <OneScreen>
        <div className="mx-auto flex h-full w-full max-w-[520px] flex-col overflow-y-auto select-none"
          style={{ background: "linear-gradient(180deg,#2b2430 0%,#4a2c4d 42%,#7a3b5e 72%,#ff9e6b 130%)" }}>
          <div className="flex flex-1 flex-col items-center justify-center px-5 pt-10 pb-4 text-center">
            <p className="rounded-full bg-white/15 px-3.5 py-1 text-[12px] font-bold tracking-wide text-[#ffd166]">
              반지하에서 대형 사옥까지
            </p>
            <h1 className="mt-3 font-display text-[52px] leading-none text-white drop-shadow-[0_6px_24px_rgba(255,90,118,0.65)]">
              아이돌 키우기
            </h1>
            <p className="mt-2.5 max-w-[360px] text-[14px] leading-relaxed font-bold text-white/85">
              일반인을 캐스팅해 연습생으로 키우고, 데뷔시켜 팬덤을 쌓고, 더 큰 건물로 이사 가는 기획사 경영 시뮬레이션
            </p>
            <div className="mt-5 flex items-end justify-center gap-1" aria-hidden>
              {(hasSave ? game.members.slice(0, 5) : [
                { id: "t1", look: { hair: "#6b4226", outfit: "#ff5a76", style: 0, skin: "#ffe3d3", gender: "female" as Gender } },
                { id: "t2", look: { hair: "#2b2430", outfit: "#3b82f6", style: 1, skin: "#ffd9c4", gender: "male" as Gender } },
                { id: "t3", look: { hair: "#d94f70", outfit: "#ffd166", style: 3, skin: "#ffe9dc", gender: "female" as Gender } },
              ]).map((m, i) => (
                <div key={m.id} className={i % 2 ? "dance-bounce" : "float-slow"} style={{ animationDelay: `${i * 0.18}s` }}>
                  <PersonAvatar look={m.look} size={hasSave && game.members.length > 3 ? 64 : 78} />
                </div>
              ))}
            </div>
            {hasSave && (
              <section aria-label="저장된 기획사" className="mt-5 w-full max-w-[380px] rounded-[24px] bg-white/12 p-3.5 text-white backdrop-blur-sm">
                <div className="flex items-center gap-2">
                  <span className="font-display text-[17px]">{game.debuted ? game.groupName : "데뷔 준비 중"}</span>
                  <span className="rounded-full bg-[#ff5a76] px-2 py-0.5 text-[11px] font-bold">
                    {game.debuted ? `팀 팬덤 ${Math.floor(teamFandom(game))} · Lv.${fandomLv(teamFandom(game))}` : "연습생 육성"}
                  </span>
                  <span className="ml-auto text-[12px] font-bold text-white/75">{dateLabel(game.day)}</span>
                </div>
                <p className="mt-1 text-left text-[12.5px] font-bold text-white/85">
                  {buildingOf(game).name} · 멤버 {game.members.length}명 · 자산 {fmtMoney(game.money)} · 인지도 {Math.floor(game.fame)}
                </p>
                <p className="text-left text-[12px] text-white/70">
                  {game.members.map((m) => m.name).join(" · ") || "멤버 없음"} · 앨범 {game.albums.length}장
                </p>
              </section>
            )}
          </div>
          <div className="px-5 pb-8">
            {!confirmNewStart ? (
              <div className="mx-auto flex w-full max-w-[380px] flex-col gap-2">
                {hasSave && (
                  <button type="button" aria-label="이어하기"
                    onClick={() => { sound(sfx.pop); setScreen(null); setStarted(true); }}
                    className="flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-4 font-display text-[19px] text-white shadow-[0_10px_28px_rgba(255,90,118,0.55)] active:scale-95">
                    <Play size={20} aria-hidden /> 이어하기
                  </button>
                )}
                <button type="button" aria-label="새 게임 시작하기"
                  onClick={() => { sound(sfx.pop); if (hasSave) setConfirmNewStart(true); else void resetGame(); }}
                  className={`rounded-full py-3.5 font-display text-[17px] active:scale-95 ${hasSave ? "bg-white text-[#5c4a58] shadow" : "bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] text-white shadow-[0_10px_28px_rgba(255,90,118,0.55)]"}`}>
                  새 게임 · 반지하에서 시작
                </button>
                <button type="button" aria-label="설정과 게임 방법 열기"
                  onClick={() => { sound(sfx.pop); setScreen("settings"); }}
                  className="rounded-full bg-white/15 py-3 font-display text-[15px] text-white active:scale-95">
                  설정 · 게임 방법
                </button>
              </div>
            ) : (
              <div className="modal-in mx-auto w-full max-w-[380px] rounded-[28px] bg-white p-4 text-center shadow" role="dialog" aria-label="새 게임 확인">
                <h2 className="font-display text-[19px]">정말 새 게임으로 시작할까요?</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[#8a7a88]">
                  지금까지 키운 멤버 {game.members.length}명과 기록이 사라지고, 반지하 연습실과 자산 {fmtMoney(START_MONEY)}부터 다시 시작해요.
                </p>
                <div className="mt-4 flex gap-2">
                  <button type="button" onClick={() => setConfirmNewStart(false)} aria-label="새 게임 취소"
                    className="flex-1 rounded-full bg-[#ffe0e8] py-2.5 font-bold text-[#e5484d] active:scale-95">
                    돌아가기
                  </button>
                  <button type="button" onClick={() => void resetGame()} aria-label="새 게임 확정"
                    className="flex-1 rounded-full bg-[#2b2430] py-2.5 font-bold text-white active:scale-95">
                    새 게임 시작
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </OneScreen>
    );
  }


  // ---------- render ----------
  return (
    <OneScreen>
      <div className="mx-auto flex h-full w-full max-w-[520px] flex-col bg-[#fffaf3] shadow-[0_0_50px_rgba(255,90,118,0.25)] select-none">
        {/* HUD */}
        <header className="z-10 bg-[#2b2430] px-3 pt-2 pb-2 text-white">
          <div className="flex items-center gap-1.5">
            <span className="flex shrink-0 items-center gap-1 font-display text-[14px] whitespace-nowrap">
              <CalendarDays size={15} className="text-[#ffb8c5]" aria-hidden /> {dateLabel(game.day)}
            </span>
            <span className="min-w-0 truncate rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap">
              {buildingOf(game).name} · {game.debuted ? game.groupName : `데뷔 준비 ${game.members.length}/${MAX_MEMBERS}명`}
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap" aria-label={`현재 ${timeLabel}, 날씨 ${weatherLabel}`}>
              <TimeIcon size={12} className="text-[#ffd166]" aria-hidden /> {timeLabel}
              <WeatherIcon size={12} className="text-[#8fe3d4]" aria-hidden /> {weatherLabel}
            </span>
            <div className="ml-auto flex items-center gap-1">
              <button type="button" aria-label={game.muted ? "소리 켜기" : "소리 끄기"}
                className="flex h-8 w-8 min-h-0 items-center justify-center rounded-full bg-white/12 active:scale-90"
                onClick={() => setGame({ ...game, muted: !game.muted })}>
                {game.muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
              </button>
              <button type="button" aria-label="새 게임으로 리셋"
                className="flex h-8 w-8 min-h-0 items-center justify-center rounded-full bg-white/12 active:scale-90"
                onClick={() => setConfirmReset(true)}>
                <RotateCcw size={15} aria-hidden />
              </button>
            </div>
          </div>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            <div className={`rounded-2xl px-2.5 py-1 ${game.money < nextBillTotal ? "bg-[#e5484d]/85" : "bg-white/10"}`}>
              <p className="flex items-center gap-1 text-[10px] font-bold text-white/70"><Wallet size={11} aria-hidden /> 자산</p>
              <p className="font-display text-[15px] leading-tight">{fmtMoney(game.money)}</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-2.5 py-1">
              <p className="flex items-center gap-1 text-[10px] font-bold text-white/70"><Star size={11} aria-hidden /> 인지도</p>
              <p className="font-display text-[15px] leading-tight">
                {Math.floor(game.fame)}
                <span className="ml-1 text-[11px] text-[#ffb8c5]">
                  {game.debuted ? `팀 팬덤 ${Math.floor(teamFandom(game))} Lv.${fandomLv(teamFandom(game))}` : "팬덤 데뷔 후"}
                </span>
                {game.debuted && <span className="ml-1 text-[11px] text-[#8fe3d4]">+{incomeToday}만원/일</span>}
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 px-2.5 py-1">
              <p className="flex items-center gap-1 text-[10px] font-bold text-white/70"><ReceiptText size={11} aria-hidden /> 다음 납부</p>
              <p className="font-display text-[15px] leading-tight">{fmtMoney(nextBillTotal)} <span className="text-[11px] text-[#ffd166]">{daysToBill(game.day)}일 뒤</span></p>
            </div>
          </div>
          {game.money < nextBillTotal && !game.gameOver && (
            <p className="mt-1 flex items-center gap-1 text-[12px] font-bold text-[#ffb8c5]">
              <TriangleAlert size={13} aria-hidden /> 자산이 다음 납부액보다 적어요. 마이너스가 되면 게임오버!
            </p>
          )}
        </header>

        {/* 3D 맵 */}
        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0">
            <World3D
              members={game.members.map((m) => ({
                id: m.id, name: m.name, schedule: m.schedule,
                look: equipped.color ? { ...m.look, outfit: equipped.color } : m.look,
              }))}
              candidate={game.candidate ? { name: game.candidate.name, look: game.candidate.look } : null}
              candidateSpot={{ x: candidateDistrict.x, z: candidateDistrict.z }}
              performing={performing}
              choreo={choreoForAlbum(alb)}
              fame={teamFandom(game)}
              building={game.building}
              paused={paused}
              objective={objective}
              timePhase={timePhase}
              night={night}
              weather={weather}
              interiorEquipped={game.interiorEquipped}
              accessory={game.equippedAccessory}
              stageEquipped={game.stageEquipped}
              festivalColor={festivalForDay(game.day).color}
              billboard={game.cfBillboard && game.cfBillboard.endDay >= game.day ? {
                memberName: game.cfBillboard.memberName, brand: game.cfBillboard.brand,
                grade: game.cfBillboard.grade, hair: game.cfBillboard.hair,
                outfit: game.cfBillboard.outfit, skin: game.cfBillboard.skin,
                daysLeft: game.cfBillboard.endDay - game.day + 1,
              } : null}
              tourPoster={game.tourHistory.length > 0 ? {
                regionLabel: tourRegionOf(game.tourHistory[game.tourHistory.length - 1]!.region).label,
                groupName: game.groupName,
                recent: game.day - game.tourHistory[game.tourHistory.length - 1]!.day <= 14,
              } : null}
              teleport={teleport}
              joystickRef={joystickRef}
              onPrompt={setPrompt}
              onInteract={handleInteract}
              onPlayerPos={(x, z) => setPlayerPos((prev) =>
                Math.abs(prev.x - x) > 0.4 || Math.abs(prev.z - z) > 0.4 ? { x, z } : prev)}
            />
          </div>

          {/* 목표 배너 */}
          {objectiveText && !paused && (
            <div className="absolute inset-x-3 top-2 z-10 flex items-center gap-2 rounded-full bg-[#2b2430]/82 py-1.5 pr-1.5 pl-3.5 text-white shadow-lg backdrop-blur-sm">
              <Sparkles size={15} className="shrink-0 text-[#ffd166]" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] leading-tight font-bold">{objectiveText}</p>
                {objectiveSub && (
                  <button type="button" aria-label={`${objectiveSub} · 퀘스트와 목표 열기`}
                    onClick={() => setPanel(claimableQuest || trackedQuest ? "quest" : storyReadyMember ? "schedule" : "goals")}
                    className="mt-0.5 block max-w-full truncate text-left text-[11px] leading-tight font-bold text-[#ffd166] active:scale-95">
                    {objectiveSub}
                  </button>
                )}
              </div>
              {game.candidate && !performing && (
                <button type="button" onClick={() => handleInteract("candidate")}
                  className="shrink-0 rounded-full bg-[#ff5a76] px-3 py-1 font-display text-[13px] active:scale-95">
                  말 걸기
                </button>
              )}
              {objective === "scout" && (
                <button type="button" onClick={() => scout()}
                  className="shrink-0 rounded-full bg-[#ff5a76] px-3 py-1 font-display text-[13px] active:scale-95">
                  탐색 {candidateDistrict.cost}만원
                </button>
              )}
              {objective === "train" && (
                <button type="button" onClick={() => setPanel("schedule")}
                  className="shrink-0 rounded-full bg-[#ff5a76] px-3 py-1 font-display text-[13px] active:scale-95">
                  연습시키기
                </button>
              )}
              {(objective === "stage" || objective === "album") && (
                <button type="button" onClick={() => setPanel("stage")}
                  className="shrink-0 rounded-full bg-[#ff5a76] px-3 py-1 font-display text-[13px] active:scale-95">
                  {objective === "album" ? "앨범 발매" : "무대 가기"}
                </button>
              )}
              {objective === "grow" && (
                <button type="button" onClick={() => setPanel("minigame")}
                  className="shrink-0 rounded-full bg-[#ff5a76] px-3 py-1 font-display text-[13px] active:scale-95">
                  미니게임
                </button>
              )}
            </div>
          )}

          {/* 미니맵 (상시) */}
          {!paused && (
            <button type="button" aria-label="미니맵 열기" onClick={() => { setMenuOpen(false); setPanel("map"); }}
              className="absolute top-[88px] left-2 z-10 h-[64px] w-[92px] overflow-hidden rounded-2xl border-2 border-white/70 bg-[#2b2430]/72 shadow backdrop-blur-sm active:scale-95">
              {ZONES.map((z) => (
                <span key={z.id} aria-hidden className="absolute h-1.5 w-1.5 rounded-full"
                  style={{
                    left: `${((z.x + 50) / 100) * 100}%`, top: `${((z.z + 17) / 49) * 100}%`,
                    background: z.color, transform: "translate(-50%,-50%)",
                  }} />
              ))}
              {game.candidate && (
                <span aria-hidden className="absolute h-2.5 w-2.5 animate-ping rounded-full bg-[#ffd166]"
                  style={{ left: `${((candidateDistrict.x + 50) / 100) * 100}%`, top: `${((candidateDistrict.z + 17) / 49) * 100}%`, transform: "translate(-50%,-50%)" }} />
              )}
              <span aria-hidden className="absolute h-2.5 w-2.5 rounded-full border-2 border-white bg-[#ff5a76] shadow"
                style={{ left: `${((playerPos.x + 50) / 100) * 100}%`, top: `${((playerPos.z + 17) / 49) * 100}%`, transform: "translate(-50%,-50%)" }} />
              <span className="absolute bottom-0.5 left-1.5 text-[9px] font-bold text-white/85">월드맵</span>
            </button>
          )}

          {/* 접이식 메뉴 + 탐색 (상시 버튼 최소화) */}
          {!paused && (
            <nav className="absolute top-[88px] right-2 z-20 flex flex-col items-end gap-1.5" aria-label="빠른 메뉴">
              <button type="button" aria-label={menuOpen ? "메뉴 닫기" : "메뉴 열기"} aria-expanded={menuOpen}
                onClick={() => { sound(sfx.pop); setMenuOpen(!menuOpen); }}
                className="relative flex items-center gap-1 rounded-full bg-[#2b2430]/88 px-3 py-2 text-[12px] font-bold text-white shadow backdrop-blur-sm active:scale-95">
                {menuOpen ? <X size={16} aria-hidden /> : <Menu size={16} aria-hidden />} 메뉴
                {(nextChapter || claimableQuest || claimableGoal || game.offers.length > 0 || storyReadyMember) && !menuOpen && <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-[#ffd166]" aria-hidden />}
              </button>
              <button type="button" aria-label={`길거리 후보 탐색, ${candidateDistrict.label} ${candidateDistrict.cost}만원`}
                onClick={() => { setMenuOpen(false); scout(); }}
                className="relative flex items-center gap-1 rounded-full bg-white/92 px-3 py-2 text-[12px] font-bold text-[#5c4a58] shadow backdrop-blur-sm active:scale-95">
                <Search size={15} className="text-[#7c5cff]" aria-hidden /> 탐색 {candidateDistrict.cost}만원
                {game.candidate && <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-[#ff5a76]" aria-hidden />}
              </button>
              {menuOpen && (
                <div className="pop-in grid w-[252px] grid-cols-3 gap-1.5 rounded-3xl bg-white/95 p-2 shadow-xl backdrop-blur-sm" role="group" aria-label="메뉴 항목">
                  {([
                    { key: "desk" as const, label: "경영", icon: ReceiptText, hot: false },
                    { key: "schedule" as const, label: storyReadyMember ? "스케줄!" : "스케줄", icon: Users, hot: !!storyReadyMember },
                    { key: "stage" as const, label: "무대", icon: Crown, hot: false },
                    { key: "story" as const, label: nextChapter ? "스토리!" : "스토리", icon: BookOpen, hot: !!nextChapter },
                    { key: "minigame" as const, label: "미니게임", icon: Gamepad2, hot: false },
                    { key: "map" as const, label: "지도", icon: MapIcon, hot: false },
                    { key: "company" as const, label: "회사", icon: Shirt, hot: false },
                    { key: "collection" as const, label: "도감", icon: Trophy, hot: false },
                    { key: "quest" as const, label: claimableQuest ? "퀘스트!" : "퀘스트", icon: ScrollText, hot: !!claimableQuest },
                    { key: "goals" as const, label: claimableGoal ? "목표!" : "목표", icon: Target, hot: !!claimableGoal },
                    { key: "decorate" as const, label: "꾸미기", icon: Palette, hot: false },
                    { key: "fun" as const, label: "즐길거리", icon: PartyPopper, hot: false },
                    { key: "offers" as const, label: game.offers.length > 0 ? `섭외 ${game.offers.length}!` : "섭외", icon: Megaphone, hot: game.offers.length > 0 },
                    { key: "fandom" as const, label: game.debuted && daysToChart(game.day) <= 1 ? "팬덤·차트!" : "팬덤", icon: Heart, hot: game.debuted && daysToChart(game.day) <= 1 },
                    { key: "broadcast" as const, label: game.cfBillboard ? "방송·투어!" : "방송·투어", icon: Tv, hot: !!game.cfBillboard },
                  ]).map(({ key, label, icon: Icon, hot }) => (
                    <button key={key} type="button" aria-label={`${label} 열기`}
                      onClick={() => { sound(sfx.pop); setMenuOpen(false); setPanel(key); }}
                      className={`flex items-center gap-1 rounded-2xl px-2 py-2.5 text-[12px] font-bold whitespace-nowrap active:scale-95 ${hot ? "bg-[#ffd166] text-[#7a4d00]" : "bg-[#fff6ec] text-[#5c4a58]"}`}>
                      <Icon size={16} className={hot ? "" : "text-[#ff5a76]"} aria-hidden /> {label}
                    </button>
                  ))}
                </div>
              )}
            </nav>
          )}

          {/* 조이스틱 */}
          <div className="absolute bottom-4 left-4 z-10">
            <div {...joyHandlers} role="application" aria-label="가상 조이스틱: 드래그해서 대표 캐릭터 이동"
              className="relative h-[124px] w-[124px] touch-none rounded-full border-2 border-white/60 bg-[#2b2430]/28 shadow-lg backdrop-blur-[2px]">
              <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[10px] font-bold text-white/80" aria-hidden>▲</span>
              <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] font-bold text-white/80" aria-hidden>▼</span>
              <span className="absolute top-1/2 left-2 -translate-y-1/2 text-[10px] font-bold text-white/80" aria-hidden>◀</span>
              <span className="absolute top-1/2 right-2 -translate-y-1/2 text-[10px] font-bold text-white/80" aria-hidden>▶</span>
              <div className="absolute top-1/2 left-1/2 flex h-14 w-14 items-center justify-center rounded-full bg-white/92 shadow-md"
                style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} aria-hidden>
                <Footprints size={24} className="text-[#ff5a76]" aria-hidden />
              </div>
            </div>
          </div>

          {/* 상호작용 + 날짜 진행 */}
          <div className="absolute right-3 bottom-4 z-10 flex flex-col items-end gap-2 pb-safe">
            {prompt && !paused && (
              <button type="button" onClick={() => handleInteract(prompt.id)}
                aria-label={prompt.label}
                className="pop-in flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] px-4 py-3 font-display text-[15px] text-white shadow-[0_8px_22px_rgba(255,90,118,0.55)] active:scale-95">
                <MessageCircle size={19} aria-hidden /> {prompt.label}
              </button>
            )}
            <div className="flex gap-1.5">
              <button type="button" onClick={() => nextDay(7)} disabled={game.gameOver}
                aria-label="7일 진행하기"
                className="rounded-full bg-[#2b2430]/88 px-3.5 py-2.5 font-display text-[13px] text-white shadow backdrop-blur-sm active:scale-95 disabled:opacity-45">
                7일 진행
              </button>
              <button type="button" onClick={() => nextDay(1)} disabled={game.gameOver}
                aria-label="하루 넘기기"
                className="flex items-center gap-1 rounded-full bg-[#2b2430] px-4 py-2.5 font-display text-[14px] text-white shadow-lg active:scale-95 disabled:opacity-45">
                <CalendarDays size={16} className="text-[#ffb8c5]" aria-hidden /> 하루 넘기기
                {game.debuted && incomeToday > 0 && <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[11px]">+{incomeToday}만원</span>}
              </button>
            </div>
          </div>

          {!prompt && !paused && (
            <p className="pointer-events-none absolute bottom-[9.75rem] left-1/2 z-[5] -translate-x-1/2 rounded-full bg-[#2b2430]/55 px-3 py-1 text-[11px] font-bold whitespace-nowrap text-white/92">
              조이스틱 · WASD · 바닥 터치로 이동, 가까이 가면 말 걸기
            </p>
          )}

          {/* 패널 */}
          {panel && (
            <>
              <button type="button" aria-label="패널 닫기" onClick={() => setPanel(null)}
                className="absolute inset-0 z-20 bg-[#2b2430]/30" />
              <section aria-label={panelTitle[panel]}
                className="absolute inset-x-0 bottom-0 z-30 max-h-[76%] overflow-y-auto rounded-t-[28px] bg-[#fffaf3] shadow-[0_-10px_40px_rgba(43,36,48,0.35)]">
                <div className="sticky top-0 z-10 flex items-center gap-2 bg-[#fffaf3]/95 px-4 pt-3 pb-2 backdrop-blur-sm">
                  <h2 className="font-display text-[18px]">{panelTitle[panel]}</h2>
                  <button type="button" aria-label="닫기" onClick={() => setPanel(null)}
                    className="ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#ffe0e8] text-[#e5484d] active:scale-90">
                    <X size={18} aria-hidden />
                  </button>
                </div>
                <div className="px-3.5 pb-6">
                  {panel === "desk" && (
                    <DeskPanel game={game} nextBillTotal={nextBillTotal} onNextDay={nextDay} />
                  )}
                  {panel === "schedule" && (
                    <SchedulePanel game={game} onSchedule={setSchedule} onCounsel={counsel}
                      onStory={(memberId) => { setPanel(null); setMemberStoryId(memberId); }} />
                  )}
                  {panel === "stage" && (
                    <StagePanel
                      game={game} alb={alb} incomeToday={incomeToday}
                      debutReady={debutReady} albumCooldown={albumCooldown}
                      groupDraft={groupDraft} setGroupDraft={setGroupDraft}
                      onDebut={debut} onRelease={releaseAlbum}
                      performing={performing}
                      onTogglePerformance={() => {
                        if (performing) stopPerformance();
                        else { setPanel(null); startPerformance(32); showToast("군무 공연 시작! 무대를 보세요"); }
                      }}
                    />
                  )}
                  {panel === "candidate" && game.candidate && (
                    <CandidatePanel candidate={game.candidate} onStart={startNegotiation} onGiveUp={giveUpCandidate} />
                  )}
                  {panel === "negotiation" && game.candidate && game.negotiation && (
                    <NegotiationPanel candidate={game.candidate} negotiation={game.negotiation} duel={negDuel}
                      onChoose={chooseNegotiation} onGiveUp={giveUpCandidate} />
                  )}
                  {panel === "story" && (
                    <StoryPanel game={game} unlocked={storyUnlocked}
                      onStart={(ch) => { setPanel(null); setStoryScene({ chapter: ch, line: 0 }); }} />
                  )}
                  {panel === "minigame" && (
                    <MiniHubPanel game={game} memberId={miniMemberId} setMemberId={setMiniMemberId}
                      onPlay={(kind) => { setPanel(null); setMiniGame(kind); }}
                      onAudition={startAudition} onScout={scout} />
                  )}
                  {panel === "map" && (
                    <MapPanel game={game} playerPos={playerPos} timePhase={timePhase} weather={weather}
                      onZone={goZone}
                      onTime={setPhaseManually} onWeather={setWeather} />
                  )}
                  {panel === "offers" && (
                    <OffersPanel game={game} onAccept={acceptOffer} onDecline={declineOffer} onManualPromo={manualPromo} />
                  )}
                  {panel === "fandom" && (
                    <FandomPanel game={game} onFansign={holdFansign} onProduce={produceMerch} />
                  )}
                  {panel === "broadcast" && (
                    <BroadcastPanel
                      game={{
                        day: game.day, money: game.money, debuted: game.debuted, groupName: game.groupName,
                        fame: game.fame, teamFandom: teamFandom(game), manager: game.staff.manager,
                        members: game.members,
                        lastTalkShowDay: game.lastTalkShowDay, talkShowCount: game.talkShowCount,
                        cfBillboard: game.cfBillboard, cfShootCount: game.cfShootCount,
                        lastTourDay: game.lastTourDay, tourCount: game.tourCount,
                        tourHistory: game.tourHistory, tourRegionFandom: game.tourRegionFandom,
                        merchStockTotal: MERCH_ITEMS.reduce((sum, item) => sum + (game.merchStock[item.id] ?? 0), 0),
                      }}
                      onStartTalkShow={startTalkShow}
                      onAudition={startAudition}
                      onStartTour={startTour}
                      onGoBillboard={goBillboard}
                    />
                  )}
                  {panel === "company" && (
                    <CompanyPanel game={game} onStaff={buyStaff} onFacility={buyFacility}
                      onOutfit={buyOutfit} onStrategy={setStrategy} onMoveBuilding={moveBuilding} />
                  )}
                  {panel === "collection" && (
                    <CollectionPanel game={game} missions={missions} endingProgress={endingProgress}
                      onClaimEnding={claimEnding} onClaimMission={claimMission} />
                  )}
                  {panel === "quest" && (
                    <QuestPanel offers={questOffers(game)} active={questViewsNow}
                      completedCount={game.completedQuests.length} trackedId={game.trackedQuestId}
                      onAccept={acceptQuest}
                      onTrack={(id) => setGame({ ...game, trackedQuestId: id })}
                      onAbandon={abandonQuest} onClaim={claimQuest}
                      onGo={(zoneId) => goZone(zoneId)} />
                  )}
                  {panel === "goals" && (
                    <GoalsPanel goals={goalsNow} onClaim={claimGoal} />
                  )}
                  {panel === "decorate" && (
                    <DecoratePanel money={game.money}
                      interiorOwned={game.interiorOwned} interiorEquipped={game.interiorEquipped}
                      accessoriesOwned={game.accessoriesOwned} equippedAccessory={game.equippedAccessory}
                      stageOwned={game.stageOwned} stageEquipped={game.stageEquipped}
                      outfits={game.outfits} equippedOutfit={game.equippedOutfit}
                      onInterior={buyInterior} onAccessory={buyAccessory}
                      onStage={buyStageOption} onOutfit={buyOutfit} />
                  )}
                  {panel === "fun" && (
                    <FunPanel key={funNonce} money={game.money} members={game.members}
                      photocards={game.photocards} goods={game.goods}
                      festival={festivalForDay(game.day)}
                      festivalClaimed={game.festivalClaimed.includes(festivalForDay(game.day).periodKey)}
                      initialTab={funTab}
                      onPlayMemory={() => { setPanel(null); setMiniGame("memory"); }}
                      onOpenMiniHub={() => setPanel("minigame")}
                      onPhoto={takePhoto} onCafe={cafeOrder} onGoods={buyGoods}
                      onPack={buyPhotocardPack} onFestival={joinFestival} />
                  )}
                </div>
              </section>
            </>
          )}
        </div>

        {storyScene && (
          <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#2b2430]/45 p-4 backdrop-blur-[2px]">
            <div className="modal-in w-full max-w-[420px] rounded-[28px] bg-white p-5 shadow-2xl" role="dialog" aria-label={storyScene.chapter.title}>
              <p className="font-display text-[13px] text-[#ff5a76]">{storyScene.chapter.title}</p>
              <div className="mt-2 min-h-[96px]">
                <p className="text-[12px] font-bold text-[#8a7a88]">{storyScene.chapter.lines[storyScene.line]?.speaker}</p>
                <p className="mt-1 text-[16px] leading-relaxed font-bold text-[#2b2430]">{storyScene.chapter.lines[storyScene.line]?.text}</p>
              </div>
              <div className="mb-3 flex gap-1" aria-hidden>
                {storyScene.chapter.lines.map((_, i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= storyScene.line ? "bg-[#ff5a76]" : "bg-[#f0ddcf]"}`} />
                ))}
              </div>
              {storyScene.line < storyScene.chapter.lines.length - 1 ? (
                <button type="button" onClick={() => setStoryScene({ ...storyScene, line: storyScene.line + 1 })}
                  className="w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white active:scale-95">
                  다음 대사
                </button>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-center text-[12.5px] font-bold text-[#8a7a88]">대표님의 선택은?</p>
                  {storyScene.chapter.choices.map((choice, i) => (
                    <button key={i} type="button" onClick={() => chooseStory(i)}
                      className="rounded-2xl border-2 border-[#f0ddcf] bg-[#fffaf3] px-3.5 py-3 text-left text-[14px] font-bold text-[#5c4a58] active:scale-[0.98] active:border-[#ff5a76]">
                      {choice.label}
                    </button>
                  ))}
                </div>
              )}
              <button type="button" onClick={() => setStoryScene(null)} className="mt-2 w-full py-1 text-[12.5px] font-bold text-[#8a7a88] active:scale-95">
                나중에 보기
              </button>
            </div>
          </div>
        )}

        {eventModal && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#2b2430]/45 p-5 backdrop-blur-[2px]">
            <div className="modal-in w-full max-w-[360px] rounded-[28px] bg-white p-5 shadow-2xl" role="dialog" aria-label={eventModal.title}>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${eventModal.kind === "기회" ? "bg-[#2bb3a3]" : eventModal.kind === "고민" ? "bg-[#7c5cff]" : "bg-[#f59e0b]"}`}>
                {eventModal.kind} 이벤트
              </span>
              <h2 className="mt-2 font-display text-[21px]">{eventModal.title}</h2>
              <p className="mt-1 text-[14px] leading-relaxed text-[#5c4a58]">{eventModal.body}</p>
              <div className="mt-4 flex flex-col gap-2">
                {eventModal.choices.map((choice, i) => (
                  <button key={i} type="button" onClick={() => chooseEvent(i)}
                    className="rounded-2xl border-2 border-[#f0ddcf] bg-[#fffaf3] px-3.5 py-3 text-left text-[14px] font-bold text-[#5c4a58] active:scale-[0.98] active:border-[#ff5a76]">
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {miniGame === "rhythm" && (
          <RhythmGame memberName={game.members.find((m) => m.id === miniMemberId)?.name ?? game.members[0]?.name ?? "멤버"}
            onFinish={(r) => finishMini("rhythm", r)} onClose={() => setMiniGame(null)} />
        )}
        {miniGame === "vocal" && (
          <VocalGame memberName={game.members.find((m) => m.id === miniMemberId)?.name ?? game.members[0]?.name ?? "멤버"}
            onFinish={(r) => finishMini("vocal", r)} onClose={() => setMiniGame(null)} />
        )}
        {miniGame === "fan" && (
          <FanGame groupName={game.groupName}
            onFinish={(r) => finishMini("fan", r)} onClose={() => setMiniGame(null)} />
        )}
        {miniGame === "memory" && (
          <MemoryGame onFinish={(r) => finishMini("memory", r)} onClose={() => setMiniGame(null)} />
        )}

        {audition && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#2b2430]/50 p-4 backdrop-blur-[2px]">
            <div className="modal-in max-h-[88%] w-full max-w-[400px] overflow-y-auto rounded-[28px] bg-[#fffaf3] p-4 shadow-2xl" role="dialog" aria-label="방송국 오디션">
              <h2 className="font-display text-[20px]">방송국 오디션</h2>
              <p className="text-[12.5px] text-[#8a7a88]">후보 3명 중 한 명을 골라 영입 심리전을 시작하세요. 능력치와 성장 잠재력은 영입 후 공개돼요.</p>
              <div className="mt-3 flex flex-col gap-2">
                {audition.map((c) => (
                  <button key={c.id} type="button" onClick={() => pickAudition(c)}
                    aria-label={`${c.name} 후보 선택`}
                    className="flex items-center gap-3 rounded-3xl bg-white p-3 text-left shadow active:scale-[0.98]">
                    <PersonAvatar look={c.look} size={62} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <b className="font-display text-[17px]">{c.name}</b>
                        <span className="text-[12px] font-bold text-[#8a7a88]">{c.age}세 · {genderLabel(c.look)} 후보 · {c.personality} · {c.interest}</span>
                        <span className="rounded-full bg-[#2b2430] px-2 py-0.5 text-[11px] font-bold text-[#ffd166]">잠재력 ???</span>
                      </span>
                      <span className="mt-0.5 block text-[12.5px] text-[#5c4a58]">
                        {PERSONALITIES[c.personality]!.desc}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setAudition(null)} className="mt-3 w-full py-1 text-[12.5px] font-bold text-[#8a7a88] active:scale-95">
                오디션 종료 (비용은 환불되지 않아요)
              </button>
            </div>
          </div>
        )}

        {npcTalk && (
          <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#2b2430]/40 p-4 backdrop-blur-[2px]">
            <div className="modal-in w-full max-w-[400px] rounded-[28px] bg-white p-5 shadow-2xl" role="dialog" aria-label={`${npcTalk.name}와 대화`}>
              <p className="text-[12px] font-bold text-[#8a7a88]">{npcTalk.name} · {npcTalk.role}</p>
              <p className="mt-1 text-[16px] leading-relaxed font-bold">“{npcTalk.line}”</p>
              <p className="mt-2 rounded-2xl bg-[#f3efff] px-3 py-2 text-[13px] text-[#5b4a8a]"><b>힌트:</b> {npcTalk.hint}</p>
              {(() => {
                const offer = questOffers(game).find((o) => o.giver.startsWith(npcTalk.name));
                const active = questViewsNow.find((v) => v.quest.giver.startsWith(npcTalk.name));
                if (!offer && !active) return null;
                return (
                  <div className="mt-2 rounded-2xl bg-[#fff0f4] px-3 py-2.5">
                    <p className="text-[12px] font-bold text-[#e5484d]">서브 퀘스트 · {offer?.title ?? active?.quest.title}</p>
                    <p className="mt-0.5 text-[12.5px] text-[#5c4a58]">{offer?.desc ?? active?.quest.desc}</p>
                    {offer && (
                      <button type="button" aria-label={`${offer.title} 퀘스트 수락`}
                        onClick={() => { acceptQuest(offer.id); setNpcTalk(null); setPanel("quest"); }}
                        className="mt-2 w-full rounded-full bg-[#ff5a76] py-2 font-display text-[14px] text-white active:scale-95">
                        의뢰 수락하기 · 보상 {offer.rewardText}
                      </button>
                    )}
                    {active && (
                      <button type="button" aria-label={active.done ? `${active.quest.title} 보상 받기` : "퀘스트 진행도 보기"}
                        onClick={() => { setNpcTalk(null); if (active.done) claimQuest(active.quest.id); else setPanel("quest"); }}
                        className="mt-2 w-full rounded-full bg-[#7c5cff] py-2 font-display text-[14px] text-white active:scale-95">
                        {active.done ? "완료! 보상 받기" : `진행 중 ${Math.min(active.progress, active.quest.target)}/${active.quest.target} · 퀘스트 로그 보기`}
                      </button>
                    )}
                  </div>
                );
              })()}
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => {
                    setNpcTalk(null);
                    if (game.debuted) {
                      setGame({ ...game, ...withFandomGain(game, 2) });
                      showToast("팬과 인사했어요. 팬덤 +2");
                    } else showToast("좋은 정보 고마워요!");
                  }}
                  className="flex-1 rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-2.5 font-display text-[15px] text-white active:scale-95">
                  반갑게 인사하기
                </button>
                <button type="button" onClick={() => setNpcTalk(null)}
                  className="rounded-full bg-[#fdf1e7] px-4 py-2.5 font-bold text-[#8a7a88] active:scale-95">닫기</button>
              </div>
            </div>
          </div>
        )}

        {endingModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2430]/65 p-5 backdrop-blur-sm">
            <div className="modal-in w-full max-w-[360px] rounded-[32px] bg-gradient-to-b from-[#fff6ec] to-[#ffe9f0] p-6 text-center shadow-2xl" role="dialog" aria-label="엔딩 달성">
              <Trophy size={56} className="float-slow mx-auto text-[#f59e0b]" aria-hidden />
              <h2 className="mt-2 font-display text-[26px]">{ENDINGS.find((e) => e.id === endingModal)?.title}</h2>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[#5c4a58]">{ENDINGS.find((e) => e.id === endingModal)?.desc}</p>
              <p className="mt-3 rounded-2xl bg-white/70 px-3 py-2 text-[13px] font-bold text-[#5c4a58]">
                {dateLabel(game.day)} · 인지도 {Math.floor(game.fame)} · 팬덤 {Math.floor(game.fandom)} · 앨범 {game.albums.length}장
              </p>
              <button type="button" onClick={() => setEndingModal(null)}
                className="mt-4 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white active:scale-95">
                샌드박스로 계속 플레이
              </button>
            </div>
          </div>
        )}

        {memberStoryId && (() => {
          const member = game.members.find((m) => m.id === memberStoryId);
          if (!member) return null;
          return (
            <MemberStoryModal member={member} scene={storySceneFor(member, game.debuted)}
              onChoose={chooseMemberStory} onClose={() => setMemberStoryId(null)} />
          );
        })()}

        {chartNotice && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#2b2430]/50 p-5 backdrop-blur-[2px]">
            <div className="modal-in max-h-[92%] w-full max-w-[360px] overflow-y-auto rounded-[32px] bg-white p-5 shadow-2xl" role="dialog" aria-label={`주간 차트 ${chartNotice.week}주차 발표`}>
              <p className="flex items-center justify-center gap-1.5 text-center font-display text-[13px] text-[#f59e0b]">
                <Trophy size={16} aria-hidden /> 주간 차트 {chartNotice.week}주차 발표
              </p>
              <h2 className="mt-1 text-center font-display text-[26px]">
                {game.groupName} {chartNotice.rank}위!
              </h2>
              <p className="text-center text-[13px] font-bold text-[#8a7a88]">
                {chartNotice.score}점 · 앨범 {chartNotice.albumScore} · 홍보 {chartNotice.promoDays}일 · 팬덤 +{chartNotice.fandomGain} · 인지도 +{chartNotice.fameGain}
              </p>
              <ol className="mt-3 space-y-1.5" aria-label="주간 차트 순위">
                {chartNotice.entries.map((entry) => (
                  <li key={entry.name} className={`flex items-center gap-2.5 rounded-2xl px-3 py-2 ${entry.isPlayer ? "bg-[#fff0f4] ring-2 ring-[#ff5a76]" : "bg-[#fdf1e7]"}`}>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-[15px] text-white ${entry.rank === 1 ? "bg-[#f59e0b]" : "bg-[#8a7a88]"}`} aria-hidden>{entry.rank}</span>
                    <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{entry.name}{entry.isPlayer ? " (우리 팀)" : ""}</span>
                    <span className="font-display text-[16px]">{entry.score}점</span>
                  </li>
                ))}
              </ol>
              <p className="mt-3 rounded-2xl bg-[#fff6ec] px-3 py-2 text-center text-[13.5px] font-bold text-[#7a5c3e]">
                순위 보상 +{fmtMoney(chartNotice.rewardMoney)} · 인지도 +{chartNotice.rewardFame} · 팬덤 +{chartNotice.rewardFandom}
              </p>
              <button type="button" onClick={() => setChartNotice(null)} aria-label="차트 결과 확인"
                className="mt-4 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white active:scale-95">
                확인했어요
              </button>
            </div>
          </div>
        )}

        {talkShowMemberId && (() => {
          const member = game.members.find((m) => m.id === talkShowMemberId);
          if (!member) return null;
          return (
            <TalkShowModal member={member} groupName={game.groupName}
              onFinish={finishTalkShow} onClose={() => setTalkShowMemberId(null)} />
          );
        })()}

        {cfShootOfferId && (() => {
          const offer = game.offers.find((o) => o.id === cfShootOfferId);
          const member = offer ? game.members.find((m) => m.id === offer.memberId) : undefined;
          if (!offer || !member) return null;
          return (
            <CfShootModal member={member} brand={offer.brand}
              baseReward={offer.reward} baseFandom={offer.fandomGain}
              onFinish={finishCfShoot} onClose={() => setCfShootOfferId(null)} />
          );
        })()}

        {tourPending && (
          <TourEventModal region={tourRegionOf(tourPending)} groupName={game.groupName}
            avgStats={{
              vocal: game.members.reduce((sum, m) => sum + m.vocal, 0) / Math.max(1, game.members.length),
              dance: game.members.reduce((sum, m) => sum + m.dance, 0) / Math.max(1, game.members.length),
              charm: game.members.reduce((sum, m) => sum + m.charm, 0) / Math.max(1, game.members.length),
            }}
            merchStockTotal={MERCH_ITEMS.reduce((sum, item) => sum + (game.merchStock[item.id] ?? 0), 0)}
            onChoose={finishTourChoice} />
        )}

        {toast && (
          <div role="status" className="toast-in fixed bottom-44 left-1/2 z-40 max-w-[92vw] -translate-x-1/2 rounded-full bg-[#2b2430]/94 px-4 py-2 text-center text-[13px] font-bold text-white shadow-lg">
            {toast}
          </div>
        )}

        {reveal && (
          <PotentialReveal
            member={reveal.member}
            stage={reveal.stage}
            onOpen={() => {
              const rank = potentialRank(reveal.member.potential);
              sound(rank === "S" ? sfx.revealS : rank === "A" ? sfx.revealA : rank === "B" ? sfx.revealB : sfx.revealC);
              setReveal({ ...reveal, stage: "open" });
            }}
            onClose={() => { setReveal(null); startPerformance(20); }}
          />
        )}

        {resultMsg && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#2b2430]/35 p-6">
            <div className={`modal-in w-full max-w-[320px] rounded-[32px] p-6 text-center shadow-2xl ${resultMsg.ok ? "bg-[#e6f8f3]" : "bg-[#ffe9ec]"}`} role="dialog" aria-label={resultMsg.title}>
              {resultMsg.ok
                ? <Heart size={46} className="float-slow mx-auto text-[#ff5a76]" fill="#ff5a76" aria-hidden />
                : <MessageCircle size={46} className="mx-auto text-[#e5484d]" aria-hidden />}
              <h2 className="mt-2 font-display text-2xl">{resultMsg.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5c4a58]">{resultMsg.body}</p>
              <button type="button" onClick={() => setResultMsg(null)}
                className="mt-4 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-lg text-white active:scale-95">
                확인
              </button>
            </div>
          </div>
        )}

        {billNotice && !game.gameOver && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#2b2430]/45 p-6 backdrop-blur-[2px]">
            <div className="modal-in w-full max-w-[320px] rounded-[32px] bg-white p-6 text-center shadow-2xl" role="dialog" aria-label="월 납부 내역">
              <ReceiptText size={50} className="float-slow mx-auto text-[#f59e0b]" aria-hidden />
              <h2 className="mt-2 font-display text-2xl">{dateLabel(billNotice.day)} 월 납부</h2>
              <div className="mt-3 space-y-1.5 rounded-3xl bg-[#fff6ec] p-3.5 text-left text-[14px] font-bold text-[#5c4a58]">
                <p className="flex justify-between"><span>사무실 임대료·공과금</span><span>-{fmtMoney(billNotice.rent)}</span></p>
                <p className="flex justify-between"><span>멤버 생활비 ({game.members.length}명)</span><span>-{fmtMoney(billNotice.living)}</span></p>
                <p className="flex justify-between border-t border-[#f0ddcf] pt-1.5 text-[#e5484d]"><span>합계</span><span>-{fmtMoney(billNotice.total)}</span></p>
                <p className="flex justify-between"><span>남은 자산</span><span>{fmtMoney(game.money)}</span></p>
              </div>
              <button type="button" onClick={() => setBillNotice(null)}
                className="mt-4 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-lg text-white active:scale-95">
                확인했어요
              </button>
            </div>
          </div>
        )}

        {confirmReset && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#2b2430]/45 p-6 backdrop-blur-[2px]">
            <div className="modal-in w-full max-w-[320px] rounded-[32px] bg-white p-6 text-center shadow-2xl" role="dialog" aria-label="새 게임 확인">
              <h2 className="font-display text-2xl">새 기획사로 시작할까요?</h2>
              <p className="mt-1 text-sm text-[#8a7a88]">지금까지 키운 멤버와 기록이 사라져요.</p>
              <div className="mt-5 flex gap-2">
                <button type="button" onClick={() => setConfirmReset(false)} className="flex-1 rounded-full bg-[#ffe0e8] py-2.5 font-bold text-[#e5484d] active:scale-95">계속 키우기</button>
                <button type="button" onClick={() => void resetGame()} className="flex-1 rounded-full bg-[#2b2430] py-2.5 font-bold text-white active:scale-95">새 게임</button>
              </div>
            </div>
          </div>
        )}

        {confirmScout !== null && game.candidate && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#2b2430]/45 p-6 backdrop-blur-[2px]">
            <div className="modal-in w-full max-w-[330px] rounded-[32px] bg-white p-6 text-center shadow-2xl" role="dialog" aria-label="탐색 중복 확인">
              <Search size={44} className="float-slow mx-auto text-[#7c5cff]" aria-hidden />
              <h2 className="mt-2 font-display text-2xl">후보를 바꿀까요?</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5c4a58]">
                아직 <b>{game.candidate.name}</b>({game.candidate.age}세) 후보가 기다리고 있어요. 잠재력은 영입해야 알 수 있어요.
                새로 탐색하면 이 후보는 떠나고, {(DISTRICTS[confirmScout] ?? candidateDistrict).label} 탐색 비용{" "}
                <b>{(DISTRICTS[confirmScout] ?? candidateDistrict).cost}만원</b>이 다시 빠져요.
              </p>
              <div className="mt-5 flex gap-2">
                <button type="button" onClick={() => setConfirmScout(null)}
                  className="flex-1 rounded-full bg-[#ffe0e8] py-2.5 font-bold text-[#e5484d] active:scale-95">
                  {game.candidate.name} 유지
                </button>
                <button type="button" onClick={() => scout(confirmScout, true)}
                  className="flex-1 rounded-full bg-[#2b2430] py-2.5 font-bold text-white active:scale-95">
                  새로 탐색
                </button>
              </div>
            </div>
          </div>
        )}

        {game.gameOver && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2430]/70 p-6 backdrop-blur-sm">
            <div className="modal-in w-full max-w-[340px] rounded-[32px] bg-white p-6 text-center shadow-2xl" role="dialog" aria-label="게임 오버">
              <Building2 size={54} className="mx-auto text-[#8a7a88]" aria-hidden />
              <h2 className="mt-2 font-display text-3xl text-[#e5484d]">게임 오버</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5c4a58]">
                자산이 {fmtMoney(game.money)}까지 떨어져 기획사가 문을 닫았어요.
                임대료와 생활비를 감당하려면 데뷔와 앨범 수익이 필요해요.
              </p>
              <div className="mt-4 grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-2xl bg-[#fff6ec] py-2">
                  <p className="text-[11px] font-bold text-[#8a7a88]">운영 기간</p>
                  <p className="font-display text-[16px]">{game.day}일</p>
                </div>
                <div className="rounded-2xl bg-[#fff6ec] py-2">
                  <p className="text-[11px] font-bold text-[#8a7a88]">멤버</p>
                  <p className="font-display text-[16px]">{game.members.length}명</p>
                </div>
                <div className="rounded-2xl bg-[#fff6ec] py-2">
                  <p className="text-[11px] font-bold text-[#8a7a88]">총 수익</p>
                  <p className="font-display text-[16px]">{fmtMoney(game.totalEarned)}</p>
                </div>
              </div>
              <button type="button" onClick={() => void resetGame()}
                className="mt-5 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-lg text-white shadow-[0_6px_18px_rgba(255,90,118,0.45)] active:scale-95">
                새 기획사로 다시 시작
              </button>
            </div>
          </div>
        )}
      </div>
    </OneScreen>
  );
}

// ---------- panels ----------
function DeskPanel({ game, nextBillTotal, onNextDay }: {
  game: GameState; nextBillTotal: number; onNextDay: (days: number) => void;
}) {
  return (
    <div>
      <div className="grid grid-cols-3 gap-1.5 text-center">
        <div className="rounded-2xl bg-white py-2 shadow-sm">
          <p className="text-[11px] font-bold text-[#8a7a88]">자산</p>
          <p className="font-display text-[16px]">{fmtMoney(game.money)}</p>
        </div>
        <div className="rounded-2xl bg-white py-2 shadow-sm">
          <p className="text-[11px] font-bold text-[#8a7a88]">다음 납부</p>
          <p className="font-display text-[16px]">{fmtMoney(nextBillTotal)}</p>
          <p className="text-[11px] font-bold text-[#f59e0b]">{daysToBill(game.day)}일 뒤</p>
        </div>
        <div className="rounded-2xl bg-white py-2 shadow-sm">
          <p className="text-[11px] font-bold text-[#8a7a88]">총 수익</p>
          <p className="font-display text-[16px]">{fmtMoney(game.totalEarned)}</p>
        </div>
      </div>
      <div className="mt-2.5 flex gap-2">
        <button type="button" onClick={() => onNextDay(1)} disabled={game.gameOver}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white shadow-[0_6px_18px_rgba(255,90,118,0.45)] active:scale-95 disabled:opacity-45">
          <CalendarDays size={18} aria-hidden /> 하루 넘기기
        </button>
        <button type="button" onClick={() => onNextDay(7)} disabled={game.gameOver}
          className="rounded-full bg-[#2b2430] px-5 py-3 font-display text-[15px] text-white active:scale-95 disabled:opacity-45">
          7일 진행
        </button>
      </div>
      <div className="mt-3 rounded-3xl bg-[#2b2430] p-3.5 text-white">
        <h3 className="flex items-center gap-1.5 font-display text-[15px]"><ReceiptText size={16} className="text-[#ffd166]" aria-hidden /> 경영 규칙</h3>
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[12.5px] leading-relaxed text-white/85">
          <li>현재 거점 <b>{buildingOf(game).name}</b> (월 임대료 {buildingOf(game).rent}만원). 돈 벌어 회사 메뉴에서 더 큰 건물로 이사할 수 있어요.</li>
          <li>매월(30일) 임대료·공과금·스태프 월급·시설 유지비 + 멤버당 생활비 {LIVING_PER_MEMBER}만원 자동 납부. 자산 마이너스면 게임오버.</li>
          <li>연습생 때는 능력치가 확 오르고 수익·팬덤이 없어요. 데뷔하면 개인 팬덤지수(합산=팀 팬덤)가 쌓이고 CF 섭외가 들어오지만 능력치 상승은 미미해져요.</li>
          <li>연습은 능력치 상승 + 피로 누적, 휴식은 피로 회복. 피로 80 이상 효과 반감, 100이면 강제 휴식.</li>
          <li>밤이 되면 멤버들은 숙소로 돌아가 자고, 아침이 되면 하루가 지나 스케줄 효과·수익·납부 카운트다운이 처리돼요. 하루 넘기기 버튼도 같은 방식으로 처리돼요.</li>
          <li>나이는 6개월마다 +1세. {DECLINE_AGE}세부터 매력·춤이 점진 하락하니 어린 연습생을 길게 키우는 전략도 유효해요.</li>
          <li>데뷔 후 앨범 점수·홍보·팬덤에 따라 인지도와 수익이 오르내려요. 라이벌 네온벨(인지도 {Math.floor(game.rivalFame)})과 경쟁해요.</li>
          <li>사업 방향: {STRATEGIES.find((x) => x.id === game.strategy)?.label} · 팬덤 {Math.floor(game.fandom)}({fandomLevel(game.fandom)}) · 시너지 {synergyList(game.members).length}개</li>
          <li>팬덤 경제: 팬사인회 {game.fansignCount}회 · 굿즈 재고 {Object.values(game.merchStock).reduce((a, b) => a + b, 0)}개 · 주간 차트 발표까지 {daysToChart(game.day)}일 (메뉴 → 팬덤)</li>
        </ul>
        {game.bills.length > 0 && (
          <p className="mt-2 text-[12px] text-white/70">
            최근 납부: {game.bills.slice(-3).map((b) => `${dateLabel(b.day)} -${fmtMoney(b.total)}`).join(" · ")}
          </p>
        )}
      </div>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">최근 소식</h3>
      <ul className="space-y-1">
        {game.log.slice(0, 10).map((line, i) => (
          <li key={i} className="rounded-2xl bg-white px-3 py-1.5 text-[12.5px] text-[#5c4a58] shadow-sm">{line}</li>
        ))}
      </ul>
    </div>
  );
}

function SchedulePanel({ game, onSchedule, onCounsel, onStory }: {
  game: GameState; onSchedule: (memberId: string, schedule: Schedule) => void;
  onCounsel: (member: Member) => void;
  onStory: (memberId: string) => void;
}) {
  const synergies = synergyList(game.members);
  return (
    <div>
      <p className="mb-2.5 rounded-2xl bg-[#f3efff] px-3 py-2 text-[12.5px] font-bold text-[#5b4a8a]">
        {game.debuted
          ? "데뷔 후에는 연습으로 능력치가 미미하게만 올라요(연습생 때의 약 1/7). 대신 홍보 스케줄로 개인 팬덤지수가 오르고, 합산이 팀 팬덤지수가 돼요."
          : "연습생 때는 연습으로 능력치가 확 올라요. 수익과 팬덤은 없으니, 데뷔 전에 충분히 키워두는 게 공략이에요. 홍보는 인지도만 조금 올려요."}
        {" "}스케줄을 바꾸면 멤버가 실제로 그 장소로 걸어가서 행동하고, 밤에는 숙소에서 자요.
        호감도가 높으면 연습 효율이 최대 +20%까지 오르고, 개인 스토리 3단계가 순서대로 열려요.
      </p>
      <div className="mb-2.5 rounded-2xl bg-[#fff0f4] px-3 py-2 text-[12.5px] text-[#a63a55]">
        <b>멤버 시너지 {synergies.length}개</b> — 연습 효과와 앨범 점수에 보너스가 붙어요.
        {synergies.length > 0
          ? <span className="mt-0.5 block font-bold">{synergies.join(" · ")}</span>
          : <span className="mt-0.5 block">성격 조합이 맞는 멤버를 영입하면 케미가 생겨요. (예: 열정형×차분형)</span>}
      </div>
      <div className="flex flex-col gap-2.5">
        {game.members.map((m) => (
          <article key={m.id} className="rounded-3xl bg-white p-3 shadow-[0_4px_16px_rgba(214,164,140,0.35)]">
            <div className="flex gap-3">
              <div className="rounded-3xl p-1" style={{ background: `${m.look.outfit}22` }}>
                <PersonAvatar look={m.look} size={72} mood={m.fatigue >= 80 ? "sad" : "smile"} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-display text-[19px] leading-none">{m.name}</span>
                  <span className="text-[12px] font-bold text-[#8a7a88]">{m.age}세 · {genderLabel(m.look)} 멤버</span>
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: gradeColor(m.grade) }}>{m.grade}</span>
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: RANK_META[potentialRank(m.potential)].color }}>{potentialLabel(m.potential)}</span>
                </div>
                <p className="mt-0.5 text-[12px] text-[#8a7a88]">{m.personality} · 관심사 {m.interest}</p>
                <p className="mt-0.5 text-[12px] font-bold text-[#e5484d]">
                  {game.debuted
                    ? `개인 팬덤지수 ${Math.floor(m.fandom)} · ${memberTitle(m.fandom)} Lv.${fandomLv(m.fandom)}`
                    : "연습생 · 팬덤지수는 데뷔 후부터"}
                </p>
                {m.age >= DECLINE_AGE && (
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-[#e5484d]">
                    <TrendingDown size={12} aria-hidden /> 나이 하락 구간 — 6개월마다 매력·춤 감소
                  </p>
                )}
                <div className="mt-1.5 flex flex-col gap-1">
                  <StatBar label="보컬" value={m.vocal} color="#ff5a76" icon={Mic} />
                  <StatBar label="춤" value={m.dance} color="#7c5cff" icon={Music} />
                  <StatBar label="매력" value={m.charm} color="#f59e0b" icon={Sparkles} />
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <span className="w-8 text-[11px] font-bold text-[#8a7a88]">피로</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#f6e8dd]" role="progressbar" aria-label={`${m.name} 피로도`} aria-valuenow={Math.round(m.fatigue)} aria-valuemin={0} aria-valuemax={100}>
                <div className={`h-full rounded-full transition-all duration-500 ${m.fatigue >= 80 ? "bg-[#e5484d]" : m.fatigue >= 50 ? "bg-[#f59e0b]" : "bg-[#2bb3a3]"}`}
                  style={{ width: `${m.fatigue}%` }} />
              </div>
              <span className="w-8 text-right text-[12px] font-bold text-[#8a7a88]">{Math.round(m.fatigue)}</span>
              {m.fatigue >= 80 && <span className="text-[11px] font-bold text-[#e5484d]">효과 반감! 휴식 필요</span>}
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <Heart size={13} className="text-[#ff5a76]" fill="#ff5a76" aria-hidden />
              <span className="w-10 text-[11px] font-bold text-[#8a7a88]">충성도</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#f6e8dd]" role="progressbar" aria-label={`${m.name} 충성도`} aria-valuenow={Math.round(m.loyalty)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-[#ff5a76]" style={{ width: `${m.loyalty}%` }} />
              </div>
              <span className="w-8 text-right text-[12px] font-bold text-[#8a7a88]">{Math.round(m.loyalty)}</span>
              <button type="button" onClick={() => onCounsel(m)} aria-label={`${m.name} 고민 상담하기`}
                className="rounded-full bg-[#7c5cff] px-2.5 py-1 text-[11.5px] font-bold text-white active:scale-95">
                고민 상담
              </button>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <Sparkles size={13} className="text-[#f59e0b]" aria-hidden />
              <span className="w-10 text-[11px] font-bold text-[#8a7a88]">호감도</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#f6e8dd]" role="progressbar" aria-label={`${m.name} 호감도`} aria-valuenow={Math.round(m.affection)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-gradient-to-r from-[#ffd166] to-[#ff5a76]" style={{ width: `${m.affection}%` }} />
              </div>
              <span className="w-8 text-right text-[12px] font-bold text-[#8a7a88]">{Math.round(m.affection)}</span>
              <span className="text-[11px] font-bold text-[#b97a0a]">{affectionLabel(m.affection)}</span>
            </div>
            {(() => {
              const availability = storyAvailability(m, game);
              return (
                <div className={`mt-2 flex items-center gap-2 rounded-2xl px-3 py-2 ${availability.ready ? "bg-[#fff0f4]" : "bg-[#fdf1e7]"}`}>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#5c4a58]">
                      <BookOpen size={14} className="shrink-0 text-[#ff5a76]" aria-hidden />
                      개인 스토리 {m.storyStage}/3 · {availability.label}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-[#8a7a88]">{availability.reason}</p>
                    <div className="mt-1 flex gap-1" aria-hidden>
                      {[0, 1, 2].map((i) => (
                        <span key={i} className={`h-1.5 flex-1 rounded-full ${i < m.storyStage ? "bg-[#ff5a76]" : "bg-[#f0ddcf]"}`} />
                      ))}
                    </div>
                  </div>
                  {availability.ready && (
                    <button type="button" onClick={() => onStory(m.id)} aria-label={`${m.name} 개인 스토리 이야기하기`}
                      className="shrink-0 rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] px-3.5 py-2 font-display text-[13.5px] text-white shadow active:scale-95">
                      이야기하기
                    </button>
                  )}
                </div>
              );
            })()}
            <div className="mt-2 grid grid-cols-5 gap-1" role="group" aria-label={`${m.name} 스케줄`}>
              {SCHEDULES.map(({ key, label, icon: Icon, color }) => {
                const active = m.schedule === key;
                return (
                  <button key={key} type="button" aria-pressed={active}
                    aria-label={`${m.name} ${label}`}
                    onClick={() => onSchedule(m.id, key)}
                    className={`flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-bold transition active:scale-95 ${active ? "text-white shadow" : "bg-[#fdf1e7] text-[#8a7a88]"}`}
                    style={active ? { background: color } : undefined}>
                    <Icon size={16} aria-hidden /> {label}
                  </button>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function StagePanel({ game, alb, incomeToday, debutReady, albumCooldown, groupDraft, setGroupDraft, onDebut, onRelease, performing, onTogglePerformance }: {
  game: GameState;
  alb: Album | null;
  incomeToday: number;
  debutReady: boolean;
  albumCooldown: boolean;
  groupDraft: string;
  setGroupDraft: (v: string) => void;
  onDebut: () => void;
  onRelease: (key: string, title: string, mix: GenreMix) => void;
  performing: boolean;
  onTogglePerformance: () => void;
}) {
  const [selectedConcept, setSelectedConcept] = useState("dance");
  const [titleDraft, setTitleDraft] = useState("");
  const [mix, setMix] = useState<GenreMix>({ dance: 50, ballad: 30, hiphop: 20 });
  const concept = ALBUM_CONCEPTS.find((c) => c.key === selectedConcept) ?? ALBUM_CONCEPTS[0]!;
  const avgOf = (k: "vocal" | "dance" | "charm") =>
    game.members.reduce((sum, m) => sum + m[k], 0) / Math.max(1, game.members.length);
  const conceptWeighted = avgOf("vocal") * concept.w.vocal + avgOf("dance") * concept.w.dance + avgOf("charm") * concept.w.charm;
  const bonusPreview = genreBonus(mix, { vocal: avgOf("vocal"), dance: avgOf("dance"), charm: avgOf("charm") }, conceptWeighted, game.day);
  const normalizedMix = normalizeMix(mix);
  const trend = trendingGenre(game.day);
  return (
    <div>
      <div className="flex items-end justify-center gap-1 rounded-[24px] bg-gradient-to-b from-[#2b2430] via-[#4a2c4d] to-[#7a3b5e] px-3 pt-3 pb-2.5">
        {game.members.map((m) => (
          <div key={m.id} className="flex flex-col items-center">
            <PersonAvatar look={m.look} size={game.members.length > 3 ? 56 : 70} />
            <span className="mt-0.5 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold text-white">{m.name}</span>
          </div>
        ))}
        {game.members.length === 0 && <p className="py-6 text-white/70">아직 멤버가 없어요</p>}
      </div>
      <p className="mt-2 text-center text-[13px] font-bold text-[#5c4a58]">
        멤버 평균 능력치 {avgStat(game.members).toFixed(1)} · 인지도 {Math.floor(game.fame)}
        {game.debuted
          ? ` · 팀 팬덤 ${Math.floor(teamFandom(game))} Lv.${fandomLv(teamFandom(game))} · 일일 수익 ${fmtMoney(incomeToday)}`
          : " · 연습생 기간 (수익·팬덤 없음)"}
      </p>
      <button type="button" onClick={onTogglePerformance} disabled={game.members.length === 0}
        aria-label={performing ? "공연 종료" : "군무 공연 보기"}
        className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full py-3 font-display text-[16px] text-white shadow active:scale-95 disabled:opacity-45 ${performing ? "bg-[#2b2430]" : "bg-gradient-to-r from-[#7c5cff] to-[#ff5a76] shadow-[0_6px_18px_rgba(124,92,255,0.45)]"}`}>
        {performing ? <Square size={17} aria-hidden /> : <Play size={17} aria-hidden />}
        {performing ? "공연 종료" : "무대에서 군무 공연 보기"}
      </button>
      <p className="mt-1.5 text-center text-[12px] font-bold text-[#8a7a88]">
        안무 {choreoForAlbum(alb).length}종 순환{alb ? ` (${alb.concept} 컨셉)` : ""}: {choreoForAlbum(alb).map((i) => DANCE_PATTERNS[i]).join(" → ")}
      </p>

      {!game.debuted && (
        <div className="mt-3 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(214,164,140,0.4)]">
          <h3 className="flex items-center gap-1.5 font-display text-[17px]">
            <Crown size={19} className="text-[#f59e0b]" aria-hidden /> 데뷔 조건
          </h3>
          <ul className="mt-2 space-y-1.5 text-[13.5px] font-bold">
            <li className={game.members.length >= 2 ? "text-[#2bb3a3]" : "text-[#8a7a88]"}>
              {game.members.length >= 2 ? "✓" : "○"} 멤버 2명 이상 ({game.members.length}명)
            </li>
            <li className={avgStat(game.members) >= DEBUT_AVG_STAT ? "text-[#2bb3a3]" : "text-[#8a7a88]"}>
              {avgStat(game.members) >= DEBUT_AVG_STAT ? "✓" : "○"} 멤버 평균 능력치 {DEBUT_AVG_STAT} 이상 (현재 {avgStat(game.members).toFixed(1)})
            </li>
            <li className={game.money >= DEBUT_COST ? "text-[#2bb3a3]" : "text-[#8a7a88]"}>
              {game.money >= DEBUT_COST ? "✓" : "○"} 쇼케이스 비용 {DEBUT_COST}만원 (자산 {fmtMoney(game.money)})
            </li>
          </ul>
          <label className="mt-3 block text-[12px] font-bold text-[#8a7a88]" htmlFor="group-name">그룹 이름</label>
          <input id="group-name" value={groupDraft} maxLength={16}
            onChange={(e) => setGroupDraft(e.target.value)}
            className="mt-1 w-full rounded-full border-2 border-[#f0ddcf] bg-[#fffaf3] px-4 py-2.5 text-center font-display text-[17px] outline-none focus:border-[#ff5a76]"
            aria-label="그룹 이름" />
          <button type="button" onClick={onDebut} disabled={!debutReady}
            className="mt-3 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[17px] text-white shadow-[0_6px_18px_rgba(255,90,118,0.45)] active:scale-95 disabled:opacity-45">
            데뷔 쇼케이스 열기 ({DEBUT_COST}만원)
          </button>
          <p className="mt-2 rounded-2xl bg-[#fff0f4] px-3 py-2 text-center text-[12.5px] leading-relaxed font-bold text-[#a63a55]">
            데뷔하면 개인 팬덤지수가 쌓이고 CF 섭외와 수익이 시작돼요. 대신 연습 능력치 상승이 미미해지니,
            데뷔 전에 연습생 때 확 키워두는 게 공략이에요. (현재 평균 {avgStat(game.members).toFixed(1)})
          </p>
        </div>
      )}

      {game.debuted && (
        <>
          <div className="mt-3 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(214,164,140,0.4)]">
            <h3 className="flex items-center gap-1.5 font-display text-[17px]">
              <ChartLine size={19} className="text-[#ff5a76]" aria-hidden /> 인지도 · 수익 그래프
            </h3>
            <div className="mt-2">
              <FameChart history={game.history} />
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-[#5c4a58]">
              {alb
                ? <>최신 앨범 점수 <b>{alb.score}점</b> — {alb.score >= 55 ? "인지도가 오르는 흐름이에요." : "55점 미만이라 인지도가 떨어지는 흐름이에요."} 멤버 <b>홍보 스케줄</b>이 하락을 늦추고 상승을 키워요. 수익은 인지도 × 앨범 점수에 비례해 매일 들어와요.</>
                : "아직 앨범이 없어요. 앨범을 발매해야 본격적인 수익이 시작돼요!"}
            </p>
          </div>

          <div className="mt-3 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(214,164,140,0.4)]">
            <h3 className="flex items-center gap-1.5 font-display text-[17px]">
              <Disc3 size={19} className="text-[#7c5cff]" aria-hidden /> 새 앨범 발매
            </h3>
            <p className="mt-1 text-[12.5px] text-[#5c4a58]">
              앨범 점수 = 컨셉별 가중 능력치 + 시너지·의상 보너스 + 곡 평가점수(녹음실 Lv.{game.facilities.studio}).
              라이벌 네온벨 인지도 {Math.floor(game.rivalFame)} vs 우리 {Math.floor(game.fame)}.
              {albumCooldown && <b className="text-[#e5484d]"> 다음 발매까지 {14 - (game.day - game.lastAlbumDay)}일 남았어요.</b>}
            </p>
            <div className="mt-2.5 flex flex-col gap-2" role="group" aria-label="앨범 컨셉 선택">
              {ALBUM_CONCEPTS.map((c) => (
                <button key={c.key} type="button" onClick={() => setSelectedConcept(c.key)}
                  aria-pressed={selectedConcept === c.key}
                  aria-label={`${c.label} 컨셉 선택, 제작비 ${c.cost}만원`}
                  className={`flex items-center gap-3 rounded-3xl border-2 px-3.5 py-3 text-left transition active:scale-[0.98] ${selectedConcept === c.key ? "border-[#ff5a76] bg-[#fff0f4]" : "border-[#f0ddcf] bg-[#fffaf3]"}`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white" style={{ background: c.color }}>
                    <Disc3 size={22} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[15px]">{c.label}{selectedConcept === c.key ? " · 선택됨" : ""}</span>
                    <span className="block text-[12px] text-[#8a7a88]">{c.desc} · 곡 평가 {c.songMin}~{c.songMax}점 · 보컬{Math.round(c.w.vocal * 100)}/춤{Math.round(c.w.dance * 100)}/매력{Math.round(c.w.charm * 100)}</span>
                    <span className="block text-[11.5px] font-bold text-[#7c5cff]">안무: {c.choreo.map((i) => DANCE_PATTERNS[i]).join(" → ")}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-[#fff0d6] px-2.5 py-1 text-[12px] font-bold text-[#b97a0a]">{c.cost}만원</span>
                </button>
              ))}
            </div>

            <div className="mt-3 rounded-3xl bg-[#fdf1e7] p-3.5">
              <h4 className="flex items-center gap-1.5 font-display text-[15px]">
                <Music size={17} className="text-[#ff5a76]" aria-hidden /> 곡 커스터마이징
              </h4>
              <label className="mt-2 block text-[12px] font-bold text-[#8a7a88]" htmlFor="album-title">
                곡 제목 (비워두면 자동 제목)
              </label>
              <input id="album-title" value={titleDraft} maxLength={20}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder={TITLE_SUGGESTIONS[game.albums.length % TITLE_SUGGESTIONS.length]}
                className="mt-1 w-full rounded-full border-2 border-[#f0ddcf] bg-white px-4 py-2.5 text-center font-display text-[16px] outline-none focus:border-[#ff5a76]"
                aria-label="앨범 곡 제목 입력" />
              <div className="mt-1.5 flex flex-wrap justify-center gap-1.5" role="group" aria-label="곡 제목 추천">
                {TITLE_SUGGESTIONS.slice(game.albums.length % 4, (game.albums.length % 4) + 4).map((t) => (
                  <button key={t} type="button" onClick={() => setTitleDraft(t)} aria-label={`곡 제목 ${t} 선택`}
                    className={`rounded-full px-2.5 py-1 text-[12px] font-bold active:scale-95 ${titleDraft === t ? "bg-[#ff5a76] text-white" : "bg-white text-[#8a7a88] shadow-sm"}`}>
                    {t}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[12px] font-bold text-[#8a7a88]">
                장르 믹스 · 이번 주 트렌드는 <b className="text-[#e5484d]">{GENRES.find((g) => g.key === trend)?.label}</b>
                (주력 장르가 트렌드면 곡 평가 +4)
              </p>
              <div className="mt-1.5 flex h-3 overflow-hidden rounded-full" aria-hidden>
                {GENRES.map((g) => (
                  <span key={g.key} style={{ width: `${normalizedMix[g.key] * 100}%`, background: g.color }} />
                ))}
              </div>
              <div className="mt-2 space-y-2">
                {GENRES.map((g) => (
                  <div key={g.key} className="flex items-center gap-2">
                    <span className="w-14 shrink-0 text-[12.5px] font-bold" style={{ color: g.color }}>
                      {g.label} {Math.round(normalizedMix[g.key] * 100)}%
                    </span>
                    <input type="range" min={0} max={100} step={5} value={mix[g.key]}
                      aria-label={`${g.label} 장르 비율`}
                      onChange={(e) => setMix({ ...mix, [g.key]: Number(e.target.value) })}
                      className="min-w-0 flex-1 accent-[#ff5a76]" />
                    <span className="hidden w-36 shrink-0 text-[11px] text-[#8a7a88] min-[420px]:block">{g.desc}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 rounded-2xl bg-white px-3 py-2 text-[12.5px] font-bold text-[#5c4a58]">
                예상 장르 보너스 <b className={bonusPreview.total >= 0 ? "text-[#2bb3a3]" : "text-[#e5484d]"}>
                  {bonusPreview.total >= 0 ? "+" : ""}{bonusPreview.total}점</b>
                {" "}(멤버 강점 적합 {bonusPreview.fit >= 0 ? "+" : ""}{bonusPreview.fit}
                {bonusPreview.trend > 0 ? " · 트렌드 +4" : ""}) · 주력 {GENRES.find((g) => g.key === bonusPreview.dominant)?.label}
                <span className="block text-[11.5px] font-bold text-[#8a7a88]">
                  댄스 비중은 인지도 반응, 발라드 비중은 팬덤 반응을 키우고, 힙합 비중은 곡 평가 변동폭을 키워요.
                </span>
              </p>
              <button type="button" onClick={() => onRelease(selectedConcept, titleDraft, mix)}
                disabled={albumCooldown || game.money < concept.cost}
                aria-label={`${concept.label} 앨범 발매하기, 제작비 ${concept.cost}만원`}
                className="mt-3 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white shadow active:scale-95 disabled:opacity-45">
                {albumCooldown ? `다음 앨범까지 ${14 - (game.day - game.lastAlbumDay)}일`
                  : game.money < concept.cost ? `제작비 ${concept.cost}만원 부족`
                  : `「${titleDraft.trim() || TITLE_SUGGESTIONS[game.albums.length % TITLE_SUGGESTIONS.length]}」 발매하기 (${concept.cost}만원)`}
              </button>
            </div>
            {game.albums.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {[...game.albums].reverse().slice(0, 5).map((a, i) => (
                  <li key={i} className="rounded-2xl bg-[#fdf1e7] px-3 py-2 text-[12.5px] text-[#5c4a58]">
                    <b>「{a.title}」</b> {a.concept} · {dateLabel(a.day)} · 앨범 점수 <b className="text-[#e5484d]">{a.score}</b>
                    (능력 {a.statScore} + 곡 {a.songScore})
                    {a.genreMix && <> · 댄스 {Math.round(a.genreMix.dance * 100)}%/발라드 {Math.round(a.genreMix.ballad * 100)}%/힙합 {Math.round(a.genreMix.hiphop * 100)}%</>}
                    <br />{a.review}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ---------- 합류 직후 잠재력 공개 연출씬 ----------
// 영입 전에는 등급·잠재력을 숨겼다가, 합류가 확정된 뒤 봉인 → 랭크 공개로 보여준다.
// S는 황금 광선+컨페티 폭죽, A 보라 반짝이, B 청록, C는 따뜻한 꽃잎 — 낮아도 기죽지 않게.
function PotentialReveal({ member, stage, onOpen, onClose }: {
  member: Member; stage: "sealed" | "open"; onOpen: () => void; onClose: () => void;
}) {
  const rank = potentialRank(member.potential);
  const meta = RANK_META[rank];
  const confetti = useMemo(() => {
    const colors = rank === "S"
      ? ["#f59e0b", "#ffd166", "#ff5a76", "#fff3d6", "#7c5cff"]
      : rank === "A" ? ["#7c5cff", "#b8a7ff", "#ff9eb5", "#ffd166"]
      : rank === "B" ? ["#2bb3a3", "#8fe3d4", "#ffd166", "#ff9eb5"]
      : ["#ffb8c5", "#ffd9e0", "#ffe9ec", "#ffd166"];
    // 결정적 의사난수 — 리렌더마다 조각이 튀지 않게
    let seed = member.id.split("").reduce((a, ch) => a + ch.charCodeAt(0) * 31, 7);
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    return Array.from({ length: meta.confetti }, (_, i) => ({
      id: i,
      left: rnd() * 100,
      delay: rnd() * 0.9,
      duration: 2.2 + rnd() * 1.8,
      size: 6 + rnd() * 7,
      color: colors[i % colors.length]!,
      round: rnd() > 0.55,
    }));
  }, [member.id, meta.confetti, rank]);

  if (stage === "sealed") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1622]/78 p-5 backdrop-blur-[3px]">
        <div className="modal-in w-full max-w-[340px] rounded-[32px] bg-[#2b2430] p-6 text-center shadow-2xl" role="dialog" aria-label={`${member.name} 합류 확정, 잠재력 측정 중`}>
          <p className="flex items-center justify-center gap-1.5 text-[13px] font-bold tracking-wide text-[#ffd166]">
            <PartyPopper size={16} aria-hidden /> 합류 확정!
          </p>
          <h2 className="mt-1 font-display text-[26px] text-white">{member.name} 연습생 합류</h2>
          <div className="sealed-pulse relative mx-auto mt-4 w-fit overflow-hidden rounded-[28px] bg-white/10 p-2">
            <div style={{ filter: "grayscale(0.85) brightness(0.55)" }} aria-hidden>
              <PersonAvatar look={member.look} size={128} />
            </div>
            <span className="absolute inset-x-3 h-1 rounded-full bg-[#ffd166] shadow-[0_0_14px_4px_rgba(255,209,102,0.8)] scan-line" aria-hidden />
            <span className="absolute inset-0 flex items-center justify-center font-display text-[64px] text-white/95" aria-hidden>?</span>
          </div>
          <p className="mt-4 text-[14px] leading-relaxed text-white/85">
            숨겨져 있던 <b className="text-[#ffd166]">성장 잠재력</b>을 측정 중이에요…
            <br />어떤 원석일까요?
          </p>
          <button type="button" onClick={onOpen} aria-label={`${member.name} 잠재력 공개하기`}
            className="gauge-pulse mt-5 w-full rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ff5a76] py-3.5 font-display text-[18px] text-white shadow-[0_8px_22px_rgba(245,158,11,0.5)] active:scale-95">
            잠재력 공개하기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#1d1622]/70 p-5 backdrop-blur-[3px]">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {confetti.map((piece) => (
          <span key={piece.id} className="confetti-piece"
            style={{
              left: `${piece.left}%`, width: piece.size, height: piece.round ? piece.size : piece.size * 0.45,
              background: piece.color, borderRadius: piece.round ? "50%" : "2px",
              animationDelay: `${piece.delay}s`, animationDuration: `${piece.duration}s`,
            }} />
        ))}
      </div>
      <div className="modal-in relative max-h-[92%] w-full max-w-[350px] overflow-y-auto rounded-[32px] p-6 text-center shadow-2xl"
        style={{ background: meta.cardBg }} role="dialog" aria-label={`${member.name} 성장 잠재력 ${rank}랭크 공개`}>
        <p className="flex items-center justify-center gap-1 text-[12.5px] font-bold tracking-wide" style={{ color: meta.deep }}>
          <Sparkles size={15} aria-hidden /> 성장 잠재력 공개 <Sparkles size={15} aria-hidden />
        </p>
        <div className="relative mx-auto mt-3 w-fit">
          {meta.rays && (
            <span className="rays-spin absolute top-1/2 left-1/2 h-[330px] w-[330px] rounded-full" aria-hidden
              style={{ background: "repeating-conic-gradient(from 0deg, rgba(245,158,11,0.30) 0deg 10deg, transparent 10deg 24deg)" }} />
          )}
          <div className={`relative rounded-[28px] bg-white/75 p-2 shadow-lg ${rank === "C" ? "float-slow" : "dance-bounce"}`}
            style={rank === "A" ? { animationDuration: "0.85s" } : rank === "B" ? { animationDuration: "1.15s" } : undefined}>
            <PersonAvatar look={member.look} size={132} />
          </div>
          <span className={`stamp-in absolute -right-7 -bottom-4 flex h-[76px] w-[76px] items-center justify-center rounded-full border-4 border-white font-display text-[44px] text-white shadow-xl ${rank === "S" ? "rank-glow" : ""}`}
            style={{ background: meta.color }} aria-hidden>
            {rank}
          </span>
          {rank === "S" && <Crown size={40} className="float-slow absolute -top-6 left-1/2 -translate-x-1/2 text-[#f59e0b]" fill="#ffd166" aria-hidden />}
        </div>
        <h2 className="mt-6 font-display text-[25px] leading-tight" style={{ color: meta.deep }}>{meta.headline}</h2>
        <p className="mt-1 text-[15px] font-bold text-[#5c4a58]">
          {member.name} · {member.age}세 · {meta.title}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
          <span className="rounded-full px-2.5 py-1 text-[12px] font-bold text-white" style={{ background: gradeColor(member.grade) }}>{member.grade}</span>
          <span className="rounded-full px-2.5 py-1 text-[12px] font-bold text-white" style={{ background: meta.color }}>{potentialLabel(member.potential)}</span>
          <span className="rounded-full bg-white/85 px-2.5 py-1 text-[12px] font-bold text-[#5c4a58]">성장 속도 ×{member.potential.toFixed(2)}</span>
        </div>
        <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#5c4a58]">{meta.desc}</p>
        <div className="mt-3 flex flex-col gap-1 rounded-3xl bg-white/75 p-3 text-left">
          <StatBar label="보컬" value={member.vocal} color="#ff5a76" icon={Mic} />
          <StatBar label="춤" value={member.dance} color="#7c5cff" icon={Music} />
          <StatBar label="매력" value={member.charm} color="#f59e0b" icon={Sparkles} />
        </div>
        <button type="button" onClick={onClose} aria-label="환영 공연 보기"
          className="mt-4 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3.5 font-display text-[17px] text-white shadow-[0_8px_22px_rgba(255,90,118,0.45)] active:scale-95">
          환영 공연 보기
        </button>
      </div>
    </div>
  );
}

function CandidatePanel({ candidate, onStart, onGiveUp }: {
  candidate: Candidate; onStart: () => void; onGiveUp: () => void;
}) {
  return (
    <article aria-label="발견한 후보">
      <div className="flex gap-3 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(214,164,140,0.4)]">
        <div className="float-slow rounded-[24px] p-1" style={{ background: `${candidate.look.outfit}22` }}>
          <PersonAvatar look={candidate.look} size={100} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-display text-[24px] leading-none">{candidate.name}</span>
            <span className="text-[13px] font-bold text-[#8a7a88]">{candidate.age}세</span>
            <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold text-white ${genderOf(candidate.look) === "male" ? "bg-[#3b82f6]" : "bg-[#ff5a76]"}`}>
              {genderLabel(candidate.look)} 후보
            </span>
            <span className="rounded-full bg-[#2b2430] px-2.5 py-0.5 text-[12px] font-bold text-[#ffd166]">
              잠재력 ???
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#5c4a58]">
            <b>{candidate.personality}</b> — {PERSONALITIES[candidate.personality]!.desc}
          </p>
          <p className="text-[13px] text-[#5c4a58]">
            관심사: <b>{candidate.interest}</b> · 성장 잠재력은 <b>영입 후 공개</b>돼요
          </p>
          {candidate.age <= 16 && (
            <p className="mt-0.5 text-[12px] font-bold text-[#2bb3a3]">어린 연습생 — 데뷔까지 시간이 걸리지만 길게 키울 수 있어요</p>
          )}
          {candidate.age >= 24 && (
            <p className="mt-0.5 text-[12px] font-bold text-[#e5484d]">즉시 전력감이지만 {DECLINE_AGE}세부터 매력·춤 하락이 가까워요</p>
          )}
          <p className="mt-2 rounded-2xl bg-[#fff6ec] px-3 py-2 text-[12px] font-bold text-[#7a5c3e]">
            능력치와 잠재력 랭크는 합류한 뒤에 공개돼요. 원석을 알아보는 건 대표님의 감!
          </p>
        </div>
      </div>
      <div className="mt-3 rounded-2xl bg-[#fff6ec] px-3 py-2 text-[13px] leading-relaxed text-[#7a5c3e]">
        <b>가위바위보 심리전:</b> 멘트 3개는 전부 그럴싸해요. 앞의 ✌️✊✋ 승패가 영입 에너지를 결정하니,
        표정 단서와 성격 경향을 읽어 이기는 멘트를 고르세요.
        <br />{candidate.personality}은(는) {PERSONALITY_HAND[candidate.personality]?.text ?? "수를 읽기 어려워요"}.
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onStart}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white shadow-[0_6px_18px_rgba(255,90,118,0.45)] active:scale-95">
          <Heart size={18} fill="#fff" aria-hidden /> 영입 대화 시작
        </button>
        <button type="button" onClick={onGiveUp}
          className="rounded-full bg-[#fdf1e7] px-4 py-3 font-bold text-[#8a7a88] active:scale-95">
          지나치기
        </button>
      </div>
      <p className="mt-2 text-center text-[12px] text-[#8a7a88]">
        {NEG_TURNS}턴 안에 영입 에너지 {NEG_TARGET} 이상이면 합류해요. 승리 +{NEG_WIN} · 비김 +{NEG_DRAW} · 패배 -{NEG_LOSE} (연승 보너스 최대 +8)
      </p>
    </article>
  );
}

function NegotiationPanel({ candidate, negotiation, duel, onChoose, onGiveUp }: {
  candidate: Candidate;
  negotiation: Negotiation;
  duel: NegDuel | null;
  onChoose: (choice: Choice) => void;
  onGiveUp: () => void;
}) {
  // 대결 연출: 양쪽 주먹을 흔들다가(가위… 바위… 보!) 실제 손을 공개한다
  const [revealed, setRevealed] = useState(false);
  const duelId = duel?.id;
  useEffect(() => {
    if (duelId === undefined) { setRevealed(false); return; }
    setRevealed(false);
    const t = window.setTimeout(() => setRevealed(true), 650);
    return () => window.clearTimeout(t);
  }, [duelId]);

  const tendency = PERSONALITY_HAND[candidate.personality];
  const history = negotiation.history ?? [];
  const bubble = duel
    ? revealed
      ? duel.result === "win"
        ? "멘트가 제대로 꽂혔어요! 눈이 반짝여요."
        : duel.result === "draw"
          ? "\"음, 그렇군요.\" 아직 저울질 중이에요."
          : "흥미를 잃고 있어요… 시선이 멀어져요."
      : "가위… 바위… 보!"
    : negotiation.message;
  const duelBanner = duel && revealed
    ? duel.result === "win"
      ? { text: `승리! 영입 에너지 +${duel.delta}`, cls: "bg-[#2bb3a3] text-white" }
      : duel.result === "draw"
        ? { text: `비김 · 영입 에너지 +${duel.delta}`, cls: "bg-[#f59e0b] text-white" }
        : { text: `패배… 흥미를 잃고 있다 · 영입 에너지 ${duel.delta}`, cls: "bg-[#e5484d] text-white" }
    : null;
  const handSide = (side: "player" | "opponent") => {
    const hand = duel ? (side === "player" ? duel.player : duel.opponent) : null;
    const won = duel && revealed && ((side === "player") === (duel.result === "win")) && duel.result !== "draw";
    const lost = duel && revealed && ((side === "player") === (duel.result === "lose")) && duel.result !== "draw";
    return (
      <div className="flex flex-1 flex-col items-center gap-1">
        <span className="text-[12px] font-bold text-[#8a7a88]">{side === "player" ? "대표님" : candidate.name}</span>
        <span
          aria-hidden
          className={`flex h-[76px] w-[76px] items-center justify-center rounded-full text-[44px] leading-none ${
            duel && !revealed ? "rps-shake bg-[#fff6ec]" : ""
          } ${duel && revealed ? "rps-reveal" : ""} ${
            won ? "bg-[#e6f8f3] ring-4 ring-[#2bb3a3]" : lost ? "bg-[#f6e8dd] opacity-45 grayscale" : duel && revealed ? "bg-[#fff6ec] ring-2 ring-[#f0ddcf]" : ""
          }`}
        >
          {duel ? (revealed && hand ? handOf(hand).emoji : "✊") : "❔"}
        </span>
        <span className="h-4 text-[12px] font-bold text-[#5c4a58]">
          {duel && revealed && hand ? handOf(hand).label : ""}
        </span>
      </div>
    );
  };

  return (
    <article aria-label="영입 심리전">
      <div className="flex items-start gap-3 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(214,164,140,0.4)]">
        <div className="rounded-[24px] p-1" style={{ background: `${candidate.look.outfit}22` }}>
          <PersonAvatar look={candidate.look} size={92}
            mood={duel && revealed && duel.result === "lose" ? "sad" : negotiation.lastDelta < 0 && !duel ? "sad" : "talk"} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-display text-[20px] leading-none">{candidate.name}</span>
            <span className="text-[12px] font-bold text-[#8a7a88]">{candidate.age}세 · {genderLabel(candidate.look)} 후보 · {candidate.personality} · {candidate.interest}</span>
          </div>
          <div className="relative mt-2 rounded-2xl rounded-tl-md bg-[#fff6ec] px-3 py-2.5 text-[14px] leading-relaxed text-[#5c4a58]" role="status">
            {bubble}
          </div>
          {!duel && negotiation.hintLine && (
            <p className="mt-1.5 px-1 text-[13px] leading-relaxed text-[#8a5a44]" role="status" aria-label={`${candidate.name}의 한마디`}>
              💬 {candidate.name}: “{negotiation.hintLine}”
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(214,164,140,0.4)]">
        <div className="flex items-center justify-between text-[12px] font-bold">
          <span className="flex items-center gap-1 text-[#e5484d]">
            <Heart size={14} fill="#ff5a76" className="text-[#ff5a76]" aria-hidden /> 영입 에너지 {negotiation.affection}
            {negotiation.lastDelta !== 0 && !duel && (
              <span className={negotiation.lastDelta > 0 ? "text-[#2bb3a3]" : "text-[#e5484d]"}>
                ({negotiation.lastDelta > 0 ? "+" : ""}{negotiation.lastDelta})
              </span>
            )}
          </span>
          <span className="text-[#8a7a88]">
            목표 {NEG_TARGET} · 남은 대화 {NEG_TURNS - negotiation.turn}턴
            {(negotiation.streak ?? 0) > 0 ? ` · ${negotiation.streak}연승 중!` : ""}
          </span>
        </div>
        <div className="relative mt-1 h-4 overflow-hidden rounded-full bg-[#f6e8dd]" role="progressbar" aria-label="영입 에너지 게이지"
          aria-valuenow={negotiation.affection} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full rounded-full bg-gradient-to-r from-[#ff9eb5] to-[#ff5a76] transition-all duration-500 ${negotiation.affection >= 50 ? "gauge-pulse" : ""}`}
            style={{ width: `${negotiation.affection}%` }} />
          <div className="absolute top-0 h-full w-0.5 bg-[#2b2430]" style={{ left: `${NEG_TARGET}%` }} aria-hidden />
        </div>
        <div className="mt-1 flex gap-1" aria-hidden>
          {Array.from({ length: NEG_TURNS }).map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i < negotiation.turn ? "bg-[#ff5a76]" : "bg-[#f0ddcf]"}`} />
          ))}
        </div>

        {/* 가위바위보 대결 무대 — 승패의 가시적 근거 표시 */}
        <div className="mt-3 rounded-3xl bg-[#fffaf3] px-3 py-3 ring-1 ring-[#f0ddcf]" aria-live="polite">
          <div className="flex items-start justify-center gap-2">
            {handSide("player")}
            <span className="pt-9 font-display text-[18px] text-[#c9a68f]" aria-hidden>VS</span>
            {handSide("opponent")}
          </div>
          {duelBanner ? (
            <p className={`rps-banner mx-auto mt-1 w-fit rounded-full px-4 py-1.5 text-center font-display text-[15px] ${duelBanner.cls}`}>
              {duelBanner.text}
            </p>
          ) : (
            <p className="mt-1 text-center text-[12px] font-bold text-[#8a7a88]">
              ✌️ 가위는 ✋ 보를, ✋ 보는 ✊ 바위를, ✊ 바위는 ✌️ 가위를 이겨요
            </p>
          )}
        </div>

        {!duel && (
          <div className="mt-2.5 rounded-2xl bg-[#f3efff] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#5b4a8a]">
            <p><b>표정 단서:</b> {tellTextOf(negotiation, candidate)}</p>
            <p className="mt-0.5">
              <b>성격 경향:</b> {candidate.personality}은(는) {tendency?.text ?? "수를 읽기 어려워요"}.
              {tendency ? ` (${tendency.hand === "scissors" ? "✌️" : tendency.hand === "rock" ? "✊" : "✋"}를 이기는 멘트가 유리)` : ""}
            </p>
            <p className="mt-0.5"><b>패턴:</b> {patternHintOf(negotiation)}</p>
            {history.length > 0 && (
              <p className="mt-0.5">
                <b>{candidate.name}의 지난 수:</b>{" "}
                {history.map((h, i) => (
                  <span key={i} className="mr-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white text-[14px] ring-1 ring-[#e2d9ff]"
                    aria-label={handOf(h).label}>{handOf(h).emoji}</span>
                ))}
              </p>
            )}
            <p className="mt-1 text-[11.5px] text-[#8a7ab8]">단서와 한마디는 가끔 빗나가거나 블러프예요. 전부 그럴싸한 멘트 중, 이기는 수를 골라보세요.</p>
          </div>
        )}

        <div className="mt-2.5 flex flex-col gap-2">
          {negotiationChoices(candidate, negotiation.turn).map((choice) => (
            <button key={`${negotiation.turn}-${choice.hand}`} type="button"
              disabled={duel !== null}
              aria-label={`${handOf(choice.hand).label} 멘트: ${choice.text}`}
              onClick={() => onChoose(choice)}
              className="flex items-center gap-3 rounded-2xl border-2 border-[#f0ddcf] bg-[#fffaf3] px-3.5 py-3 text-left text-[14px] font-bold text-[#5c4a58] transition active:scale-[0.98] active:border-[#ff5a76] disabled:opacity-50">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[24px] leading-none ring-2 ring-[#f0ddcf]" aria-hidden>
                {handOf(choice.hand).emoji}
              </span>
              <span className="min-w-0">
                <span className="mb-0.5 block text-[11px] font-bold tracking-wide text-[#c98a5e]">{handOf(choice.hand).label} 멘트</span>
                {choice.text}
              </span>
            </button>
          ))}
        </div>
        <button type="button" onClick={onGiveUp} disabled={duel !== null}
          className="mt-2 w-full py-1 text-[12.5px] font-bold text-[#8a7a88] active:scale-95 disabled:opacity-50">
          대화 중단하고 떠나기
        </button>
      </div>
    </article>
  );
}

// ---------- 확장 패널 ----------
function StoryPanel({ game, unlocked, onStart }: {
  game: GameState; unlocked: (ch: StoryChapter) => boolean; onStart: (ch: StoryChapter) => void;
}) {
  return (
    <div>
      <p className="mb-2.5 rounded-2xl bg-[#fff0f4] px-3 py-2 text-[12.5px] font-bold text-[#a63a55]">
        스토리는 강제 순서가 아니에요. 조건이 열리면 언제든 진행하고, 선택이 자금·인지도·팬덤·충성도를 바꿔요.
      </p>
      <div className="flex flex-col gap-2">
        {STORY.map((ch) => {
          const done = game.storyDone.includes(ch.id);
          const open = unlocked(ch);
          return (
            <article key={ch.id} className={`rounded-3xl p-3.5 shadow-sm ${done ? "bg-[#e6f8f3]" : open ? "bg-white" : "bg-[#f3ece5] opacity-75"}`}>
              <div className="flex items-center gap-2">
                <h3 className="flex-1 font-display text-[16px]">{ch.title}</h3>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${done ? "bg-[#2bb3a3]" : open ? "bg-[#ff5a76]" : "bg-[#8a7a88]"}`}>
                  {done ? "완료" : open ? "진행 가능" : "잠김"}
                </span>
              </div>
              <p className="mt-0.5 text-[12px] text-[#8a7a88]">해금 조건: {ch.unlockText}</p>
              {open && !done && (
                <button type="button" onClick={() => onStart(ch)} aria-label={`${ch.title} 시작`}
                  className="mt-2 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-2.5 font-display text-[15px] text-white active:scale-95">
                  스토리 시작
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function MiniHubPanel({ game, memberId, setMemberId, onPlay, onAudition, onScout }: {
  game: GameState; memberId: string; setMemberId: (id: string) => void;
  onPlay: (kind: MiniKind) => void; onAudition: () => void; onScout: (districtId: string) => void;
}) {
  const scale = game.miniDay === game.day ? Math.max(0.3, 1 - game.miniCount * 0.18) : 1;
  return (
    <div>
      <p className="mb-2 text-[12.5px] font-bold text-[#8a7a88]">
        오늘 미니게임 {game.miniDay === game.day ? game.miniCount : 0}회 · 보상 배율 {Math.round(scale * 100)}% (하루가 지나면 초기화)
      </p>
      <p className="mb-1 text-[12px] font-bold text-[#8a7a88]">리듬/보컬 대상 멤버</p>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="미니게임 대상 멤버">
        {game.members.map((m) => (
          <button key={m.id} type="button" aria-pressed={memberId === m.id} aria-label={`${m.name} 선택`}
            onClick={() => setMemberId(m.id)}
            className={`rounded-full px-3 py-1.5 text-[13px] font-bold active:scale-95 ${memberId === m.id ? "bg-[#ff5a76] text-white" : "bg-[#fdf1e7] text-[#8a7a88]"}`}>
            {m.name}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {([
          { kind: "rhythm" as const, title: "리듬 댄스 공연", desc: `4레인 노트 탭 · 춤/인지도/공연 수익 · 최고 ${game.best.rhythm}점`, icon: Music, color: "#7c5cff" },
          { kind: "vocal" as const, title: "보컬 음정 트레이닝", desc: `길게 눌러 목표 음정 맞추기 · 보컬 상승 · 최고 ${game.best.vocal}점`, icon: Mic, color: "#ff5a76" },
          { kind: "fan" as const, title: "팬미팅 반응 게임", desc: `팬 요청에 맞는 반응 고르기 · 팬덤/굿즈 수익 · 최고 ${game.best.fan}점`, icon: Heart, color: "#f59e0b" },
          { kind: "memory" as const, title: "굿즈 메모리 게임 (신규)", desc: `카드 쌍 맞추기 · 수익/팬덤 · 80점 이상 포토카드 · 최고 ${game.counters.best_memory ?? 0}점`, icon: Gift, color: "#ec4899" },
        ]).map(({ kind, title, desc, icon: Icon, color }) => (
          <button key={kind} type="button" onClick={() => onPlay(kind)} aria-label={`${title} 시작`}
            className="flex items-center gap-3 rounded-3xl bg-white p-3.5 text-left shadow active:scale-[0.98]">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white" style={{ background: color }}>
              <Icon size={24} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[16px]">{title}</span>
              <span className="block text-[12px] text-[#8a7a88]">{desc}</span>
            </span>
            <Play size={20} className="shrink-0 text-[#ff5a76]" aria-hidden />
          </button>
        ))}
        <button type="button" onClick={onAudition} aria-label="방송국 오디션 열기, 80만원"
          className="flex items-center gap-3 rounded-3xl bg-[#2b2430] p-3.5 text-left text-white shadow active:scale-[0.98]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#6366f1]">
            <Sparkles size={24} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[16px]">방송국 오디션</span>
            <span className="block text-[12px] text-white/70">후보 3명 중 선택해 영입 심리전 · 80만원</span>
          </span>
        </button>
      </div>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">구역별 길거리 탐색</h3>
      <div className="grid grid-cols-2 gap-1.5">
        {Object.values(DISTRICTS).map((d) => (
          <button key={d.id} type="button" onClick={() => onScout(d.id)}
            aria-label={`${d.label} 탐색, ${d.cost}만원`}
            className={`rounded-2xl px-3 py-2.5 text-left active:scale-95 ${game.district === d.id ? "bg-[#ffe0e8]" : "bg-white shadow-sm"}`}>
            <span className="block text-[13.5px] font-bold">{d.label} · {d.cost}만원</span>
            <span className="block text-[11.5px] text-[#8a7a88]">{d.desc} · {d.ageMin}~{d.ageMax}세</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function MapPanel({ game, playerPos, timePhase, weather, onZone, onTime, onWeather }: {
  game: GameState; playerPos: { x: number; z: number };
  timePhase: number; weather: Weather;
  onZone: (id: string) => void; onTime: (t: number) => void; onWeather: (w: Weather) => void;
}) {
  return (
    <div>
      <div className="relative h-[190px] overflow-hidden rounded-3xl bg-gradient-to-b from-[#ffe9f0] via-[#fff6ec] to-[#e6f8f3] shadow-inner" role="img" aria-label="월드 맵">
        <div className="absolute right-0 left-0 h-[9%] bg-[#5c5a6e]/35" style={{ top: "52%" }} aria-hidden />
        <div className="absolute right-0 left-0 h-[5%] bg-[#d8cbb8]/70" style={{ top: "70%" }} aria-hidden />
        {ZONES.map((z) => (
          <button key={z.id} type="button" onClick={() => onZone(z.id)} aria-label={`${z.label}로 이동`}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center active:scale-90"
            style={{ left: `${((z.x + 50) / 100) * 100}%`, top: `${((z.z + 17) / 49) * 100}%` }}>
            <span className="h-3 w-3 rounded-full border-2 border-white shadow" style={{ background: z.color }} aria-hidden />
            <span className="mt-0.5 rounded-full bg-white/85 px-1.5 py-px text-[9.5px] font-bold whitespace-nowrap text-[#5c4a58]">{z.label.split(" · ")[0]}</span>
          </button>
        ))}
        <span aria-hidden className="absolute h-3.5 w-3.5 rounded-full border-[3px] border-white bg-[#ff5a76] shadow-lg"
          style={{ left: `${((playerPos.x + 50) / 100) * 100}%`, top: `${((playerPos.z + 17) / 49) * 100}%`, transform: "translate(-50%,-50%)" }} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {ZONES.map((z) => (
          <button key={z.id} type="button" onClick={() => onZone(z.id)} aria-label={`${z.label} 이동`}
            className="rounded-2xl bg-white px-3 py-2.5 text-left shadow-sm active:scale-95">
            <span className="flex items-center gap-1.5 text-[13.5px] font-bold">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: z.color }} aria-hidden /> {z.label}
            </span>
            <span className="mt-0.5 block text-[11.5px] text-[#8a7a88]">{z.desc}</span>
          </button>
        ))}
      </div>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">시간대 · 날씨 (자유 설정)</h3>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="시간대 선택">
        {([
          { t: 0.32, label: "아침" }, { t: 0.5, label: "낮" }, { t: 0.76, label: "노을" }, { t: 0.95, label: "밤" },
        ]).map(({ t, label }) => (
          <button key={label} type="button" aria-label={`${label}으로 시간 변경`} aria-pressed={Math.abs(timePhase - t) < 0.06}
            onClick={() => onTime(t)}
            className={`rounded-full px-3.5 py-2 text-[13px] font-bold active:scale-95 ${Math.abs(timePhase - t) < 0.06 ? "bg-[#2b2430] text-white" : "bg-[#fdf1e7] text-[#8a7a88]"}`}>
            {label}
          </button>
        ))}
        {([
          { w: "sunny" as Weather, label: "맑음" }, { w: "cloudy" as Weather, label: "흐림" },
          { w: "rain" as Weather, label: "비" }, { w: "snow" as Weather, label: "눈" },
        ]).map(({ w, label }) => (
          <button key={w} type="button" aria-label={`날씨 ${label}`} aria-pressed={weather === w}
            onClick={() => onWeather(w)}
            className={`rounded-full px-3.5 py-2 text-[13px] font-bold active:scale-95 ${weather === w ? "bg-[#3b82f6] text-white" : "bg-[#e8f2ff] text-[#5c7a9a]"}`}>
            {label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[12px] text-[#8a7a88]">현재 탐색 구역: {(DISTRICTS[game.district] ?? DISTRICTS.street!).label} · 시간은 실시간으로 흘러요. 밤에는 멤버들이 숙소에서 자고, 아침이 되면 하루가 지나요.</p>
    </div>
  );
}

function OffersPanel({ game, onAccept, onDecline, onManualPromo }: {
  game: GameState;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  onManualPromo: () => void;
}) {
  const team = teamFandom(game);
  const managerFee = game.debuted && game.staff.manager > 0
    ? Math.round(game.staff.manager * (2 + Math.sqrt(team) * 0.35)) : 0;
  return (
    <div>
      <div className="rounded-3xl bg-gradient-to-br from-[#2b2430] to-[#4a2c4d] p-3.5 text-white shadow">
        <p className="font-display text-[18px]">
          {game.debuted ? `팀 팬덤지수 ${Math.floor(team)} · 팀 Lv.${fandomLv(team)}` : "아직 데뷔 전이에요"}
        </p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-white/85">
          {game.debuted
            ? "개인 팬덤지수의 합산이 팀 팬덤지수예요. 개인 팬덤이 높을수록 CF·예능·화보 섭외가 자주, 비싸게 들어와요."
            : "연습생 때는 팬덤지수와 섭외가 없어요. 연습으로 능력치를 확 키워 데뷔하면 그때부터 쌓여요."}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {game.members.map((m) => (
            <span key={m.id} className="rounded-full bg-white/15 px-2.5 py-1 text-[11.5px] font-bold">
              {m.name} 팬덤 {Math.floor(m.fandom)} · {memberTitle(m.fandom)}{m.fandom > 0 ? ` Lv.${fandomLv(m.fandom)}` : ""}
            </span>
          ))}
        </div>
        <p className="mt-2.5 text-[12px] font-bold text-[#ffd166]">
          매니저 {game.staff.manager > 0 ? `Lv.${game.staff.manager} · 공연/방송 자동 일정 출연료 +${managerFee}만원/일 · CF 단가 +${game.staff.manager * 20}%` : "없음 · 공연/방송 일정 보너스 0, 대표가 직접 챙겨야 해요"}
          <br />
          마케팅 실장 {game.staff.promo > 0 ? `Lv.${game.staff.promo} · 자동 홍보 팬덤 +${(game.staff.promo * 0.9).toFixed(1)}/일 · CF 섭외 확률 +${game.staff.promo * 35}%` : "없음 · 자동 홍보 0, 대표 직접 홍보만 가능해요"}
        </p>
      </div>

      <button type="button" onClick={onManualPromo} disabled={game.lastManualPromoDay === game.day}
        aria-label="대표 직접 홍보하기"
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#3b82f6] to-[#7c5cff] py-3 font-display text-[16px] text-white shadow active:scale-95 disabled:opacity-45">
        <Megaphone size={18} aria-hidden />
        {game.lastManualPromoDay === game.day ? "오늘 대표 홍보 완료" : game.debuted ? "대표 동행 홍보하기 (하루 1회)" : "대표가 연습생 데리고 홍보하기 (하루 1회)"}
      </button>

      <h3 className="mt-4 mb-1.5 font-display text-[15px]">대기 중인 섭외 오퍼 {game.offers.length}건</h3>
      {game.offers.length === 0 ? (
        <p className="rounded-2xl bg-white px-3.5 py-4 text-center text-[13px] font-bold text-[#8a7a88] shadow-sm">
          {game.debuted
            ? "아직 섭외가 없어요. 개인 팬덤 12 이상부터 오퍼가 들어오기 시작해요. 홍보 스케줄과 앨범으로 팬덤을 키우세요."
            : "데뷔하면 개인 팬덤에 따라 CF·예능 섭외가 들어와요."}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {game.offers.map((o) => {
            const member = game.members.find((m) => m.id === o.memberId);
            return (
              <article key={o.id} className="rounded-3xl bg-white p-3.5 shadow-[0_4px_16px_rgba(214,164,140,0.35)]">
                <div className="flex items-center gap-3">
                  {member && <PersonAvatar look={member.look} size={52} />}
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[16px] leading-tight">{o.memberName} · {o.kind}</p>
                    <p className="text-[12px] font-bold text-[#8a7a88]">{o.brand} · {o.expiresDay - game.day}일 안에 결정하세요</p>
                    <p className="mt-0.5 text-[12.5px] font-bold text-[#e5484d]">
                      {o.kind === "CF 촬영"
                        ? `기본 보수 ${o.reward}만원 · 개인 팬덤 +${o.fandomGain} · 촬영 등급(S ×1.6~C ×0.75)에 따라 배율 적용 · 광고판 게시`
                        : `보수 ${o.reward}만원 · 개인 팬덤 +${o.fandomGain} · 인지도 +${o.fameGain} · 피로 +${o.fatigue}`}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex gap-1.5">
                  <button type="button" onClick={() => onAccept(o.id)}
                    aria-label={o.kind === "CF 촬영"
                      ? `${o.memberName} ${o.brand} CF 촬영하러 가기, 기본 보수 ${o.reward}만원`
                      : `${o.memberName} ${o.kind} 섭외 수락, 보수 ${o.reward}만원`}
                    className="flex-1 rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-2.5 font-display text-[15px] text-white active:scale-95">
                    {o.kind === "CF 촬영" ? "촬영하러 가기" : "수락하기"}
                  </button>
                  <button type="button" onClick={() => onDecline(o.id)}
                    aria-label={`${o.memberName} ${o.kind} 섭외 거절`}
                    className="rounded-full bg-[#fdf1e7] px-4 py-2.5 text-[13px] font-bold text-[#8a7a88] active:scale-95">
                    거절
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CompanyPanel({ game, onStaff, onFacility, onOutfit, onStrategy, onMoveBuilding }: {
  game: GameState;
  onStaff: (key: "trainer" | "manager" | "promo") => void;
  onFacility: (key: "practice" | "studio" | "dorm") => void;
  onOutfit: (id: string) => void;
  onStrategy: (id: string) => void;
  onMoveBuilding: () => void;
}) {
  const mb = monthlyBill(game);
  const building = buildingOf(game);
  const nextBuilding = BUILDINGS[game.building + 1];
  return (
    <div>
      <p className="mb-2.5 rounded-2xl bg-[#f3efff] px-3 py-2 text-[12.5px] font-bold text-[#5b4a8a]">
        자산 {fmtMoney(game.money)} · 다음 월 납부 {fmtMoney(mb.total)} (임대·인건비 {fmtMoney(mb.rent)} + 생활비 {fmtMoney(mb.living)})
      </p>
      <h3 className="mb-1.5 font-display text-[15px]">회사 건물 · 이사</h3>
      <div className="rounded-3xl bg-gradient-to-br from-[#2b2430] to-[#4a2c4d] p-3.5 text-white shadow">
        <div className="flex items-center gap-1.5" aria-label={`건물 단계 ${game.building + 1}/${BUILDINGS.length}`}>
          {BUILDINGS.map((b, i) => (
            <span key={b.name} className={`flex-1 rounded-full py-1 text-center text-[10.5px] font-bold ${i === game.building ? "bg-[#ffd166] text-[#7a4d00]" : i < game.building ? "bg-white/35 text-white" : "bg-white/12 text-white/60"}`}>
              {b.name}
            </span>
          ))}
        </div>
        <p className="mt-2.5 font-display text-[19px]">현재 거점: {building.name}</p>
        <p className="text-[12.5px] leading-relaxed text-white/85">
          {building.desc} 월 임대료 {building.rent}만원 · 연습 효율 ×{building.practiceMult} · 섭외 조건 ×{building.offerMult}
        </p>
        {nextBuilding ? (
          <button type="button" onClick={onMoveBuilding} disabled={game.money < nextBuilding.moveCost}
            aria-label={`${nextBuilding.name}으로 이사하기, 비용 ${nextBuilding.moveCost}만원`}
            className="mt-3 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white shadow active:scale-95 disabled:opacity-45">
            {nextBuilding.name}(으)로 이사하기 · {fmtMoney(nextBuilding.moveCost)}
          </button>
        ) : (
          <p className="mt-3 rounded-full bg-white/15 py-2.5 text-center text-[13px] font-bold">대형 사옥 달성! 더 큰 건물은 없어요</p>
        )}
        {nextBuilding && (
          <p className="mt-1.5 text-center text-[11.5px] text-white/70">
            이사 후 월 임대료 {nextBuilding.rent}만원 · 연습 효율 ×{nextBuilding.practiceMult} · 섭외 조건 ×{nextBuilding.offerMult}
            {game.money < nextBuilding.moveCost && ` · ${fmtMoney(nextBuilding.moveCost - game.money)} 더 모아야 해요`}
          </p>
        )}
      </div>
      <h3 className="mb-1.5 font-display text-[15px]">사업 방향 (자유 전환)</h3>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="사업 방향">
        {STRATEGIES.map((st) => (
          <button key={st.id} type="button" aria-pressed={game.strategy === st.id} aria-label={`${st.label} 전략`}
            onClick={() => onStrategy(st.id)}
            className={`rounded-2xl px-3 py-2.5 text-left active:scale-95 ${game.strategy === st.id ? "bg-[#2b2430] text-white" : "bg-white shadow-sm"}`}>
            <span className="block text-[13.5px] font-bold">{st.label}</span>
            <span className={`block text-[11.5px] ${game.strategy === st.id ? "text-white/70" : "text-[#8a7a88]"}`}>{st.desc}</span>
          </button>
        ))}
      </div>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">스태프 섭외</h3>
      <p className="mb-1.5 text-[12px] font-bold text-[#8a7a88]">스태프가 없으면 대표가 직접 아이돌을 데리고 홍보해야 해요. 섭외하면 자동화·보너스가 붙고 월급이 경영 비용에 반영돼요.</p>
      <div className="flex flex-col gap-1.5">
        {STAFF_DEFS.map((def) => {
          const level = game.staff[def.key];
          const cost = def.baseCost * (level + 1);
          return (
            <div key={def.key} className="flex items-center gap-2 rounded-2xl bg-white p-3 shadow-sm">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold">{def.label} <span className="text-[#f59e0b]">{"★".repeat(level)}{"☆".repeat(3 - level)}</span></p>
                <p className="text-[11.5px] text-[#8a7a88]">{def.desc} · 월급 {def.salary}만원/레벨</p>
              </div>
              <button type="button" disabled={level >= 3} onClick={() => onStaff(def.key)}
                aria-label={`${def.label} ${level >= 3 ? "최고 레벨" : level === 0 ? `섭외하기 ${cost}만원` : `레벨업 ${cost}만원`}`}
                className="shrink-0 rounded-full bg-[#7c5cff] px-3.5 py-2 text-[13px] font-bold text-white active:scale-95 disabled:opacity-45">
                {level >= 3 ? "MAX" : level === 0 ? `섭외 ${cost}만원` : `${cost}만원`}
              </button>
            </div>
          );
        })}
      </div>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">시설 업그레이드</h3>
      <div className="flex flex-col gap-1.5">
        {FACILITY_DEFS.map((def) => {
          const level = game.facilities[def.key];
          const cost = def.baseCost * (level + 1);
          return (
            <div key={def.key} className="flex items-center gap-2 rounded-2xl bg-white p-3 shadow-sm">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold">{def.label} <span className="text-[#f59e0b]">{"★".repeat(level)}{"☆".repeat(3 - level)}</span></p>
                <p className="text-[11.5px] text-[#8a7a88]">{def.desc}</p>
              </div>
              <button type="button" disabled={level >= 3} onClick={() => onFacility(def.key)}
                aria-label={`${def.label} ${level >= 3 ? "최고 레벨" : `업그레이드 ${cost}만원`}`}
                className="shrink-0 rounded-full bg-[#2bb3a3] px-3.5 py-2 text-[13px] font-bold text-white active:scale-95 disabled:opacity-45">
                {level >= 3 ? "MAX" : `${cost}만원`}
              </button>
            </div>
          );
        })}
      </div>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">무대 의상 컬렉션</h3>
      <div className="grid grid-cols-2 gap-1.5">
        {OUTFITS.map((o) => {
          const owned = game.outfits.includes(o.id);
          const equippedNow = game.equippedOutfit === o.id;
          return (
            <button key={o.id} type="button" onClick={() => onOutfit(o.id)}
              aria-label={`${o.label} ${owned ? "착용" : `구매 ${o.cost}만원`}`}
              className={`rounded-2xl px-3 py-2.5 text-left active:scale-95 ${equippedNow ? "bg-[#ffe0e8] ring-2 ring-[#ff5a76]" : "bg-white shadow-sm"}`}>
              <span className="flex items-center gap-1.5 text-[13.5px] font-bold">
                <span className="h-3.5 w-3.5 rounded-full border border-white shadow" style={{ background: o.color || "linear-gradient(135deg,#ff5a76,#7c5cff)" }} aria-hidden />
                {o.label}
              </span>
              <span className="mt-0.5 block text-[11.5px] text-[#8a7a88]">{o.desc}</span>
              <span className="mt-1 block text-[12px] font-bold text-[#e5484d]">
                {equippedNow ? "착용 중" : owned ? "착용하기" : `${o.cost}만원 구매`} · 매력+{o.charm} 앨범+{o.fame}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CollectionPanel({ game, missions, endingProgress, onClaimEnding, onClaimMission }: {
  game: GameState;
  missions: { id: string; label: string; cur: number; target: number; reward: number }[];
  endingProgress: (id: string) => { met: boolean; text: string };
  onClaimEnding: (id: string) => void;
  onClaimMission: (id: string, reward: number) => void;
}) {
  return (
    <div>
      <div className="grid grid-cols-4 gap-1.5 text-center">
        {[
          { label: "팬덤", value: `${Math.floor(game.fandom)}` },
          { label: "라이벌", value: `${Math.floor(game.rivalFame)}` },
          { label: "공연", value: `${game.totalConcerts}회` },
          { label: "팬미팅", value: `${game.fanMeetings}회` },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-2xl bg-white py-2 shadow-sm">
            <p className="text-[11px] font-bold text-[#8a7a88]">{label}</p>
            <p className="font-display text-[15px]">{value}</p>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-center text-[12px] font-bold text-[#8a7a88]">
        {fandomLevel(game.fandom)} · 라이벌 그룹 네온벨 인지도 {Math.floor(game.rivalFame)}
        {game.fame >= game.rivalFame ? " — 우리가 앞서고 있어요!" : " — 따라잡아야 해요!"}
      </p>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">멀티 엔딩 도감</h3>
      <div className="flex flex-col gap-1.5">
        {ENDINGS.map((e) => {
          const prog = endingProgress(e.id);
          const seen = game.endingsSeen.includes(e.id);
          return (
            <article key={e.id} className={`rounded-2xl p-3 shadow-sm ${seen ? "bg-[#fff6ec]" : "bg-white"}`}>
              <div className="flex items-center gap-2">
                <Trophy size={17} className={seen ? "text-[#f59e0b]" : "text-[#d8c8d0]"} aria-hidden />
                <h4 className="flex-1 font-display text-[15px]">{e.title}</h4>
                {seen && <span className="rounded-full bg-[#f59e0b] px-2 py-0.5 text-[11px] font-bold text-white">달성</span>}
              </div>
              <p className="mt-0.5 text-[12px] text-[#5c4a58]">{e.desc}</p>
              <p className="text-[12px] font-bold text-[#8a7a88]">조건: {e.condition} · 진행: {prog.text}</p>
              {prog.met && e.id !== "bankrupt" && (
                <button type="button" onClick={() => onClaimEnding(e.id)} aria-label={`${e.title} 보기`}
                  className="mt-2 w-full rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ff5a76] py-2.5 font-display text-[15px] text-white active:scale-95">
                  {seen ? "엔딩 다시 보기" : "엔딩 달성!"}
                </button>
              )}
            </article>
          );
        })}
      </div>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">미션</h3>
      <div className="flex flex-col gap-1.5">
        {missions.map((m) => {
          const done = m.cur >= m.target;
          const claimed = game.claimedMissions.includes(m.id);
          return (
            <div key={m.id} className="rounded-2xl bg-white p-3 shadow-sm">
              <div className="flex items-center gap-2">
                <p className="flex-1 text-[13.5px] font-bold">{m.label}</p>
                <span className="text-[12px] font-bold text-[#8a7a88]">{Math.min(m.cur, m.target)}/{m.target}</span>
                {done && !claimed && (
                  <button type="button" onClick={() => onClaimMission(m.id, m.reward)} aria-label={`${m.label} 보상 ${m.reward}만원 받기`}
                    className="rounded-full bg-[#f59e0b] px-3 py-1.5 text-[12.5px] font-bold text-white active:scale-95">
                    +{m.reward}만원
                  </button>
                )}
                {claimed && <span className="text-[12px] font-bold text-[#2bb3a3]">완료</span>}
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#f6e8dd]">
                <div className="h-full rounded-full bg-[#f59e0b]" style={{ width: `${clamp((m.cur / m.target) * 100, 0, 100)}%` }} aria-hidden />
              </div>
            </div>
          );
        })}
      </div>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">트로피 · 기록</h3>
      <div className="flex flex-wrap gap-1.5">
        {game.trophies.length === 0 && <p className="text-[12.5px] text-[#8a7a88]">아직 트로피가 없어요. 라이벌 추월, 미니게임 90점 등에 도전하세요.</p>}
        {game.trophies.map((t) => (
          <span key={t} className="flex items-center gap-1 rounded-full bg-[#fff0d6] px-2.5 py-1 text-[12px] font-bold text-[#b97a0a]">
            <Trophy size={13} aria-hidden /> {t}
          </span>
        ))}
      </div>
      <p className="mt-2 text-[12.5px] text-[#5c4a58]">
        미니게임 최고 기록 — 리듬 {game.best.rhythm}점 · 보컬 {game.best.vocal}점 · 팬미팅 {game.best.fan}점 ·
        앨범 {game.albums.length}장 · 탐색 {game.scoutCount}회 · 스토리 {game.storyDone.length}/6장
      </p>
    </div>
  );
}
