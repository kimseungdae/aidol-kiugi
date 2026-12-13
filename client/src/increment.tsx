// 지속 확장 증분 1: 서브 퀘스트 · 목표 · 꾸미기 · 즐길거리(메모리 게임/수집/포토존/카페·상점/축제)
import { useEffect, useRef, useState } from "react";
import {
Armchair, Camera, Check, Coffee, Crown, Flag, Gift, Heart, Lamp, MapPin, Mic, Music,
Palette, PartyPopper, Shirt, ShoppingBag, Sparkles, Star, Target, Trash2, Trophy, X,
} from "lucide-react";
import { PersonAvatar, type Look } from "./Character";
import { OUTFITS, type MiniResult } from "./expansion";

// ---------- 공통 타입 ----------
export type QuestCategory = "NPC 의뢰" | "멤버 개인" | "지역 퀘스트";
export interface QuestInstance {
  id: string; defId: string; title: string; giver: string; category: QuestCategory;
  desc: string; metric: string; target: number; baseline: number;
  rewardMoney: number; rewardFame: number; rewardFandom: number;
  memberId: string; stat: string; zoneId: string; acceptedDay: number;
}
export interface QuestOffer {
  id: string; title: string; giver: string; category: QuestCategory; desc: string;
  target: number; rewardText: string; zoneId: string; hint: string;
}
export interface ActiveQuestView { quest: QuestInstance; progress: number; done: boolean }
export interface GoalView {
  id: string; tier: "단기" | "중기" | "장기"; label: string; desc: string;
  current: number; target: number; rewardText: string; claimed: boolean; canClaim: boolean;
}
export interface DailyStats { day: number; cafe: number; photo: number; scout: number; mini: number; shop: number }
export interface IncrementMember { id: string; name: string; look: Look; fatigue: number; loyalty: number }

// ---------- 퀘스트 정의 ----------
export interface QuestDef {
  id: string; title: string; giver: string; category: QuestCategory; desc: string;
  metric: string; target: number; rewardMoney: number; rewardFame: number; rewardFandom: number;
  zoneId: string; hint: string;
}
export const QUEST_DEFS: QuestDef[] = [
  { id: "npc_cafe", title: "카페 단골 만들기", giver: "민준 (카페 알바생)", category: "NPC 의뢰", desc: "카페 별빛에서 메뉴를 2번 주문해 단골이 되어주세요.", metric: "cafe", target: 2, rewardMoney: 25, rewardFame: 0, rewardFandom: 8, zoneId: "cafe", hint: "즐길거리 → 카페에서 주문" },
  { id: "npc_busk", title: "버스킹 리듬 타기", giver: "하늘 (버스킹 가수)", category: "NPC 의뢰", desc: "리듬 댄스 미니게임을 1회 플레이해 리듬감을 보여주세요.", metric: "mini_rhythm", target: 1, rewardMoney: 30, rewardFame: 6, rewardFandom: 0, zoneId: "venue", hint: "메뉴 → 미니게임 → 리듬 댄스" },
  { id: "npc_pd", title: "새 얼굴 찾기", giver: "도윤 (방송국 PD)", category: "NPC 의뢰", desc: "길거리 탐색을 1회 해 새 후보를 찾아주세요.", metric: "scout", target: 1, rewardMoney: 35, rewardFame: 4, rewardFandom: 0, zoneId: "broadcast", hint: "상단 탐색 버튼 또는 구역 탐색" },
  { id: "npc_fan", title: "팬의 마음 사로잡기", giver: "지아 (팬클럽 회장)", category: "NPC 의뢰", desc: "팬미팅 미니게임을 1회 열어 팬들과 만나주세요.", metric: "fanmeet", target: 1, rewardMoney: 25, rewardFame: 0, rewardFandom: 15, zoneId: "cafe", hint: "메뉴 → 미니게임 → 팬미팅" },
  { id: "npc_photo", title: "공원 인생샷", giver: "서준 (사진작가)", category: "NPC 의뢰", desc: "한강공원 포토존에서 멤버 사진을 1장 촬영해주세요.", metric: "photo", target: 1, rewardMoney: 30, rewardFame: 5, rewardFandom: 6, zoneId: "park", hint: "즐길거리 → 포토존" },
  { id: "region_hongdae", title: "홍대 거리 익히기", giver: "홍대 상인회", category: "지역 퀘스트", desc: "홍대 거리를 2번 방문해 버스킹 분위기를 익혀주세요.", metric: "visit_hongdae", target: 2, rewardMoney: 40, rewardFame: 6, rewardFandom: 0, zoneId: "hongdae", hint: "지도에서 홍대 거리 이동" },
  { id: "region_school", title: "학교 앞 캐스팅", giver: "꿈빛고등학교", category: "지역 퀘스트", desc: "학교 앞에서 후보를 1회 탐색해주세요.", metric: "scout_school", target: 1, rewardMoney: 45, rewardFame: 0, rewardFandom: 8, zoneId: "school", hint: "미니게임 패널 → 구역별 탐색" },
  { id: "region_park", title: "한강공원 산책", giver: "공원 안내소", category: "지역 퀘스트", desc: "새로 열린 한강공원을 방문해 포토존을 확인해주세요.", metric: "visit_park", target: 1, rewardMoney: 25, rewardFame: 3, rewardFandom: 5, zoneId: "park", hint: "지도에서 한강공원 이동" },
  { id: "region_shop", title: "상점가 쇼핑", giver: "상점가 번영회", category: "지역 퀘스트", desc: "상점에서 굿즈를 2개 구매해 상점가를 응원해주세요.", metric: "shop", target: 2, rewardMoney: 50, rewardFame: 0, rewardFandom: 12, zoneId: "cafe", hint: "즐길거리 → 상점" },
  { id: "region_gangnam", title: "강남 프리미엄 탐색", giver: "강남 캐스팅팀", category: "지역 퀘스트", desc: "강남 거리에서 후보를 1회 탐색해주세요. 희귀 후보 확률이 높아요.", metric: "scout_gangnam", target: 1, rewardMoney: 90, rewardFame: 10, rewardFandom: 0, zoneId: "gangnam", hint: "미니게임 패널 → 강남 탐색 (28만원)" },
];

// ---------- 목표 정의 ----------
export interface GoalDef {
  id: string; tier: "단기" | "중기" | "장기"; label: string; desc: string;
  metric: string; target: number; rewardMoney: number; rewardFame: number; rewardFandom: number;
  period: "daily" | "once";
}
export const GOAL_DEFS: GoalDef[] = [
  { id: "d_mini", tier: "단기", label: "오늘 미니게임 1회", desc: "매일 초기화되는 일일 목표예요.", metric: "daily_mini", target: 1, rewardMoney: 15, rewardFame: 0, rewardFandom: 3, period: "daily" },
  { id: "d_cafe", tier: "단기", label: "오늘 카페 주문 1회", desc: "멤버들과 카페에서 쉬어가세요.", metric: "daily_cafe", target: 1, rewardMoney: 12, rewardFame: 0, rewardFandom: 3, period: "daily" },
  { id: "d_photo", tier: "단기", label: "오늘 포토존 촬영 1회", desc: "멤버 인생샷을 남겨보세요.", metric: "daily_photo", target: 1, rewardMoney: 15, rewardFame: 2, rewardFandom: 3, period: "daily" },
  { id: "d_scout", tier: "단기", label: "오늘 탐색 1회", desc: "거리에서 새 후보를 찾아보세요.", metric: "daily_scout", target: 1, rewardMoney: 18, rewardFame: 0, rewardFandom: 0, period: "daily" },
  { id: "m_members", tier: "중기", label: "멤버 3명 모으기", desc: "그룹의 기본 형태를 갖춰요.", metric: "members", target: 3, rewardMoney: 80, rewardFame: 5, rewardFandom: 0, period: "once" },
  { id: "m_debut", tier: "중기", label: "데뷔 쇼케이스 열기", desc: "무대 패널에서 데뷔하세요.", metric: "debuted", target: 1, rewardMoney: 80, rewardFame: 10, rewardFandom: 0, period: "once" },
  { id: "m_albums", tier: "중기", label: "앨범 2장 발매", desc: "꾸준한 활동이 팬덤을 키워요.", metric: "albums", target: 2, rewardMoney: 150, rewardFame: 10, rewardFandom: 10, period: "once" },
  { id: "m_fame", tier: "중기", label: "인지도 150 달성", desc: "방송과 공연으로 이름을 알려요.", metric: "fame", target: 150, rewardMoney: 150, rewardFame: 0, rewardFandom: 15, period: "once" },
  { id: "m_quests", tier: "중기", label: "서브 퀘스트 3개 완료", desc: "NPC와 지역의 의뢰를 해결해요.", metric: "quests_done", target: 3, rewardMoney: 120, rewardFame: 8, rewardFandom: 8, period: "once" },
  { id: "l_fame", tier: "장기", label: "인지도 600 달성", desc: "월드투어 엔딩의 문턱이에요.", metric: "fame", target: 600, rewardMoney: 500, rewardFame: 0, rewardFandom: 50, period: "once" },
  { id: "l_money", tier: "장기", label: "자산 3,000만원 달성", desc: "대형 기획사 인수 엔딩 조건이에요.", metric: "money", target: 3000, rewardMoney: 300, rewardFame: 20, rewardFandom: 0, period: "once" },
  { id: "l_fandom", tier: "장기", label: "팬덤 500 달성", desc: "독립 레전드 엔딩의 핵심이에요.", metric: "fandom", target: 500, rewardMoney: 400, rewardFame: 20, rewardFandom: 0, period: "once" },
  { id: "l_cards", tier: "장기", label: "포토카드 10종 수집", desc: "포토존·상점·미니게임으로 모아요.", metric: "cards", target: 10, rewardMoney: 250, rewardFame: 15, rewardFandom: 30, period: "once" },
  { id: "l_endings", tier: "장기", label: "엔딩 2종 달성", desc: "도감에서 엔딩 조건을 확인하세요.", metric: "endings", target: 2, rewardMoney: 350, rewardFame: 25, rewardFandom: 25, period: "once" },
  { id: "m_chart", tier: "중기", label: "주간 차트 1위 달성", desc: "앨범·홍보·팬덤 증가로 라이벌을 이기세요. 팬덤 메뉴에서 예상 순위를 봐요.", metric: "chart_wins", target: 1, rewardMoney: 200, rewardFame: 20, rewardFandom: 30, period: "once" },
  { id: "m_fansign", tier: "중기", label: "팬사인회 2회 개최", desc: "팬덤 메뉴에서 팬사인회를 열어요. 팀 팬덤이 클수록 참석 팬이 많아요.", metric: "fansigns", target: 2, rewardMoney: 120, rewardFame: 10, rewardFandom: 20, period: "once" },
  { id: "m_stories", tier: "중기", label: "멤버 개인 스토리 3단계 진행", desc: "스케줄 메뉴 멤버 카드에서 개인 스토리를 진행해 호감도를 올려요.", metric: "stories", target: 3, rewardMoney: 100, rewardFame: 0, rewardFandom: 15, period: "once" },
  { id: "l_merch", tier: "장기", label: "굿즈 100개 판매", desc: "굿즈샵에서 제작한 재고가 매일 팔려요. 팬덤이 클수록 수요가 늘어요.", metric: "merch_sold", target: 100, rewardMoney: 300, rewardFame: 15, rewardFandom: 40, period: "once" },
];

// ---------- 꾸미기 카탈로그 ----------
export interface InteriorItem {
  id: string; label: string; room: "office" | "practice" | "dorm"; roomLabel: string;
  slot: "wallpaper" | "furniture" | "prop"; cost: number; color: string; desc: string;
}
export const INTERIOR_ITEMS: InteriorItem[] = [
  { id: "office_wall_pink", label: "사무실 핑크 벽지", room: "office", roomLabel: "사무실", slot: "wallpaper", cost: 60, color: "#ffd9e3", desc: "사무실 벽이 사랑스러운 핑크로 바뀌어요" },
  { id: "office_wall_navy", label: "사무실 네이비 벽지", room: "office", roomLabel: "사무실", slot: "wallpaper", cost: 60, color: "#33415e", desc: "대표실 같은 차분한 네이비 벽" },
  { id: "office_plant", label: "사무실 대형 화분", room: "office", roomLabel: "사무실", slot: "furniture", cost: 45, color: "#2bb3a3", desc: "책상 옆에 싱그러운 화분이 생겨요" },
  { id: "office_trophy", label: "트로피 진열장", room: "office", roomLabel: "사무실", slot: "furniture", cost: 120, color: "#f59e0b", desc: "황금 트로피가 반짝이는 진열장" },
  { id: "office_neon", label: "네온 사인", room: "office", roomLabel: "사무실", slot: "prop", cost: 90, color: "#ff5a76", desc: "벽에 DREAM 네온 사인이 켜져요" },
  { id: "practice_wall_violet", label: "연습실 바이올렛 벽지", room: "practice", roomLabel: "연습실", slot: "wallpaper", cost: 60, color: "#c9b8ff", desc: "연습실 벽이 보랏빛으로 물들어요" },
  { id: "practice_wall_peach", label: "연습실 피치 벽지", room: "practice", roomLabel: "연습실", slot: "wallpaper", cost: 60, color: "#ffd9b8", desc: "따뜻한 피치톤 연습실" },
  { id: "practice_lights", label: "거울 전구 조명", room: "practice", roomLabel: "연습실", slot: "prop", cost: 80, color: "#ffd166", desc: "거울 위에 전구 조명이 반짝여요" },
  { id: "practice_mat", label: "무지개 댄스 매트", room: "practice", roomLabel: "연습실", slot: "furniture", cost: 70, color: "#7c5cff", desc: "바닥에 알록달록한 매트가 깔려요" },
  { id: "practice_poster", label: "응원 포스터 벽", room: "practice", roomLabel: "연습실", slot: "prop", cost: 50, color: "#ec4899", desc: "벽에 응원 포스터가 붙어요" },
  { id: "dorm_wall_mint", label: "숙소 민트 벽지", room: "dorm", roomLabel: "숙소", slot: "wallpaper", cost: 60, color: "#b8ecd8", desc: "숙소 벽이 상큼한 민트로 바뀌어요" },
  { id: "dorm_wall_lavender", label: "숙소 라벤더 벽지", room: "dorm", roomLabel: "숙소", slot: "wallpaper", cost: 60, color: "#d9ccff", desc: "포근한 라벤더 숙소" },
  { id: "dorm_lamp", label: "숙소 무드등", room: "dorm", roomLabel: "숙소", slot: "prop", cost: 55, color: "#ffd166", desc: "침대 옆 따뜻한 무드등" },
  { id: "dorm_rug", label: "하트 러그", room: "dorm", roomLabel: "숙소", slot: "furniture", cost: 65, color: "#ff8fab", desc: "바닥에 하트 러그가 깔려요" },
  { id: "dorm_poster", label: "멤버 포스터", room: "dorm", roomLabel: "숙소", slot: "prop", cost: 50, color: "#3b82f6", desc: "숙소 벽에 멤버 포스터가 붙어요" },
  { id: "dorm_plant", label: "숙소 작은 정원", room: "dorm", roomLabel: "숙소", slot: "furniture", cost: 75, color: "#5b8c5a", desc: "창가에 작은 화분 정원이 생겨요" },
];

export interface Accessory { id: string; label: string; cost: number; color: string; desc: string }
export const ACCESSORIES: Accessory[] = [
  { id: "ribbon", label: "왕리본", cost: 70, color: "#ff5a76", desc: "머리 위 큰 리본 · 앨범 보너스 +1" },
  { id: "star", label: "별빛 핀 세트", cost: 90, color: "#ffd166", desc: "반짝이는 별 핀 · 앨범 보너스 +1" },
  { id: "headset", label: "무대 헤드셋 마이크", cost: 130, color: "#2b2430", desc: "프로 무대 장비 · 앨범 보너스 +2" },
  { id: "flower", label: "벚꽃 화관", cost: 110, color: "#ff9eb5", desc: "봄 축제 화관 · 앨범 보너스 +2" },
  { id: "glasses", label: "하트 선글라스", cost: 100, color: "#e5484d", desc: "장난꾸러기 매력 · 앨범 보너스 +2" },
  { id: "crown", label: "황금 왕관", cost: 280, color: "#d9a514", desc: "정상급 상징 · 앨범 보너스 +4" },
];
export const accessoryBonus = (id: string) =>
  id === "crown" ? 4 : id === "headset" || id === "flower" || id === "glasses" ? 2 : id ? 1 : 0;

export interface StageOption { id: string; kind: "light" | "bg" | "fx"; label: string; cost: number; color: string; desc: string }
export const STAGE_OPTIONS: StageOption[] = [
  { id: "light_pink", kind: "light", label: "핑크 스포트라이트", cost: 0, color: "#ff9eb5", desc: "기본 조명" },
  { id: "light_gold", kind: "light", label: "골든 스포트라이트", cost: 120, color: "#ffd166", desc: "황금빛 무대 조명" },
  { id: "light_mint", kind: "light", label: "민트 스포트라이트", cost: 120, color: "#8fe3d4", desc: "청량한 민트 조명" },
  { id: "light_violet", kind: "light", label: "바이올렛 스포트라이트", cost: 150, color: "#c9b8ff", desc: "신비로운 보라 조명" },
  { id: "bg_curtain", kind: "bg", label: "레드 커튼 배경", cost: 0, color: "#93284c", desc: "기본 커튼" },
  { id: "bg_star", kind: "bg", label: "별빛 밤하늘 배경", cost: 160, color: "#2b2a5e", desc: "별이 반짝이는 밤하늘" },
  { id: "bg_city", kind: "bg", label: "서울 야경 배경", cost: 180, color: "#17324a", desc: "도시 불빛이 빛나는 배경" },
  { id: "bg_garden", kind: "bg", label: "벚꽃 정원 배경", cost: 160, color: "#ff9eb5", desc: "벚꽃이 흩날리는 정원" },
  { id: "fx_none", kind: "fx", label: "효과 없음", cost: 0, color: "#8a7a88", desc: "깔끔한 무대" },
  { id: "fx_sparkle", kind: "fx", label: "반짝이 효과", cost: 100, color: "#ffd166", desc: "공연 중 별빛 파티클" },
  { id: "fx_hearts", kind: "fx", label: "하트 효과", cost: 100, color: "#ff7d9c", desc: "공연 중 하트 파티클" },
  { id: "fx_confetti", kind: "fx", label: "꽃가루 효과", cost: 140, color: "#7c5cff", desc: "공연 중 꽃가루 파티클" },
];

// ---------- 수집 / 상점 / 카페 ----------
export interface Photocard { id: string; label: string; rarity: "일반" | "레어" | "홀로"; color: string; glyph: string; desc: string }
export const PHOTOCARDS: Photocard[] = [
  { id: "card_debut", label: "데뷔 쇼케이스", rarity: "레어", color: "#ff5a76", glyph: "★", desc: "첫 무대의 설렘" },
  { id: "card_practice", label: "연습실 거울 셀카", rarity: "일반", color: "#7c5cff", glyph: "♪", desc: "땀방울과 웃음" },
  { id: "card_cafe", label: "카페 데이트", rarity: "일반", color: "#f97316", glyph: "♥", desc: "딸기라떼 한 잔" },
  { id: "card_park", label: "한강공원 피크닉", rarity: "일반", color: "#2bb3a3", glyph: "✿", desc: "벚꽃 아래 포즈" },
  { id: "card_stage", label: "무대 엔딩 요정", rarity: "레어", color: "#b91c3f", glyph: "★", desc: "카메라를 사로잡는 순간" },
  { id: "card_fan", label: "팬미팅 하트", rarity: "일반", color: "#f59e0b", glyph: "♥", desc: "팬을 향한 손하트" },
  { id: "card_night", label: "밤하늘 버스킹", rarity: "레어", color: "#33415e", glyph: "☾", desc: "홍대의 밤" },
  { id: "card_summer", label: "여름 바다", rarity: "일반", color: "#0ea5e9", glyph: "☀", desc: "청량 서머송 컨셉" },
  { id: "card_winter", label: "크리스마스", rarity: "레어", color: "#15803d", glyph: "✦", desc: "겨울 축제 한정" },
  { id: "card_gold", label: "골든 스타", rarity: "홀로", color: "#d9a514", glyph: "♛", desc: "황금빛 홀로그램" },
  { id: "card_rainbow", label: "무지개 무대", rarity: "홀로", color: "#ec4899", glyph: "✦", desc: "프리즘 홀로그램" },
  { id: "card_legend", label: "레전드 정상", rarity: "홀로", color: "#7c5cff", glyph: "♛", desc: "정상에서만 만나는 카드" },
];
export interface Goods { id: string; label: string; cost: number; fandom: number; color: string; desc: string }
export const GOODS: Goods[] = [
  { id: "lightstick", label: "공식 응원봉", cost: 35, fandom: 6, color: "#ff5a76", desc: "팬덤 +6" },
  { id: "album_goods", label: "앨범 굿즈 세트", cost: 45, fandom: 8, color: "#7c5cff", desc: "팬덤 +8" },
  { id: "poster_goods", label: "대형 포스터", cost: 25, fandom: 4, color: "#3b82f6", desc: "팬덤 +4" },
  { id: "doll", label: "멤버 인형", cost: 60, fandom: 11, color: "#ff9eb5", desc: "팬덤 +11" },
  { id: "towel", label: "응원 타월", cost: 20, fandom: 3, color: "#2bb3a3", desc: "팬덤 +3" },
  { id: "badge", label: "홀로 배지", cost: 30, fandom: 5, color: "#ffd166", desc: "팬덤 +5" },
  { id: "hoodie", label: "공식 후디", cost: 80, fandom: 15, color: "#33415e", desc: "팬덤 +15" },
  { id: "calendar", label: "시즌 달력", cost: 40, fandom: 7, color: "#f59e0b", desc: "팬덤 +7" },
];
export interface CafeItem { id: string; label: string; cost: number; desc: string; color: string }
export const CAFE_MENU: CafeItem[] = [
  { id: "americano", label: "아이스 아메리카노", cost: 3, desc: "전 멤버 피로 -8", color: "#5b3a2a" },
  { id: "latte", label: "딸기라떼", cost: 5, desc: "전 멤버 충성도 +3", color: "#ff8fab" },
  { id: "cake", label: "조각 케이크 세트", cost: 8, desc: "피로 -12 · 충성도 +4", color: "#f59e0b" },
  { id: "sandwich", label: "클럽 샌드위치", cost: 7, desc: "전 멤버 피로 -15", color: "#2bb3a3" },
  { id: "tea", label: "허브티", cost: 4, desc: "피로 -6 · 팬덤 +2 (인증샷)", color: "#7c5cff" },
];

// ---------- 축제 (날짜 기반) ----------
export interface Festival { month: number; name: string; desc: string; color: string; periodKey: string }
const FESTIVAL_NAMES: [string, string, string][] = [
  ["새해 카운트다운 축제", "새해 첫 무대와 소원 카드 이벤트", "#6366f1"],
  ["발렌타인 하트 축제", "팬들에게 하트 카드를 전하는 날", "#ff5a76"],
  ["벚꽃 버스킹 축제", "한강공원 벚꽃 아래 버스킹", "#ff9eb5"],
  ["봄 소풍 팬미팅", "공원 피크닉 팬미팅", "#2bb3a3"],
  ["가정의 달 감사 축제", "가족 팬들을 위한 특별 무대", "#f59e0b"],
  ["초여름 청량 축제", "서머송 미리보기 무대", "#0ea5e9"],
  ["바다 축제", "여름 바다 컨셉 공연", "#0284c7"],
  ["한여름 밤 축제", "야간 조명 아래 댄스 파티", "#7c5cff"],
  ["추석 보름달 축제", "보름달 아래 발라드 무대", "#d9a514"],
  ["할로윈 코스튬 축제", "멤버 코스튬 포토 이벤트", "#f97316"],
  ["단풍 버스킹 축제", "단풍 아래 감성 버스킹", "#b45309"],
  ["크리스마스 축제", "캐럴 무대와 선물 이벤트", "#15803d"],
];
export function festivalForDay(day: number): Festival {
  const year = Math.floor((day - 1) / 360) + 1;
  const month = Math.floor(((day - 1) % 360) / 30) + 1;
  const [name, desc, color] = FESTIVAL_NAMES[month - 1]!;
  return { month, name, desc, color, periodKey: `${year}-${month}` };
}
export const PHOTO_POSES = [
  { id: "heart", label: "손하트", desc: "머리 위 큰 하트" },
  { id: "v", label: "브이 포즈", desc: "볼 옆 브이" },
  { id: "wink", label: "윙크", desc: "카메라 보고 윙크" },
  { id: "dance", label: "포인트 안무", desc: "안무 하이라이트" },
] as const;
export const PHOTO_BACKDROPS = [
  { id: "park", label: "한강공원 벚꽃", color: "#ffd9e3" },
  { id: "stage", label: "드림 스테이지", color: "#4a2c4d" },
  { id: "cafe", label: "카페 별빛", color: "#ffe9c9" },
  { id: "city", label: "서울 야경", color: "#232044" },
] as const;

// ---------- 메모리 미니게임 (신규) ----------
const MEMORY_SYMBOLS = [
  { key: "mic", label: "마이크", color: "#ff5a76", Icon: Mic },
  { key: "note", label: "음표", color: "#7c5cff", Icon: Music },
  { key: "heart", label: "하트", color: "#e5484d", Icon: Heart },
  { key: "star", label: "별", color: "#f59e0b", Icon: Star },
  { key: "crown", label: "왕관", color: "#d9a514", Icon: Crown },
  { key: "sparkle", label: "반짝이", color: "#2bb3a3", Icon: Sparkles },
];
export function MemoryGame({ onFinish, onClose }: { onFinish: (r: MiniResult) => void; onClose: () => void }) {
  const [deck, setDeck] = useState<number[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const lockRef = useRef(false);
  const startRef = useRef(0);

  const start = () => {
    const cards = [...MEMORY_SYMBOLS.keys(), ...MEMORY_SYMBOLS.keys()].sort(() => Math.random() - 0.5);
    setDeck(cards); setOpen([]); setMatched(new Set()); setMoves(0); setSeconds(0);
    setStarted(true); lockRef.current = false; startRef.current = Date.now();
  };
  useEffect(() => {
    if (!started || matched.size >= MEMORY_SYMBOLS.length) return;
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - startRef.current) / 1000)), 500);
    return () => window.clearInterval(id);
  }, [started, matched.size]);

  const flip = (idx: number) => {
    if (!started || lockRef.current || open.includes(idx) || matched.has(deck[idx]!)) return;
    const nextOpen = [...open, idx];
    setOpen(nextOpen);
    if (nextOpen.length < 2) return;
    const nextMoves = moves + 1;
    setMoves(nextMoves);
    const [a, b] = nextOpen as [number, number];
    if (deck[a] === deck[b]) {
      const nextMatched = new Set(matched);
      nextMatched.add(deck[a]!);
      setMatched(nextMatched);
      setOpen([]);
      if (nextMatched.size >= MEMORY_SYMBOLS.length) {
        const elapsed = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
        const score = Math.max(35, Math.min(100, 112 - (nextMoves - 6) * 6 - Math.max(0, elapsed - 25)));
        window.setTimeout(() => onFinish({
          score, detail: `굿즈 카드 ${MEMORY_SYMBOLS.length}쌍을 ${nextMoves}번 시도, ${elapsed}초 만에 모두 맞혔어요`,
        }), 650);
      }
    } else {
      lockRef.current = true;
      window.setTimeout(() => { setOpen([]); lockRef.current = false; }, 720);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2430]/60 p-4 backdrop-blur-sm">
      <div className="modal-in w-full max-w-[400px] rounded-[28px] bg-[#fffaf3] p-4 shadow-2xl" role="dialog" aria-label="굿즈 메모리 게임">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[20px] leading-tight">굿즈 메모리 게임</h2>
            <p className="text-[12.5px] text-[#8a7a88]">같은 굿즈 카드 쌍을 모두 찾으세요. 적은 시도와 빠른 시간일수록 고득점!</p>
          </div>
          <button type="button" aria-label="미니게임 닫기" onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ffe0e8] text-[#e5484d] active:scale-90">
            <X size={18} aria-hidden />
          </button>
        </div>
        {!started ? (
          <div className="py-6 text-center">
            <Gift size={52} className="float-slow mx-auto text-[#7c5cff]" aria-hidden />
            <p className="mt-2 text-sm text-[#5c4a58]">카드 12장 · 6쌍 맞추기<br />고득점이면 포토카드도 얻을 수 있어요.</p>
            <button type="button" onClick={start} className="mt-4 w-full rounded-full bg-gradient-to-r from-[#7c5cff] to-[#ff5a76] py-3 font-display text-lg text-white active:scale-95">게임 시작</button>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between text-[13px] font-bold text-[#8a7a88]" role="status">
              <span>맞힌 쌍 {matched.size}/{MEMORY_SYMBOLS.length}</span>
              <span>시도 {moves}번 · {seconds}초</span>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {deck.map((symIdx, idx) => {
                const sym = MEMORY_SYMBOLS[symIdx]!;
                const faceUp = open.includes(idx) || matched.has(symIdx);
                const Icon = sym.Icon;
                return (
                  <button key={idx} type="button" onClick={() => flip(idx)}
                    aria-label={faceUp ? `${sym.label} 카드` : `${idx + 1}번 카드 뒤집기`}
                    aria-pressed={faceUp}
                    className={`flex aspect-[3/4] items-center justify-center rounded-2xl shadow transition active:scale-95 ${faceUp ? "bg-white ring-2" : "bg-gradient-to-br from-[#7c5cff] to-[#ff5a76]"}`}
                    style={faceUp ? { ["--tw-ring-color" as string]: sym.color } : undefined}>
                    {faceUp
                      ? <span className="flex flex-col items-center gap-0.5"><Icon size={30} style={{ color: sym.color }} aria-hidden /><span className="text-[10px] font-bold" style={{ color: sym.color }}>{sym.label}</span></span>
                      : <Star size={26} className="text-white/85" aria-hidden />}
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={start} className="mt-3 w-full py-1 text-[12.5px] font-bold text-[#8a7a88] active:scale-95">다시 섞기</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- 패널 공통 ----------
function ProgressBar({ current, target, color = "#ff5a76" }: { current: number; target: number; color?: string }) {
  const pct = Math.min(100, Math.max(0, (current / Math.max(1, target)) * 100));
  return (
    <div className="h-2 overflow-hidden rounded-full bg-[#f6e8dd]" role="progressbar"
      aria-valuenow={Math.min(current, target)} aria-valuemin={0} aria-valuemax={target}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}
const fmtNum = (v: number) => (Number.isInteger(v) ? `${v}` : v.toFixed(1));

// ---------- 퀘스트 패널 ----------
export function QuestPanel({ offers, active, completedCount, trackedId, onAccept, onTrack, onAbandon, onClaim, onGo }: {
  offers: QuestOffer[]; active: ActiveQuestView[]; completedCount: number; trackedId: string | null;
  onAccept: (offerId: string) => void; onTrack: (questId: string | null) => void;
  onAbandon: (questId: string) => void; onClaim: (questId: string) => void; onGo: (zoneId: string) => void;
}) {
  return (
    <div>
      <p className="mb-2.5 rounded-2xl bg-[#fff0f4] px-3 py-2 text-[12.5px] font-bold text-[#a63a55]">
        진행 중 {active.length}개 · 완료 {completedCount}개. 추적 중인 퀘스트는 상단 목표 배너에 표시돼요.
      </p>
      <h3 className="mb-1.5 font-display text-[15px]">진행 중인 퀘스트</h3>
      {active.length === 0 && <p className="mb-3 rounded-2xl bg-white px-3 py-2.5 text-[12.5px] text-[#8a7a88] shadow-sm">아직 수락한 퀘스트가 없어요. 아래 의뢰를 수락해보세요.</p>}
      <div className="flex flex-col gap-2">
        {active.map(({ quest, progress, done }) => (
          <article key={quest.id} className={`rounded-3xl p-3.5 shadow-sm ${done ? "bg-[#e6f8f3] ring-2 ring-[#2bb3a3]" : "bg-white"}`}>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#7c5cff] px-2 py-0.5 text-[11px] font-bold text-white">{quest.category}</span>
              <h4 className="font-display text-[16px]">{quest.title}</h4>
              {trackedId === quest.id && <span className="rounded-full bg-[#ffd166] px-2 py-0.5 text-[11px] font-bold text-[#7a4d00]">추적 중</span>}
              <span className="ml-auto text-[12px] font-bold text-[#8a7a88]">{fmtNum(Math.min(progress, quest.target))}/{quest.target}</span>
            </div>
            <p className="mt-1 text-[12.5px] text-[#5c4a58]">{quest.desc}</p>
            <p className="text-[11.5px] font-bold text-[#8a7a88]">의뢰: {quest.giver} · 보상 {quest.rewardMoney}만원{quest.rewardFame ? ` · 인지도 +${quest.rewardFame}` : ""}{quest.rewardFandom ? ` · 팬덤 +${quest.rewardFandom}` : ""}</p>
            <div className="mt-2"><ProgressBar current={progress} target={quest.target} color={done ? "#2bb3a3" : "#7c5cff"} /></div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {done ? (
                <button type="button" onClick={() => onClaim(quest.id)} aria-label={`${quest.title} 보상 받기`}
                  className="flex items-center gap-1 rounded-full bg-gradient-to-r from-[#2bb3a3] to-[#14b8a6] px-4 py-2 font-display text-[14px] text-white active:scale-95">
                  <Gift size={16} aria-hidden /> 보상 받기
                </button>
              ) : (
                <>
                  <button type="button" onClick={() => onTrack(trackedId === quest.id ? null : quest.id)}
                    aria-label={`${quest.title} ${trackedId === quest.id ? "추적 해제" : "추적하기"}`}
                    className={`rounded-full px-3.5 py-2 text-[12.5px] font-bold active:scale-95 ${trackedId === quest.id ? "bg-[#ffd166] text-[#7a4d00]" : "bg-[#f3efff] text-[#5b4a8a]"}`}>
                    {trackedId === quest.id ? "추적 해제" : "추적하기"}
                  </button>
                  {quest.zoneId && (
                    <button type="button" onClick={() => onGo(quest.zoneId)} aria-label={`${quest.title} 장소로 이동`}
                      className="flex items-center gap-1 rounded-full bg-[#fdf1e7] px-3.5 py-2 text-[12.5px] font-bold text-[#8a5a3b] active:scale-95">
                      <MapPin size={14} aria-hidden /> 장소 이동
                    </button>
                  )}
                </>
              )}
              <button type="button" onClick={() => onAbandon(quest.id)} aria-label={`${quest.title} 포기`}
                className="ml-auto flex items-center gap-1 rounded-full px-3 py-2 text-[12px] font-bold text-[#c9a8b8] active:scale-95">
                <Trash2 size={13} aria-hidden /> 포기
              </button>
            </div>
          </article>
        ))}
      </div>
      <h3 className="mt-4 mb-1.5 font-display text-[15px]">새 의뢰</h3>
      {offers.length === 0 && <p className="rounded-2xl bg-white px-3 py-2.5 text-[12.5px] text-[#8a7a88] shadow-sm">받을 수 있는 의뢰가 없어요. 진행 중인 퀘스트를 먼저 완료해보세요.</p>}
      <div className="flex flex-col gap-2">
        {offers.map((offer) => (
          <article key={offer.id} className="rounded-3xl bg-white p-3.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold text-white ${offer.category === "NPC 의뢰" ? "bg-[#ff5a76]" : offer.category === "멤버 개인" ? "bg-[#f59e0b]" : "bg-[#2bb3a3]"}`}>{offer.category}</span>
              <h4 className="font-display text-[16px]">{offer.title}</h4>
            </div>
            <p className="mt-1 text-[12.5px] text-[#5c4a58]">{offer.desc}</p>
            <p className="text-[11.5px] font-bold text-[#8a7a88]">의뢰: {offer.giver} · {offer.hint} · 보상 {offer.rewardText}</p>
            <button type="button" onClick={() => onAccept(offer.id)} aria-label={`${offer.title} 수락`}
              className="mt-2.5 w-full rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-2.5 font-display text-[15px] text-white active:scale-95">
              퀘스트 수락
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}

// ---------- 목표 패널 ----------
export function GoalsPanel({ goals, onClaim }: { goals: GoalView[]; onClaim: (goalId: string) => void }) {
  const tiers = ["단기", "중기", "장기"] as const;
  const tierDesc = { 단기: "오늘 목표 · 매일 초기화", 중기: "이번 시즌 목표", 장기: "정상 도전 목표" };
  return (
    <div>
      <p className="mb-2.5 rounded-2xl bg-[#fff6ec] px-3 py-2 text-[12.5px] font-bold text-[#a66a2a]">
        상단 목표 배너가 가장 가까운 목표를 안내해요. 달성하면 여기서 보상을 받으세요.
      </p>
      {tiers.map((tier) => (
        <section key={tier} aria-label={`${tier} 목표`}>
          <h3 className="mt-3 mb-1.5 flex items-center gap-1.5 font-display text-[15px]">
            <Target size={16} className="text-[#ff5a76]" aria-hidden /> {tier} 목표
            <span className="text-[11.5px] font-bold text-[#8a7a88]">{tierDesc[tier]}</span>
          </h3>
          <div className="flex flex-col gap-1.5">
            {goals.filter((g) => g.tier === tier).map((g) => (
              <article key={g.id} className={`rounded-2xl p-3 shadow-sm ${g.canClaim ? "bg-[#e6f8f3] ring-2 ring-[#2bb3a3]" : "bg-white"}`}>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-bold">{g.label}</p>
                    <p className="text-[11.5px] text-[#8a7a88]">{g.desc} · 보상 {g.rewardText}</p>
                  </div>
                  <span className="shrink-0 text-[12px] font-bold text-[#8a7a88]">{fmtNum(Math.min(g.current, g.target))}/{g.target}</span>
                  {g.canClaim ? (
                    <button type="button" onClick={() => onClaim(g.id)} aria-label={`${g.label} 보상 받기`}
                      className="shrink-0 rounded-full bg-[#f59e0b] px-3.5 py-2 text-[12.5px] font-bold text-white active:scale-95">보상 받기</button>
                  ) : g.claimed ? (
                    <span className="flex shrink-0 items-center gap-0.5 text-[12px] font-bold text-[#2bb3a3]"><Check size={14} aria-hidden /> 완료</span>
                  ) : null}
                </div>
                <div className="mt-1.5"><ProgressBar current={g.current} target={g.target} color={tier === "단기" ? "#2bb3a3" : tier === "중기" ? "#f59e0b" : "#7c5cff"} /></div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// ---------- 꾸미기 패널 ----------
export function DecoratePanel({ money, interiorOwned, interiorEquipped, accessoriesOwned, equippedAccessory,
  stageOwned, stageEquipped, outfits, equippedOutfit, onInterior, onAccessory, onStage, onOutfit }: {
  money: number; interiorOwned: string[]; interiorEquipped: string[];
  accessoriesOwned: string[]; equippedAccessory: string;
  stageOwned: string[]; stageEquipped: Record<string, string>;
  outfits: string[]; equippedOutfit: string;
  onInterior: (id: string) => void; onAccessory: (id: string) => void;
  onStage: (id: string) => void; onOutfit: (id: string) => void;
}) {
  const [tab, setTab] = useState<"interior" | "outfit" | "stage">("interior");
  const tabs = [
    { key: "interior" as const, label: "인테리어", Icon: Armchair },
    { key: "outfit" as const, label: "의상·액세서리", Icon: Shirt },
    { key: "stage" as const, label: "무대 꾸미기", Icon: Sparkles },
  ];
  return (
    <div>
      <p className="mb-2.5 rounded-2xl bg-[#f3efff] px-3 py-2 text-[12.5px] font-bold text-[#5b4a8a]">
        자산 {money.toLocaleString("ko-KR")}만원 · 구매하면 바로 3D 월드에 반영되고 저장돼요. 적용된 항목을 다시 누르면 해제돼요.
      </p>
      <div className="mb-3 grid grid-cols-3 gap-1.5" role="tablist" aria-label="꾸미기 분류">
        {tabs.map(({ key, label, Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} aria-label={`${label} 탭`}
            onClick={() => setTab(key)}
            className={`flex items-center justify-center gap-1 rounded-full py-2.5 text-[12.5px] font-bold active:scale-95 ${tab === key ? "bg-[#2b2430] text-white" : "bg-white text-[#8a7a88] shadow-sm"}`}>
            <Icon size={15} aria-hidden /> {label}
          </button>
        ))}
      </div>

      {tab === "interior" && (["office", "practice", "dorm"] as const).map((room) => (
        <section key={room} aria-label={`${INTERIOR_ITEMS.find((i) => i.room === room)?.roomLabel} 인테리어`}>
          <h3 className="mt-3 mb-1.5 font-display text-[15px]">{INTERIOR_ITEMS.find((i) => i.room === room)?.roomLabel}</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {INTERIOR_ITEMS.filter((i) => i.room === room).map((item) => {
              const owned = interiorOwned.includes(item.id);
              const equipped = interiorEquipped.includes(item.id);
              return (
                <button key={item.id} type="button" onClick={() => onInterior(item.id)}
                  aria-label={`${item.label} ${equipped ? "해제" : owned ? "적용" : `구매 ${item.cost}만원`}`} aria-pressed={equipped}
                  className={`rounded-2xl px-3 py-2.5 text-left active:scale-95 ${equipped ? "bg-[#ffe0e8] ring-2 ring-[#ff5a76]" : "bg-white shadow-sm"}`}>
                  <span className="flex items-center gap-1.5 text-[13px] font-bold">
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white shadow" style={{ background: item.color }} aria-hidden />
                    {item.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-[#8a7a88]">{item.desc}</span>
                  <span className="mt-1 block text-[12px] font-bold text-[#e5484d]">
                    {equipped ? "적용 중 · 눌러서 해제" : owned ? "적용하기" : `${item.cost}만원 구매`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {tab === "outfit" && (
        <div>
          <h3 className="mb-1.5 font-display text-[15px]">멤버 의상</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {OUTFITS.map((o) => {
              const owned = outfits.includes(o.id);
              const equipped = equippedOutfit === o.id;
              return (
                <button key={o.id} type="button" onClick={() => onOutfit(o.id)}
                  aria-label={`${o.label} ${owned ? "착용" : `구매 ${o.cost}만원`}`} aria-pressed={equipped}
                  className={`rounded-2xl px-3 py-2.5 text-left active:scale-95 ${equipped ? "bg-[#ffe0e8] ring-2 ring-[#ff5a76]" : "bg-white shadow-sm"}`}>
                  <span className="flex items-center gap-1.5 text-[13px] font-bold">
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white shadow" style={{ background: o.color || "linear-gradient(135deg,#ff5a76,#7c5cff)" }} aria-hidden />
                    {o.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#8a7a88]">{o.desc}</span>
                  <span className="mt-1 block text-[12px] font-bold text-[#e5484d]">
                    {equipped ? "착용 중" : owned ? "착용하기" : `${o.cost}만원 구매`} · 매력+{o.charm} 앨범+{o.fame}
                  </span>
                </button>
              );
            })}
          </div>
          <h3 className="mt-4 mb-1.5 font-display text-[15px]">액세서리 (전 멤버 착용)</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {ACCESSORIES.map((a) => {
              const owned = accessoriesOwned.includes(a.id);
              const equipped = equippedAccessory === a.id;
              return (
                <button key={a.id} type="button" onClick={() => onAccessory(a.id)}
                  aria-label={`${a.label} ${equipped ? "해제" : owned ? "착용" : `구매 ${a.cost}만원`}`} aria-pressed={equipped}
                  className={`rounded-2xl px-3 py-2.5 text-left active:scale-95 ${equipped ? "bg-[#fff0d6] ring-2 ring-[#f59e0b]" : "bg-white shadow-sm"}`}>
                  <span className="flex items-center gap-1.5 text-[13px] font-bold">
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white shadow" style={{ background: a.color }} aria-hidden />
                    {a.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#8a7a88]">{a.desc}</span>
                  <span className="mt-1 block text-[12px] font-bold text-[#b97a0a]">
                    {equipped ? "착용 중 · 눌러서 해제" : owned ? "착용하기" : `${a.cost}만원 구매`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === "stage" && (["light", "bg", "fx"] as const).map((kind) => (
        <section key={kind} aria-label={kind === "light" ? "무대 조명" : kind === "bg" ? "무대 배경" : "무대 효과"}>
          <h3 className="mt-3 mb-1.5 flex items-center gap-1.5 font-display text-[15px]">
            {kind === "light" ? <Lamp size={16} className="text-[#f59e0b]" aria-hidden /> : kind === "bg" ? <Palette size={16} className="text-[#7c5cff]" aria-hidden /> : <Sparkles size={16} className="text-[#ff5a76]" aria-hidden />}
            {kind === "light" ? "조명 색" : kind === "bg" ? "배경" : "공연 효과"}
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            {STAGE_OPTIONS.filter((o) => o.kind === kind).map((o) => {
              const owned = stageOwned.includes(o.id);
              const equipped = stageEquipped[kind] === o.id;
              return (
                <button key={o.id} type="button" onClick={() => onStage(o.id)}
                  aria-label={`${o.label} ${equipped ? "적용 중" : owned ? "적용" : `구매 ${o.cost}만원`}`} aria-pressed={equipped}
                  className={`rounded-2xl px-3 py-2.5 text-left active:scale-95 ${equipped ? "bg-[#2b2430] text-white" : "bg-white shadow-sm"}`}>
                  <span className="flex items-center gap-1.5 text-[13px] font-bold">
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white shadow" style={{ background: o.color }} aria-hidden />
                    {o.label}
                  </span>
                  <span className={`mt-0.5 block text-[11px] ${equipped ? "text-white/70" : "text-[#8a7a88]"}`}>{o.desc}</span>
                  <span className={`mt-1 block text-[12px] font-bold ${equipped ? "text-[#ffd166]" : "text-[#e5484d]"}`}>
                    {equipped ? "적용 중" : owned ? "적용하기" : `${o.cost}만원 구매`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

// ---------- 즐길거리 패널 ----------
export type FunTab = "game" | "collection" | "photo" | "cafe" | "shop" | "festival";
export function FunPanel({ money, members, photocards, goods, festival, festivalClaimed, initialTab,
  onPlayMemory, onOpenMiniHub, onPhoto, onCafe, onGoods, onPack, onFestival }: {
  money: number; members: IncrementMember[];
  photocards: Record<string, number>; goods: Record<string, number>;
  festival: Festival; festivalClaimed: boolean; initialTab: FunTab;
  onPlayMemory: () => void; onOpenMiniHub: () => void;
  onPhoto: (memberId: string, poseId: string, backdropId: string) => { cardLabel: string; rewardText: string };
  onCafe: (itemId: string) => void; onGoods: (goodsId: string) => void;
  onPack: () => string | null; onFestival: () => void;
}) {
  const [tab, setTab] = useState<FunTab>(initialTab);
  const [photoMemberId, setPhotoMemberId] = useState(members[0]?.id ?? "");
  const [poseId, setPoseId] = useState<string>("heart");
  const [backdropId, setBackdropId] = useState<string>("park");
  const [shooting, setShooting] = useState(false);
  const [photoResult, setPhotoResult] = useState<{ cardLabel: string; rewardText: string } | null>(null);
  const [packResult, setPackResult] = useState<string | null>(null);
  const [cafeLine, setCafeLine] = useState("민준: 오늘도 연습 끝나고 오셨네요! 뭐 드릴까요?");
  const photoMember = members.find((m) => m.id === photoMemberId) ?? members[0];
  const backdrop = PHOTO_BACKDROPS.find((b) => b.id === backdropId) ?? PHOTO_BACKDROPS[0]!;
  const pose = PHOTO_POSES.find((p) => p.id === poseId) ?? PHOTO_POSES[0]!;
  const ownedCardKinds = PHOTOCARDS.filter((c) => (photocards[c.id] ?? 0) > 0).length;
  const totalCards = Object.values(photocards).reduce((s, v) => s + v, 0);
  const totalGoods = Object.values(goods).reduce((s, v) => s + v, 0);

  const tabs: { key: FunTab; label: string; Icon: typeof Gift }[] = [
    { key: "game", label: "새 게임", Icon: Gift },
    { key: "collection", label: "수집", Icon: Trophy },
    { key: "photo", label: "포토존", Icon: Camera },
    { key: "cafe", label: "카페", Icon: Coffee },
    { key: "shop", label: "상점", Icon: ShoppingBag },
    { key: "festival", label: "축제", Icon: PartyPopper },
  ];

  const shoot = () => {
    if (!photoMember || shooting) return;
    setShooting(true);
    setPhotoResult(null);
    window.setTimeout(() => {
      const result = onPhoto(photoMember.id, poseId, backdropId);
      setPhotoResult(result);
      setShooting(false);
    }, 900);
  };

  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-1.5" role="tablist" aria-label="즐길거리 분류">
        {tabs.map(({ key, label, Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} aria-label={`${label} 탭`}
            onClick={() => setTab(key)}
            className={`flex items-center justify-center gap-1 rounded-full py-2.5 text-[12.5px] font-bold active:scale-95 ${tab === key ? "bg-[#2b2430] text-white" : "bg-white text-[#8a7a88] shadow-sm"}`}>
            <Icon size={15} aria-hidden /> {label}
          </button>
        ))}
      </div>

      {tab === "game" && (
        <div className="flex flex-col gap-2">
          <button type="button" onClick={onPlayMemory} aria-label="굿즈 메모리 게임 시작"
            className="flex items-center gap-3 rounded-3xl bg-gradient-to-r from-[#7c5cff] to-[#ff5a76] p-4 text-left text-white shadow active:scale-[0.98]">
            <Gift size={34} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[18px]">굿즈 메모리 게임 (신규)</span>
              <span className="block text-[12px] text-white/85">카드 쌍 맞추기 · 수익/팬덤 보상 · 고득점 시 포토카드 획득</span>
            </span>
          </button>
          <button type="button" onClick={onOpenMiniHub} aria-label="기존 미니게임 열기"
            className="flex items-center gap-3 rounded-3xl bg-white p-4 text-left shadow active:scale-[0.98]">
            <Music size={30} className="text-[#ff5a76]" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[16px]">리듬 · 보컬 · 팬미팅</span>
              <span className="block text-[12px] text-[#8a7a88]">기존 미니게임 3종과 오디션으로 이동해요</span>
            </span>
          </button>
          <p className="rounded-2xl bg-[#fff6ec] px-3 py-2 text-[12.5px] text-[#7a5c3e]">
            수집 현황: 포토카드 {ownedCardKinds}/{PHOTOCARDS.length}종 (총 {totalCards}장) · 굿즈 {totalGoods}개
          </p>
        </div>
      )}

      {tab === "collection" && (
        <div>
          <h3 className="mb-1.5 font-display text-[15px]">포토카드 {ownedCardKinds}/{PHOTOCARDS.length}종 · 총 {totalCards}장</h3>
          <div className="grid grid-cols-3 gap-1.5">
            {PHOTOCARDS.map((card) => {
              const count = photocards[card.id] ?? 0;
              const owned = count > 0;
              return (
                <article key={card.id} aria-label={`${card.label} 포토카드 ${owned ? `${count}장 보유` : "미보유"}`}
                  className={`rounded-2xl p-2.5 text-center shadow-sm ${owned ? "text-white" : "bg-[#f3ece5] text-[#c9b8c0]"}`}
                  style={owned ? { background: `linear-gradient(160deg, ${card.color}, #2b2430)` } : undefined}>
                  <p className="font-display text-[26px] leading-none" aria-hidden>{owned ? card.glyph : "?"}</p>
                  <p className="mt-1 text-[11.5px] leading-tight font-bold">{owned ? card.label : "미수집"}</p>
                  <p className={`text-[10.5px] font-bold ${owned ? "text-white/80" : ""}`}>
                    {card.rarity}{owned ? ` · ${count}장` : ""}
                  </p>
                  {owned && <p className="mt-0.5 text-[10px] text-white/70">{card.desc}</p>}
                </article>
              );
            })}
          </div>
          <h3 className="mt-4 mb-1.5 font-display text-[15px]">굿즈 컬렉션</h3>
          <div className="flex flex-wrap gap-1.5">
            {GOODS.map((g) => (
              <span key={g.id} className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${(goods[g.id] ?? 0) > 0 ? "bg-[#fff0d6] text-[#b97a0a]" : "bg-[#f3ece5] text-[#c9b8c0]"}`}>
                {g.label} {(goods[g.id] ?? 0) > 0 ? `×${goods[g.id]}` : "미보유"}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-[#8a7a88]">포토카드는 포토존 촬영, 메모리 게임 고득점, 상점 팩, 축제 참여로 얻을 수 있어요.</p>
        </div>
      )}

      {tab === "photo" && (
        <div>
          <p className="mb-2 text-[12.5px] font-bold text-[#8a7a88]">한강공원 포토존 · 멤버와 포즈를 골라 촬영하세요. 촬영할 때마다 포토카드를 얻어요.</p>
          <div className="relative overflow-hidden rounded-[24px] shadow" style={{ background: backdrop.color }}>
            <div className="flex flex-col items-center px-4 pt-5 pb-4">
              {photoMember && <PersonAvatar look={photoMember.look} size={118} mood="smile" />}
              <p className={`mt-1 rounded-full px-3 py-1 font-display text-[15px] ${backdropId === "stage" || backdropId === "city" ? "bg-white/20 text-white" : "bg-white/75 text-[#5c4a58]"}`}>
                {photoMember?.name} · {pose.label}
              </p>
              <p className={`text-[11.5px] font-bold ${backdropId === "stage" || backdropId === "city" ? "text-white/75" : "text-[#8a7a88]"}`}>{backdrop.label} · {pose.desc}</p>
            </div>
            {shooting && <div className="absolute inset-0 flex items-center justify-center bg-white/85 font-display text-[22px] text-[#ff5a76]" role="status">찰칵! 촬영 중…</div>}
          </div>
          <p className="mt-3 mb-1 text-[12px] font-bold text-[#8a7a88]">멤버 선택</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="촬영 멤버">
            {members.map((m) => (
              <button key={m.id} type="button" aria-pressed={photoMember?.id === m.id} aria-label={`${m.name} 촬영 멤버 선택`}
                onClick={() => setPhotoMemberId(m.id)}
                className={`rounded-full px-3 py-1.5 text-[13px] font-bold active:scale-95 ${photoMember?.id === m.id ? "bg-[#ff5a76] text-white" : "bg-[#fdf1e7] text-[#8a7a88]"}`}>{m.name}</button>
            ))}
          </div>
          <p className="mt-2.5 mb-1 text-[12px] font-bold text-[#8a7a88]">포즈</p>
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="촬영 포즈">
            {PHOTO_POSES.map((p) => (
              <button key={p.id} type="button" aria-pressed={poseId === p.id} aria-label={`${p.label} 포즈`}
                onClick={() => setPoseId(p.id)}
                className={`rounded-2xl py-2 text-[12px] font-bold active:scale-95 ${poseId === p.id ? "bg-[#7c5cff] text-white" : "bg-white text-[#8a7a88] shadow-sm"}`}>{p.label}</button>
            ))}
          </div>
          <p className="mt-2.5 mb-1 text-[12px] font-bold text-[#8a7a88]">배경</p>
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="촬영 배경">
            {PHOTO_BACKDROPS.map((b) => (
              <button key={b.id} type="button" aria-pressed={backdropId === b.id} aria-label={`${b.label} 배경`}
                onClick={() => setBackdropId(b.id)}
                className={`rounded-2xl py-2 text-[11.5px] font-bold active:scale-95 ${backdropId === b.id ? "bg-[#2b2430] text-white" : "bg-white text-[#8a7a88] shadow-sm"}`}>{b.label}</button>
            ))}
          </div>
          <button type="button" onClick={shoot} disabled={shooting || !photoMember} aria-label="사진 촬영하기"
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff5a76] to-[#ff9e6b] py-3 font-display text-[16px] text-white shadow active:scale-95 disabled:opacity-50">
            <Camera size={19} aria-hidden /> {shooting ? "촬영 중…" : "사진 촬영하기"}
          </button>
          {photoResult && (
            <p className="pop-in mt-2.5 rounded-2xl bg-[#e6f8f3] px-3 py-2.5 text-center text-[13px] font-bold text-[#14705e]" role="status">
              포토카드 「{photoResult.cardLabel}」 획득! {photoResult.rewardText}
            </p>
          )}
        </div>
      )}

      {tab === "cafe" && (
        <div>
          <div className="rounded-3xl bg-white p-3.5 shadow-sm">
            <p className="text-[12px] font-bold text-[#8a7a88]">카페 별빛 · 민준</p>
            <p className="mt-0.5 text-[14.5px] font-bold text-[#5c4a58]" role="status">“{cafeLine}”</p>
            <button type="button" aria-label="민준과 대화하기"
              onClick={() => setCafeLine([
                "민준: 팬미팅 날엔 카페가 북적여요. 팬덤이 커지는 게 느껴져요!",
                "민준: 멤버들 피로할 땐 샌드위치가 최고예요. 든든하거든요.",
                "민준: 포토존 사진, 카페 벽에도 붙여뒀어요. 손님들이 좋아해요!",
                "민준: 이번 달 축제 음료도 준비 중이에요. 기대해주세요!",
              ][Math.floor(Math.random() * 4)]!)}
              className="mt-2 rounded-full bg-[#fdf1e7] px-3.5 py-1.5 text-[12.5px] font-bold text-[#8a5a3b] active:scale-95">
              대화하기
            </button>
          </div>
          <h3 className="mt-3 mb-1.5 font-display text-[15px]">메뉴 주문 · 자산 {money.toLocaleString("ko-KR")}만원</h3>
          <div className="flex flex-col gap-1.5">
            {CAFE_MENU.map((item) => (
              <div key={item.id} className="flex items-center gap-2 rounded-2xl bg-white p-3 shadow-sm">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={{ background: item.color }}>
                  <Coffee size={19} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold">{item.label}</p>
                  <p className="text-[11.5px] text-[#8a7a88]">{item.desc}</p>
                </div>
                <button type="button" onClick={() => { onCafe(item.id); setCafeLine(`민준: ${item.label} 나왔습니다! 멤버들 맛있게 드세요.`); }}
                  aria-label={`${item.label} 주문, ${item.cost}만원`}
                  className="shrink-0 rounded-full bg-[#f97316] px-3.5 py-2 text-[13px] font-bold text-white active:scale-95">
                  {item.cost}만원
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "shop" && (
        <div>
          <div className="rounded-3xl bg-gradient-to-r from-[#ec4899] to-[#7c5cff] p-4 text-white shadow">
            <p className="font-display text-[17px]">랜덤 포토카드 팩</p>
            <p className="text-[12px] text-white/85">30만원 · 일반/레어/홀로 카드 중 1장 (홀로 확률 12%)</p>
            <button type="button" aria-label="랜덤 포토카드 팩 구매, 30만원"
              onClick={() => setPackResult(onPack())}
              className="mt-2.5 rounded-full bg-white px-4 py-2 font-display text-[14px] text-[#c2185b] active:scale-95">
              팩 열기 (30만원)
            </button>
            {packResult && <p className="pop-in mt-2 text-[13px] font-bold" role="status">「{packResult}」 포토카드를 얻었어요!</p>}
          </div>
          <h3 className="mt-3 mb-1.5 font-display text-[15px]">굿즈 구매 · 자산 {money.toLocaleString("ko-KR")}만원</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {GOODS.map((g) => (
              <button key={g.id} type="button" onClick={() => onGoods(g.id)}
                aria-label={`${g.label} 구매, ${g.cost}만원`}
                className="rounded-2xl bg-white px-3 py-2.5 text-left shadow-sm active:scale-95">
                <span className="flex items-center gap-1.5 text-[13px] font-bold">
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white shadow" style={{ background: g.color }} aria-hidden />
                  {g.label}
                  {(goods[g.id] ?? 0) > 0 && <span className="text-[11px] text-[#b97a0a]">×{goods[g.id]}</span>}
                </span>
                <span className="mt-0.5 block text-[11px] text-[#8a7a88]">{g.desc}</span>
                <span className="mt-1 block text-[12px] font-bold text-[#e5484d]">{g.cost}만원 구매</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-[#8a7a88]">의상·액세서리는 꾸미기 메뉴에서, 카페 메뉴는 카페 탭에서 구매할 수 있어요.</p>
        </div>
      )}

      {tab === "festival" && (
        <div>
          <article className="rounded-[24px] p-5 text-center text-white shadow" style={{ background: `linear-gradient(150deg, ${festival.color}, #2b2430)` }}>
            <PartyPopper size={44} className="float-slow mx-auto" aria-hidden />
            <p className="mt-1 text-[12px] font-bold text-white/80">{festival.month}월 축제</p>
            <h3 className="font-display text-[23px] leading-tight">{festival.name}</h3>
            <p className="mt-1 text-[13px] text-white/88">{festival.desc}</p>
            <p className="mt-2 text-[12px] font-bold text-white/75">참여 보상: 수익 +40만원 · 팬덤 +18 · 인지도 +8 · 축제 포토카드 1장 (월 1회)</p>
            <button type="button" onClick={onFestival} disabled={festivalClaimed}
              aria-label={festivalClaimed ? "이번 달 축제 참여 완료" : `${festival.name} 참여하기`}
              className="mt-3.5 w-full rounded-full bg-white py-3 font-display text-[16px] active:scale-95 disabled:opacity-55"
              style={{ color: festival.color }}>
              {festivalClaimed ? "이번 달 참여 완료 · 다음 달에 또 만나요" : "축제 참여하고 공연하기"}
            </button>
          </article>
          <p className="mt-2.5 rounded-2xl bg-white px-3 py-2.5 text-[12.5px] text-[#5c4a58] shadow-sm">
            축제는 매달 바뀌어요. 한강공원 축제 배너 색도 이번 달 축제 색으로 바뀌니, 공원에서 확인해보세요.
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-[12px] font-bold text-[#8a7a88]">
            <Flag size={14} aria-hidden /> 다음 달 축제: {FESTIVAL_NAMES[festival.month % 12]![0]}
          </div>
        </div>
      )}
    </div>
  );
}
