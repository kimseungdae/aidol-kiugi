// 대형 확장 콘텐츠 데이터: 스토리/엔딩/이벤트/의상/구역 + 미니게임 3종
import { useEffect, useRef, useState } from "react";
import { Heart, Music, Mic, Sparkles, Star, Trophy, X } from "lucide-react";

// ---------- 구역 ----------
export interface Zone { id: string; label: string; x: number; z: number; desc: string; color: string }
export const ZONES: Zone[] = [
  { id: "company", label: "회사 · 사무실", x: 11.5, z: -3.2, desc: "경영 데스크와 소파가 있는 본사", color: "#2bb3a3" },
  { id: "practice", label: "연습실", x: -11.5, z: -3.2, desc: "거울 앞에서 춤·보컬 연습", color: "#7c5cff" },
  { id: "stage", label: "드림 스테이지", x: 0, z: -6.2, desc: "데뷔 쇼케이스와 군무 공연", color: "#ff5a76" },
  { id: "studio", label: "녹음실", x: -25.5, z: 1.8, desc: "보컬 미니게임과 앨범 녹음", color: "#3b82f6" },
  { id: "dorm", label: "숙소", x: 25.5, z: 1.8, desc: "멤버 상담과 휴식 공간", color: "#f59e0b" },
  { id: "hongdae", label: "홍대 거리", x: -24, z: 21, desc: "버스킹과 젊은 후보들이 모이는 거리", color: "#ec4899" },
  { id: "school", label: "학교 앞", x: -11, z: 20.5, desc: "어린 연습생 후보를 찾기 좋아요", color: "#14b8a6" },
  { id: "cafe", label: "카페 · 상점가", x: 1, z: 21, desc: "팬미팅과 의상 쇼핑", color: "#f97316" },
  { id: "broadcast", label: "방송국", x: 13, z: 20.5, desc: "오디션과 방송 출연", color: "#6366f1" },
  { id: "venue", label: "공연장", x: 26, z: 21, desc: "리듬 댄스와 대형 콘서트", color: "#e5484d" },
  { id: "gangnam", label: "강남 거리", x: 16, z: 4.6, desc: "희귀 후보가 있지만 탐색비가 비싸요", color: "#b97a0a" },
  { id: "park", label: "한강공원 · 포토존", x: -27, z: -12.5, desc: "벚꽃 포토존과 축제 배너가 있는 공원", color: "#ff9eb5" },
  { id: "daehakro", label: "대학로", x: -43, z: 8, desc: "연극·버스킹의 거리, 표현력 좋은 후보", color: "#f97316" },
  { id: "seongsu", label: "성수동", x: 43, z: 8, desc: "팝업스토어와 카페거리, 브랜드 감각 후보", color: "#0ea5e9" },
];

export interface District { id: string; label: string; cost: number; rareBoost: number; ageMin: number; ageMax: number; x: number; z: number; desc: string }
export const DISTRICTS: Record<string, District> = {
  street: { id: "street", label: "회사 앞 거리", cost: 10, rareBoost: 0, ageMin: 14, ageMax: 28, x: -6, z: 4.7, desc: "기본 탐색 구역" },
  hongdae: { id: "hongdae", label: "홍대 거리", cost: 14, rareBoost: 0.05, ageMin: 16, ageMax: 26, x: -24, z: 21, desc: "춤·보컬 후보가 많아요" },
  school: { id: "school", label: "학교 앞", cost: 8, rareBoost: 0.02, ageMin: 14, ageMax: 19, x: -11, z: 20.5, desc: "어린 연습생이 많아요" },
  gangnam: { id: "gangnam", label: "강남 거리", cost: 28, rareBoost: 0.14, ageMin: 18, ageMax: 28, x: 16, z: 4.6, desc: "희귀 후보 확률 대폭 상승" },
  broadcast: { id: "broadcast", label: "방송국 앞", cost: 20, rareBoost: 0.09, ageMin: 17, ageMax: 27, x: 13, z: 20.5, desc: "방송 지망생이 모여요" },
  daehakro: { id: "daehakro", label: "대학로", cost: 16, rareBoost: 0.07, ageMin: 16, ageMax: 27, x: -43, z: 8, desc: "연극·버스킹으로 다져진 표현력" },
  seongsu: { id: "seongsu", label: "성수동", cost: 22, rareBoost: 0.1, ageMin: 18, ageMax: 28, x: 43, z: 8, desc: "브랜드·패션 감각이 뛰어나요" },
};

// ---------- 의상 ----------
export interface Outfit { id: string; label: string; cost: number; color: string; charm: number; fame: number; desc: string }
export const OUTFITS: Outfit[] = [
  { id: "basic", label: "기본 연습복", cost: 0, color: "", charm: 0, fame: 0, desc: "멤버 각자의 색상" },
  { id: "pink", label: "핑크 드림", cost: 120, color: "#ff5a76", charm: 2, fame: 3, desc: "사랑스러운 청량 컨셉" },
  { id: "violet", label: "바이올렛 나이트", cost: 220, color: "#7c5cff", charm: 3, fame: 5, desc: "신비로운 걸크러시" },
  { id: "gold", label: "골든 스타", cost: 450, color: "#d9a514", charm: 5, fame: 9, desc: "정상급 무대 의상" },
  { id: "mint", label: "민트 소다", cost: 180, color: "#14b8a6", charm: 2, fame: 4, desc: "상큼한 여름 컨셉" },
  { id: "crimson", label: "크림슨 퀸", cost: 650, color: "#b91c3f", charm: 7, fame: 12, desc: "전설의 레드 카펫 룩" },
  { id: "sky", label: "스카이 세일러", cost: 160, color: "#38bdf8", charm: 2, fame: 4, desc: "청량한 세일러 컨셉" },
  { id: "peach", label: "피치 블라썸", cost: 240, color: "#ffb59e", charm: 4, fame: 6, desc: "봄꽃 같은 복숭아빛 의상" },
  { id: "mono", label: "모노 시크", cost: 320, color: "#3f3f46", charm: 4, fame: 8, desc: "시크한 블랙앤화이트" },
  { id: "rainbow", label: "레인보우 팝", cost: 520, color: "#f472b6", charm: 6, fame: 11, desc: "축제 무대용 팝 컬러" },
];

// ---------- 스태프 / 시설 ----------
export const STAFF_DEFS = [
  { key: "trainer", label: "트레이너", desc: "연습 효과 +12%/레벨, 데뷔 후 미미한 상승을 보완", baseCost: 150, salary: 18 },
  { key: "manager", label: "매니저", desc: "공연·방송 일정 자동 관리(출연료 보너스), CF 단가 +20%/레벨, 피로 감소", baseCost: 130, salary: 15 },
  { key: "promo", label: "마케팅 실장", desc: "홍보 자동화·팬덤 성장 가속, CF 섭외 확률 +35%/레벨", baseCost: 140, salary: 16 },
] as const;
export const FACILITY_DEFS = [
  { key: "practice", label: "연습실 확장", desc: "춤 연습 효과 상승", baseCost: 180 },
  { key: "studio", label: "녹음실 업그레이드", desc: "보컬 연습·앨범 곡 평가 상승", baseCost: 200 },
  { key: "dorm", label: "숙소 개선", desc: "휴식 회복·충성도 상승", baseCost: 160 },
] as const;
export const STRATEGIES = [
  { id: "balanced", label: "균형 성장", desc: "모든 분야 무난하게" },
  { id: "performance", label: "공연 중심", desc: "콘서트·리듬 보상과 앨범 점수 상승" },
  { id: "broadcast", label: "방송 중심", desc: "인지도 성장과 오디션 후보 질 상승" },
  { id: "fandom", label: "팬덤 중심", desc: "팬미팅·팬덤 수익 상승" },
] as const;

// ---------- 스토리 ----------
export interface StoryEffect { money?: number; fame?: number; fandom?: number; loyalty?: number; flag?: string }
export interface StoryChoice { label: string; result: string; effect: StoryEffect }
export interface StoryChapter {
  id: string; title: string; unlockText: string;
  lines: { speaker: string; text: string }[];
  choices: StoryChoice[];
}
export const STORY: StoryChapter[] = [
  {
    id: "ch1", title: "1장 · 반지하의 꿈", unlockText: "게임 시작",
    lines: [
      { speaker: "대표님", text: "반지하 연습실, 곰팡이 냄새와 꿈 냄새가 같이 나네. 그래도 여기서 시작하는 거야. 언젠가 큰 빌딩으로 이사 가자." },
      { speaker: "서연", text: "대표님, 저희 정말 데뷔할 수 있을까요? 연습실 거울 앞에서 매일 다짐해요." },
      { speaker: "대표님", text: "할 수 있어. 거리에서 멤버를 모으고, 매일 연습하면 돼. 순서는 네가 정하는 거야." },
    ],
    choices: [
      { label: "홍보 전단지를 대량 인쇄한다 (-30만원, 인지도+8)", result: "동네 곳곳에 전단지가 붙었어요. 사람들이 회사 이름을 기억하기 시작해요.", effect: { money: -30, fame: 8 } },
      { label: "연습에 집중한다 (충성도+10)", result: "멤버들이 대표님의 믿음에 감동했어요. 연습실 열기가 뜨거워요.", effect: { loyalty: 10 } },
      { label: "투자자를 찾아다닌다 (+80만원, 팬덤-5)", result: "작은 투자를 받았지만, 상업적이라는 소문이 조금 돌았어요.", effect: { money: 80, fandom: -5 } },
    ],
  },
  {
    id: "ch2", title: "2장 · 첫 번째 동료", unlockText: "멤버 2명 이상",
    lines: [
      { speaker: "새 멤버", text: "저… 정말 여기서 시작해도 될까요? 큰 기획사 오디션에서 떨어졌거든요." },
      { speaker: "서연", text: "우리도 다 그래! 같이 연습하면 돼. 거울 앞 자리, 비워뒀어." },
      { speaker: "대표님", text: "팀이 만들어지고 있다. 이제 각자의 색깔을 어떻게 섞을지가 중요해." },
    ],
    choices: [
      { label: "팀워크 캠프를 연다 (-40만원, 충성도+15)", result: "합숙 캠프에서 멤버들이 밤새 이야기꽃을 피웠어요. 케미가 폭발해요!", effect: { money: -40, loyalty: 15, flag: "camp" } },
      { label: "개인 레슨에 투자한다 (-60만원)", result: "각자 약점을 보완했어요. 실력이 한 단계 올랐어요.", effect: { money: -60, flag: "lesson" } },
      { label: "길거리 버스킹으로 실전 경험을 쌓는다 (인지도+12)", result: "홍대 버스킹에 사람들이 모였어요! 첫 팬이 생겼어요.", effect: { fame: 12, fandom: 10 } },
    ],
  },
  {
    id: "ch3", title: "3장 · 데뷔 쇼케이스", unlockText: "데뷔 완료",
    lines: [
      { speaker: "기자", text: "신인 그룹의 데뷔 무대, 관객 반응이 뜨겁습니다! 다음 앨범 계획은요?" },
      { speaker: "멤버들", text: "대표님! 우리 해냈어요! 무대 조명이 아직도 눈앞에 아른거려요." },
      { speaker: "대표님", text: "이제 시작이야. 앨범, 방송, 팬미팅… 어떤 길로 갈지 우리가 정하자." },
    ],
    choices: [
      { label: "팬미팅을 크게 연다 (-50만원, 팬덤+25)", result: "첫 팬미팅 대성공! 팬덤 이름 공모전이 시작됐어요.", effect: { money: -50, fandom: 25 } },
      { label: "방송 출연에 집중한다 (인지도+18)", result: "음악방송 무대가 화제가 됐어요. 검색 순위가 올랐어요.", effect: { fame: 18 } },
      { label: "다음 앨범 제작에 몰두한다 (충성도+8)", result: "녹음실에서 밤샘 작업. 멤버들의 눈빛이 달라졌어요.", effect: { loyalty: 8, flag: "albumfocus" } },
    ],
  },
  {
    id: "ch4", title: "4장 · 라이벌 등장", unlockText: "앨범 1장 이상 발매",
    lines: [
      { speaker: "뉴스", text: "대형 기획사의 신인 그룹 '네온벨'이 차트를 휩쓸고 있습니다." },
      { speaker: "멤버", text: "대표님, 네온벨이랑 같은 날 컴백이래요… 우리 괜찮을까요?" },
      { speaker: "대표님", text: "라이벌은 우리를 강하게 만들어. 정면승부할지, 우리만의 길을 갈지 정하자." },
    ],
    choices: [
      { label: "정면승부! 같은 주 컴백한다 (인지도+15, 위험)", result: "화제성 폭발! 비교 기사 속에서 우리만의 색깔이 빛났어요.", effect: { fame: 15, flag: "rivalfight" } },
      { label: "팬덤 결속에 집중한다 (팬덤+30)", result: "팬들이 자발적으로 응원 캠페인을 시작했어요.", effect: { fandom: 30 } },
      { label: "라이벌과 합동 무대를 제안한다 (인지도+10, 팬덤+10)", result: "훈훈한 합동 무대가 화제가 됐어요. 두 팬덤 모두 좋아해요.", effect: { fame: 10, fandom: 10, flag: "rivalfriend" } },
    ],
  },
  {
    id: "ch5", title: "5장 · 위기", unlockText: "인지도 80 이상 또는 90일 경과",
    lines: [
      { speaker: "기자", text: "멤버의 과거 발언이 논란이 되고 있습니다. 회사 입장은요?" },
      { speaker: "멤버", text: "대표님… 저 때문에 다 망치는 건 아닐까요? 밤에 잠이 안 와요." },
      { speaker: "대표님", text: "위기일수록 팀이 뭉쳐야 해. 어떻게 대응할지가 우리를 정의할 거야." },
    ],
    choices: [
      { label: "진심 어린 사과와 소통을 택한다 (충성도+20, 팬덤+15)", result: "솔직한 소통에 팬들이 마음을 열었어요. 위기를 극복했어요!", effect: { loyalty: 20, fandom: 15, flag: "crisis_overcome" } },
      { label: "법적 대응과 강경 입장을 낸다 (-70만원, 인지도+10)", result: "논란은 가라앉았지만 멤버들이 지쳤어요.", effect: { money: -70, fame: 10, flag: "crisis_overcome" } },
      { label: "활동을 잠시 쉬고 재정비한다 (인지도-10, 충성도+12)", result: "쉬는 동안 멤버들이 더 단단해졌어요. 복귀 무대를 준비해요.", effect: { fame: -10, loyalty: 12, flag: "crisis_overcome" } },
    ],
  },
  {
    id: "ch6", title: "6장 · 정상 도전", unlockText: "인지도 200 이상 또는 앨범 3장",
    lines: [
      { speaker: "뉴스", text: "연말 시상식 대상 후보에 올랐습니다! 작은 사무실에서 시작한 기적입니다." },
      { speaker: "멤버들", text: "대표님, 처음 그 작은 연습실 기억나세요? 여기까지 왔어요." },
      { speaker: "대표님", text: "다음 목표를 정하자. 월드투어, 대형 기획사와의 제휴, 아니면 우리만의 길." },
    ],
    choices: [
      { label: "월드투어를 선언한다 (인지도+30)", result: "해외 팬들이 환호해요! 월드투어 준비가 시작됐어요.", effect: { fame: 30, flag: "worldtour" } },
      { label: "대형 기획사 인수 제안을 검토한다 (+300만원)", result: "거액의 제안이 들어왔어요. 회사의 가치가 인정받았어요.", effect: { money: 300, flag: "acquisition" } },
      { label: "독립 노선을 선언한다 (팬덤+40, 충성도+15)", result: "\"우리는 우리 길로 간다\" 선언에 팬덤이 폭발했어요.", effect: { fandom: 40, loyalty: 15, flag: "independent" } },
    ],
  },
];

// ---------- 엔딩 ----------
export interface EndingDef { id: string; title: string; desc: string; condition: string }
export const ENDINGS: EndingDef[] = [
  { id: "worldtour", title: "월드투어 엔딩", desc: "전 세계 무대를 누비는 글로벌 그룹이 됐어요.", condition: "인지도 600 + 앨범 4장" },
  { id: "acquisition", title: "대형 기획사 인수 엔딩", desc: "회사의 가치를 인정받아 거액에 인수됐어요.", condition: "자산 3,000만원" },
  { id: "crisis", title: "위기 극복 엔딩", desc: "논란과 위기를 이겨내고 더 단단한 팀이 됐어요.", condition: "위기 극복 + 인지도 250" },
  { id: "independent", title: "독립 레전드 엔딩", desc: "대형 기획사 없이 팬덤과 함께 정상에 섰어요.", condition: "팬덤 500 + 인지도 400" },
  { id: "daily", title: "평범한 일상 엔딩", desc: "화려하진 않아도 멤버들과 행복한 나날을 보냈어요.", condition: "360일 운영" },
  { id: "bankrupt", title: "파산 엔딩", desc: "자산이 마이너스가 되어 회사가 문을 닫았어요.", condition: "자산 마이너스" },
];

// ---------- 돌발/고민 이벤트 ----------
export interface GameEvent {
  id: string; kind: "돌발" | "고민" | "기회"; title: string; body: string;
  choices: StoryChoice[];
}
export const EVENTS: GameEvent[] = [
  { id: "ev1", kind: "돌발", title: "멤버의 즉흥 버스킹", body: "멤버가 홍대에서 즉흥 버스킹을 했고 영상이 바이럴됐어요!", choices: [
    { label: "공식 채널에 올린다 (인지도+10)", result: "조회수가 폭발했어요!", effect: { fame: 10, fandom: 8 } },
    { label: "조용히 넘어간다", result: "멤버가 조금 아쉬워해요.", effect: { loyalty: -3 } } ] },
  { id: "ev2", kind: "고민", title: "슬럼프 상담", body: "멤버가 \"실력이 안 느는 것 같아요\"라며 고민을 털어놨어요.", choices: [
    { label: "함께 연습 계획을 다시 짠다 (충성도+12)", result: "눈빛이 다시 살아났어요.", effect: { loyalty: 12 } },
    { label: "하루 휴가를 준다 (-20만원)", result: "푹 쉬고 돌아와 컨디션이 좋아요.", effect: { money: -20, loyalty: 8 } } ] },
  { id: "ev3", kind: "기회", title: "광고 모델 제안", body: "음료 브랜드에서 광고 모델 제안이 왔어요.", choices: [
    { label: "수락한다 (+120만원, 인지도+6)", result: "광고가 화제가 됐어요!", effect: { money: 120, fame: 6 } },
    { label: "음악에 집중하겠다며 거절", result: "팬들이 진정성을 칭찬해요.", effect: { fandom: 10 } } ] },
  { id: "ev4", kind: "돌발", title: "연습실 에어컨 고장", body: "한여름 연습실 에어컨이 고장났어요. 멤버들이 땀범벅이에요.", choices: [
    { label: "바로 수리한다 (-45만원)", result: "시원한 연습실 복귀!", effect: { money: -45, loyalty: 5 } },
    { label: "선풍기로 버틴다 (충성도-6)", result: "멤버들이 지쳐 보여요…", effect: { loyalty: -6 } } ] },
  { id: "ev5", kind: "고민", title: "진로 고민", body: "멤버가 \"이 길이 맞는지 모르겠어요\"라고 해요.", choices: [
    { label: "데뷔 무대 영상을 함께 본다 (충성도+14)", result: "\"저때 정말 행복했어요\"라며 웃었어요.", effect: { loyalty: 14 } },
    { label: "솔직하게 미래를 이야기한다 (충성도+8)", result: "마음이 한결 가벼워졌대요.", effect: { loyalty: 8 } } ] },
  { id: "ev6", kind: "기회", title: "해외 팬레터", body: "해외 팬들의 응원 영상이 도착했어요!", choices: [
    { label: "답장 영상을 찍는다 (팬덤+18)", result: "해외 팬덤이 커지고 있어요.", effect: { fandom: 18 } },
    { label: "굿즈를 제작한다 (-60만원, +90만원 기대)", result: "굿즈가 완판됐어요!", effect: { money: 30, fandom: 8 } } ] },
  { id: "ev7", kind: "돌발", title: "안무 영상 챌린지 유행", body: "우리 안무를 따라 하는 챌린지가 유행 중이에요!", choices: [
    { label: "멤버들이 직접 참여한다 (인지도+14)", result: "챌린지가 더 커졌어요!", effect: { fame: 14, fandom: 10 } },
    { label: "지켜본다", result: "유행이 조용히 지나갔어요.", effect: {} } ] },
  { id: "ev8", kind: "고민", title: "멤버 간 의견 충돌", body: "컨셉 방향을 두고 멤버들 의견이 갈렸어요.", choices: [
    { label: "전원 회의를 연다 (충성도+10)", result: "서로 이해하고 더 좋은 아이디어가 나왔어요.", effect: { loyalty: 10, flag: "teamwork" } },
    { label: "대표가 결정한다 (충성도-4)", result: "결정은 났지만 아쉬움이 남아요.", effect: { loyalty: -4 } } ] },
  { id: "ev9", kind: "기회", title: "지역 축제 초청", body: "지역 축제 메인 무대 초청이 왔어요.", choices: [
    { label: "출연한다 (+70만원, 인지도+8)", result: "축제 관객이 열광했어요!", effect: { money: 70, fame: 8 } },
    { label: "앨범 작업에 집중한다", result: "녹음에 몰두했어요.", effect: { loyalty: 5 } } ] },
  { id: "ev10", kind: "돌발", title: "팬의 깜짝 선물", body: "팬이 연습실 앞에 응원 현수막과 간식을 보냈어요.", choices: [
    { label: "인증샷을 올린다 (팬덤+12)", result: "팬들이 감동했어요.", effect: { fandom: 12, loyalty: 6 } },
    { label: "멤버들과 나눠 먹는다 (충성도+8)", result: "달콤한 휴식 시간!", effect: { loyalty: 8 } } ] },
];

// ---------- NPC ----------
export const NPC_DEFS = [
  { name: "민준", role: "카페 알바생", line: "오늘도 연습 끝나고 아메리카노 한 잔 어때요?", hint: "카페 팬미팅은 팬덤이 빨리 커져요." },
  { name: "하늘", role: "버스킹 가수", line: "홍대 버스킹, 리듬감이 생명이에요!", hint: "홍대 후보는 춤 실력이 좋은 편이에요." },
  { name: "도윤", role: "방송국 PD", line: "오디션은 방송국 앞에서 열려요. 실력 있는 친구들이 모이죠.", hint: "방송 중심 전략은 인지도 성장이 빨라요." },
  { name: "지아", role: "팬클럽 회장", line: "우리 그룹 응원봉, 벌써 품절이래요!", hint: "팬덤이 커지면 매일 수익이 붙어요." },
  { name: "태양", role: "댄스 강사", line: "안무는 거울 보면서 각도를 맞추는 게 중요해요.", hint: "리듬 미니게임으로 춤 실력을 올릴 수 있어요." },
  { name: "수민", role: "음반점 사장", line: "요즘 앨범은 컨셉이 확실해야 팔려요.", hint: "멤버 강점에 맞는 앨범 컨셉을 고르세요." },
  { name: "준호", role: "경비 아저씨", line: "밤늦게까지 연습하는 친구들, 대단해요.", hint: "피로가 쌓이면 휴식이 꼭 필요해요." },
  { name: "예나", role: "학생", line: "학교 앞 친구들도 아이돌 꿈이 커요!", hint: "학교 앞 후보는 어려서 길게 키우기 좋아요. 잠재력은 영입해봐야 알아요!" },
  { name: "강민", role: "라이벌 팬", line: "네온벨도 좋지만, 요즘은 당신네 그룹이 더 궁금해요.", hint: "라이벌 인지도와 비교하며 차트를 노리세요." },
  { name: "서준", role: "사진작가", line: "한강공원 포토존, 오후 빛이 제일 예뻐요. 멤버 사진 찍어보세요!", hint: "포토존 촬영으로 포토카드를 모을 수 있어요." },
  { name: "라희", role: "축제 기획자", line: "매달 축제가 바뀌어요. 이번 달 축제, 놓치지 마세요!", hint: "즐길거리 → 축제에서 월 1회 참여 보상을 받아요." },
];

// ---------- 미니게임 공통 ----------
export interface MiniResult { score: number; detail: string }
function MiniShell({ title, sub, onClose, children }: { title: string; sub: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2430]/60 p-4 backdrop-blur-sm">
      <div className="modal-in w-full max-w-[400px] rounded-[28px] bg-[#fffaf3] p-4 shadow-2xl" role="dialog" aria-label={title}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[20px] leading-tight">{title}</h2>
            <p className="text-[12.5px] text-[#8a7a88]">{sub}</p>
          </div>
          <button type="button" aria-label="미니게임 닫기" onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ffe0e8] text-[#e5484d] active:scale-90">
            <X size={18} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// 리듬 댄스: 4레인 노트 탭
export function RhythmGame({ memberName, onFinish, onClose }: { memberName: string; onFinish: (r: MiniResult) => void; onClose: () => void }) {
  const LANES = 4;
  const TOTAL = 24;
  const [started, setStarted] = useState(false);
  const [notes, setNotes] = useState<{ id: number; lane: number; at: number; hit: string | null }[]>([]);
  const [now, setNow] = useState(0);
  const [judge, setJudge] = useState<{ text: string; color: string } | null>(null);
  const [combo, setCombo] = useState(0);
  const startRef = useRef(0);
  const doneRef = useRef(false);
  const stateRef = useRef({ notes });
  stateRef.current = { notes };
  const counts = {
    perfect: notes.filter((n) => n.hit === "perfect").length,
    good: notes.filter((n) => n.hit === "good").length,
    miss: notes.filter((n) => n.hit === "miss").length,
  };

  const start = () => {
    const ns = Array.from({ length: TOTAL }, (_, i) => ({
      id: i, lane: Math.floor(Math.random() * LANES), at: 1200 + i * 620, hit: null as string | null,
    }));
    setNotes(ns); setCombo(0); setJudge(null);
    doneRef.current = false;
    startRef.current = performance.now();
    setStarted(true);
  };
  useEffect(() => {
    if (!started) return;
    let raf = 0;
    const tick = () => {
      const t = performance.now() - startRef.current;
      setNow(t);
      const s = stateRef.current;
      let changed = false;
      const ns = s.notes.map((n) => {
        if (!n.hit && t - n.at > 260) { changed = true; return { ...n, hit: "miss" }; }
        return n;
      });
      if (changed) {
        stateRef.current = { notes: ns };
        setNotes(ns);
        setCombo(0);
        setJudge({ text: "MISS", color: "#8a7a88" });
      }
      const lastAt = 1200 + (TOTAL - 1) * 620;
      if (t > lastAt + 700 && !doneRef.current) {
        doneRef.current = true;
        const finalNotes = stateRef.current.notes;
        const c = {
          perfect: finalNotes.filter((n) => n.hit === "perfect").length,
          good: finalNotes.filter((n) => n.hit === "good").length,
          miss: finalNotes.filter((n) => n.hit === "miss").length,
        };
        const score = Math.round(((c.perfect * 100 + c.good * 60) / (TOTAL * 100)) * 100);
        onFinish({ score, detail: `Perfect ${c.perfect} · Good ${c.good} · Miss ${c.miss}` });
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started]);

  const tapLane = (lane: number) => {
    if (!started) return;
    const t = performance.now() - startRef.current;
    const target = stateRef.current.notes.filter((n) => n.lane === lane && !n.hit && Math.abs(t - n.at) < 260)
      .sort((a, b) => Math.abs(t - a.at) - Math.abs(t - b.at))[0];
    if (!target) { setJudge({ text: "…", color: "#c9a68f" }); return; }
    const diff = Math.abs(t - target.at);
    const kind = diff < 110 ? "perfect" : "good";
    const ns = stateRef.current.notes.map((n) => (n.id === target.id ? { ...n, hit: kind } : n));
    stateRef.current = { notes: ns };
    setNotes(ns);
    setCombo((c) => c + 1);
    setJudge({ text: kind === "perfect" ? "PERFECT!" : "GOOD", color: kind === "perfect" ? "#ff5a76" : "#2bb3a3" });
  };
  const laneColors = ["#ff5a76", "#7c5cff", "#2bb3a3", "#f59e0b"];
  const FALL = 1100;
  return (
    <MiniShell title={`리듬 댄스 · ${memberName}`} sub="노트가 판정선에 닿을 때 레인을 탭하세요 (키보드 D F J K)" onClose={onClose}>
      {!started ? (
        <div className="py-6 text-center">
          <Music size={52} className="float-slow mx-auto text-[#7c5cff]" aria-hidden />
          <p className="mt-2 text-sm text-[#5c4a58]">24개 노트 · Perfect/Good 판정<br />점수만큼 {memberName}의 춤 실력과 인지도가 올라요.</p>
          <button type="button" onClick={start} className="mt-4 w-full rounded-full bg-gradient-to-r from-[#7c5cff] to-[#ff5a76] py-3 font-display text-lg text-white active:scale-95">공연 시작</button>
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between text-[13px] font-bold">
            <span className="text-[#2bb3a3]">콤보 {combo}</span>
            <span style={{ color: judge?.color ?? "#8a7a88" }} className="font-display text-[17px]">{judge?.text ?? "준비…"}</span>
            <span className="text-[#8a7a88]">P {counts.perfect} · G {counts.good} · M {counts.miss}</span>
          </div>
          <div className="relative mt-2 h-[300px] overflow-hidden rounded-3xl bg-[#2b2430]"
            onKeyDown={(e) => { const idx = ["d", "f", "j", "k"].indexOf(e.key.toLowerCase()); if (idx >= 0) tapLane(idx); }}
            tabIndex={0} role="application" aria-label="리듬 댄스 레인">
            {Array.from({ length: LANES }).map((_, lane) => (
              <button key={lane} type="button" aria-label={`${lane + 1}번 레인 탭`} onClick={() => tapLane(lane)}
                className="absolute top-0 h-full border-r border-white/10 active:bg-white/10"
                style={{ left: `${lane * 25}%`, width: "25%" }}>
                <span className="absolute bottom-2 left-1/2 flex h-11 w-11 -translate-x-1/2 items-center justify-center rounded-full font-display text-white"
                  style={{ background: laneColors[lane] }}>{["D", "F", "J", "K"][lane]}</span>
              </button>
            ))}
            <div className="pointer-events-none absolute right-0 left-0 h-1 bg-white/70" style={{ bottom: 62 }} aria-hidden />
            {notes.map((n) => {
              const progress = 1 - (n.at - now) / FALL;
              if (progress < 0 || progress > 1.15 || n.hit) return null;
              return (
                <div key={n.id} aria-hidden className="pointer-events-none absolute flex h-10 w-10 items-center justify-center rounded-full text-white shadow-lg"
                  style={{
                    left: `calc(${n.lane * 25 + 12.5}% - 20px)`,
                    top: `${progress * 238 - 10}px`,
                    background: laneColors[n.lane],
                  }}>
                  <Music size={18} aria-hidden />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </MiniShell>
  );
}

// 보컬: 길게 눌러 음정 게이지를 목표 구간에서 떼기
export function VocalGame({ memberName, onFinish, onClose }: { memberName: string; onFinish: (r: MiniResult) => void; onClose: () => void }) {
  const ROUNDS = 8;
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);
  const [gauge, setGauge] = useState(0);
  const [holding, setHolding] = useState(false);
  const [target, setTarget] = useState({ lo: 55, hi: 75 });
  const [scores, setScores] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const holdRef = useRef(false);
  const gaugeRef = useRef(0);

  useEffect(() => {
    if (!started) return;
    let raf = 0; let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.2, (t - last) / 1000); last = t;
      gaugeRef.current = Math.max(0, Math.min(100, gaugeRef.current + (holdRef.current ? 55 * dt : -38 * dt)));
      setGauge(gaugeRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started]);

  const newTarget = () => {
    const center = 35 + Math.random() * 45;
    const width = 20 - Math.min(8, round);
    setTarget({ lo: center - width / 2, hi: center + width / 2 });
  };
  const start = () => {
    setStarted(true); setRound(0); setScores([]); gaugeRef.current = 0; setGauge(0); setFeedback(null);
    const center = 35 + Math.random() * 45;
    setTarget({ lo: center - 10, hi: center + 10 });
  };
  const release = () => {
    if (!started || !holdRef.current) return;
    holdRef.current = false; setHolding(false);
    const g = gaugeRef.current;
    const center = (target.lo + target.hi) / 2;
    const dist = Math.abs(g - center);
    const score = g >= target.lo && g <= target.hi ? Math.round(100 - dist * 2.2) : Math.max(0, Math.round(55 - dist * 1.6));
    const next = [...scores, score];
    setScores(next);
    setFeedback(score >= 85 ? `완벽한 음정! ${score}점` : score >= 60 ? `좋아요! ${score}점` : `아쉬워요… ${score}점`);
    if (round + 1 >= ROUNDS) {
      const avg = Math.round(next.reduce((a, b) => a + b, 0) / next.length);
      setTimeout(() => onFinish({ score: avg, detail: `${ROUNDS}라운드 평균 음정 정확도 ${avg}점` }), 650);
    } else {
      setRound(round + 1);
      gaugeRef.current = 0;
      setTimeout(newTarget, 350);
    }
  };
  return (
    <MiniShell title={`보컬 트레이닝 · ${memberName}`} sub="버튼을 길게 눌러 게이지를 올리고, 목표 구간에서 떼세요" onClose={onClose}>
      {!started ? (
        <div className="py-6 text-center">
          <Mic size={52} className="float-slow mx-auto text-[#ff5a76]" aria-hidden />
          <p className="mt-2 text-sm text-[#5c4a58]">{ROUNDS}라운드 음정 맞추기<br />점수만큼 {memberName}의 보컬 실력이 올라요.</p>
          <button type="button" onClick={start} className="mt-4 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-lg text-white active:scale-95">녹음 시작</button>
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between text-[13px] font-bold text-[#8a7a88]">
            <span>라운드 {Math.min(round + 1, ROUNDS)}/{ROUNDS}</span>
            <span>{feedback ?? "목표 구간에서 떼세요!"}</span>
          </div>
          <div className="relative mt-3 h-10 overflow-hidden rounded-full bg-[#f6e8dd]" role="progressbar" aria-label="음정 게이지" aria-valuenow={Math.round(gauge)} aria-valuemin={0} aria-valuemax={100}>
            <div className="absolute top-0 h-full bg-[#2bb3a3]/45" style={{ left: `${target.lo}%`, width: `${target.hi - target.lo}%` }} aria-hidden />
            <div className="absolute top-0 h-full rounded-full bg-gradient-to-r from-[#ff9eb5] to-[#ff5a76] transition-none" style={{ width: `${gauge}%` }} aria-hidden />
            <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[12px] font-bold text-[#5c4a58]">목표 {Math.round(target.lo)}~{Math.round(target.hi)}</span>
          </div>
          <div className="mt-2 flex gap-1" aria-hidden>
            {Array.from({ length: ROUNDS }).map((_, i) => (
              <span key={i} className={`h-2 flex-1 rounded-full ${scores[i] !== undefined ? (scores[i]! >= 70 ? "bg-[#2bb3a3]" : "bg-[#f59e0b]") : "bg-[#f0ddcf]"}`} />
            ))}
          </div>
          <button type="button" aria-label="길게 눌러 음정 올리기"
            className={`mt-4 flex w-full items-center justify-center gap-2 rounded-full py-5 font-display text-lg text-white active:scale-[0.98] ${holding ? "bg-[#e5484d]" : "bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b]"}`}
            onPointerDown={(e) => { e.preventDefault(); holdRef.current = true; setHolding(true); }}
            onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
            onContextMenu={(e) => e.preventDefault()}>
            <Mic size={22} aria-hidden /> {holding ? "떼면 판정!" : "길게 누르기"}
          </button>
        </div>
      )}
    </MiniShell>
  );
}

// 팬미팅: 팬 요청에 맞는 반응 고르기
const FAN_REQUESTS = [
  { fan: "오늘 무대 최고였어요!", options: ["손하트를 크게 그린다", "고개만 끄덕인다", "다른 곳을 본다"], answer: 0 },
  { fan: "싸인해 주세요! 제 이름은 민지예요", options: ["이름 없이 싸인만 한다", "\"민지님, 고마워요\"라고 적어준다", "다음 사람에게 넘긴다"], answer: 1 },
  { fan: "요즘 힘들어서 노래 듣고 울었어요…", options: ["\"힘내세요\"라고 손을 잡아준다", "웃으며 넘긴다", "휴대폰을 본다"], answer: 0 },
  { fan: "셀카 같이 찍어요!", options: ["거절한다", "브이 포즈로 함께 찍는다", "혼자 찍는다"], answer: 1 },
  { fan: "다음 앨범 컨셉 힌트 주세요!", options: ["전부 스포일러한다", "\"기대해 주세요\"라며 윙크한다", "무표정으로 침묵한다"], answer: 1 },
  { fan: "생일이에요! 축하해 주세요", options: ["생일 축하 노래를 불러준다", "\"네\"라고만 한다", "모른 척한다"], answer: 0 },
  { fan: "춤 챌린지 같이 해요!", options: ["앉아서 본다", "포인트 안무를 함께 춘다", "거절하고 떠난다"], answer: 1 },
  { fan: "항상 응원할게요!", options: ["\"저희도 팬 여러분 사랑해요\"라고 답한다", "고개만 숙인다", "딴청을 피운다"], answer: 0 },
];
export function FanGame({ groupName, onFinish, onClose }: { groupName: string; onFinish: (r: MiniResult) => void; onClose: () => void }) {
  const ROUNDS = 8;
  const [started, setStarted] = useState(false);
  const [order, setOrder] = useState<number[]>([]);
  const [round, setRound] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [timeLeft, setTimeLeft] = useState(6);
  const [feedback, setFeedback] = useState<string | null>(null);
  const lockRef = useRef(false);
  const deadlineRef = useRef(0);

  const start = () => {
    const idx = FAN_REQUESTS.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, ROUNDS);
    setOrder(idx); setRound(0); setCorrect(0); setFeedback(null); setStarted(true); setTimeLeft(6);
    lockRef.current = false;
    deadlineRef.current = Date.now() + 6000;
  };
  const advance = (wasCorrect: boolean, nextCorrect: number) => {
    if (round + 1 >= ROUNDS) {
      const score = Math.round((nextCorrect / ROUNDS) * 100);
      setTimeout(() => onFinish({ score, detail: `${ROUNDS}명 중 ${nextCorrect}명의 마음을 사로잡았어요` }), 700);
    } else {
      setTimeout(() => {
        deadlineRef.current = Date.now() + 6000;
        setRound(round + 1); setFeedback(null); setTimeLeft(6); lockRef.current = false;
      }, 700);
    }
    void wasCorrect;
  };
  useEffect(() => {
    if (!started || feedback) return;
    const id = window.setInterval(() => {
      const remaining = Math.max(0, (deadlineRef.current - Date.now()) / 1000);
      setTimeLeft(remaining);
      if (remaining <= 0 && !lockRef.current) {
        lockRef.current = true;
        setFeedback("시간 초과… 팬이 아쉬워해요");
        advance(false, correct);
      }
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, round, feedback]);

  const req = order[round] !== undefined ? FAN_REQUESTS[order[round]!]! : null;
  const choose = (i: number) => {
    if (!req || lockRef.current) return;
    lockRef.current = true;
    const ok = i === req.answer;
    const nextCorrect = correct + (ok ? 1 : 0);
    setCorrect(nextCorrect);
    setFeedback(ok ? "팬이 감동했어요! 하트 폭발" : "아쉬운 반응… 팬이 시무룩해요");
    advance(ok, nextCorrect);
  };
  return (
    <MiniShell title={`팬미팅 · ${groupName}`} sub="팬의 말에 가장 따뜻한 반응을 골라주세요 (6초 제한)" onClose={onClose}>
      {!started ? (
        <div className="py-6 text-center">
          <Heart size={52} className="float-slow mx-auto text-[#ff5a76]" fill="#ff5a76" aria-hidden />
          <p className="mt-2 text-sm text-[#5c4a58]">팬 {ROUNDS}명의 요청에 반응하기<br />점수만큼 팬덤과 수익이 올라요.</p>
          <button type="button" onClick={start} className="mt-4 w-full rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ff5a76] py-3 font-display text-lg text-white active:scale-95">팬미팅 시작</button>
        </div>
      ) : req ? (
        <div>
          <div className="flex items-center justify-between text-[13px] font-bold text-[#8a7a88]">
            <span>팬 {round + 1}/{ROUNDS} · 성공 {correct}</span>
            <span className={timeLeft < 2 ? "text-[#e5484d]" : ""}>{timeLeft.toFixed(1)}초</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#f6e8dd]">
            <div className="h-full bg-[#f59e0b]" style={{ width: `${(timeLeft / 6) * 100}%` }} aria-hidden />
          </div>
          <div className="mt-3 rounded-3xl bg-[#fff0f4] p-4 text-center">
            <Sparkles size={26} className="mx-auto text-[#f59e0b]" aria-hidden />
            <p className="mt-1 font-display text-[19px] leading-snug">“{req.fan}”</p>
            {feedback && <p className="mt-1 text-[13px] font-bold text-[#e5484d]" role="status">{feedback}</p>}
          </div>
          <div className="mt-3 flex flex-col gap-2">
            {req.options.map((opt, i) => (
              <button key={i} type="button" onClick={() => choose(i)} disabled={!!feedback}
                className="rounded-2xl border-2 border-[#f0ddcf] bg-white px-3.5 py-3 text-left text-[14px] font-bold text-[#5c4a58] active:scale-[0.98] active:border-[#ff5a76] disabled:opacity-60">
                {opt}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </MiniShell>
  );
}

export function TrophyIcon() { return <Trophy size={16} aria-hidden />; }
export function StarIcon() { return <Star size={16} aria-hidden />; }
