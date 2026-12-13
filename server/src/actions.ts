import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";

const lookSchema = z.object({
  hair: z.string().max(20),
  outfit: z.string().max(20),
  style: z.number().int().min(0).max(3),
  skin: z.string().max(20),
  // 남자 멤버 확장 (v5) — 구 세이브에는 없어 optional, 마이그레이션에서 여자 기본값
  gender: z.enum(["female", "male"]).optional(),
});

const candidateSchema = z.object({
  id: z.string().max(40),
  name: z.string().min(1).max(12),
  age: z.number().int().min(13).max(40),
  personality: z.string().max(20),
  interest: z.string().max(20),
  grade: z.enum(["일반", "우수", "희귀"]),
  vocal: z.number().min(0).max(200),
  dance: z.number().min(0).max(200),
  charm: z.number().min(0).max(200),
  potential: z.number().min(0.5).max(2.5),
  look: lookSchema,
});

const memberSchema = candidateSchema.extend({
  fatigue: z.number().min(0).max(100),
  schedule: z.enum(["vocal", "dance", "charm", "rest", "promo"]),
  joinedDay: z.number().int().min(1),
  loyalty: z.number().min(0).max(100).optional(),
  // 본격 개편 (v6) — 개인 팬덤지수(레벨), 데뷔 전에는 0
  fandom: z.number().min(0).max(100000).optional(),
  // 팬덤 경제+멤버 애착 증분 (v7) — 호감도/개인 스토리 진행, 구 세이브 마이그레이션 위해 optional
  affection: z.number().min(0).max(100).optional(),
  storyStage: z.number().int().min(0).max(3).optional(),
  storyLastDay: z.number().int().min(0).max(100000).optional(),
});

const stateSchema = z.object({
  version: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6), z.literal(7), z.literal(8)]),
  money: z.number().min(-1e7).max(1e9),
  day: z.number().int().min(1).max(100000),
  fame: z.number().min(0).max(100000),
  debuted: z.boolean(),
  groupName: z.string().min(1).max(16),
  members: z.array(memberSchema).max(6),
  candidate: candidateSchema.nullable(),
  negotiation: z
    .object({
      affection: z.number().min(0).max(100),
      turn: z.number().int().min(0).max(10),
      message: z.string().max(300),
      lastDelta: z.number().min(-50).max(50),
      // 가위바위보 심리전 (구 세이브에는 없어 optional, 클라이언트 마이그레이션에서 채움)
      nextThrow: z.enum(["scissors", "rock", "paper"]).optional(),
      tellHand: z.enum(["scissors", "rock", "paper"]).optional(),
      history: z.array(z.enum(["scissors", "rock", "paper"])).max(10).optional(),
      lastPlayer: z.enum(["scissors", "rock", "paper"]).optional(),
      lastOpponent: z.enum(["scissors", "rock", "paper"]).optional(),
      lastResult: z.enum(["win", "draw", "lose"]).optional(),
      streak: z.number().int().min(0).max(10).optional(),
      hintLine: z.string().max(120).optional(),
    })
    .nullable(),
  albums: z
    .array(
      z.object({
        title: z.string().max(40),
        concept: z.string().max(20),
        score: z.number().min(0).max(300),
        statScore: z.number().min(0).max(300),
        songScore: z.number().min(0).max(300),
        day: z.number().int().min(1),
        review: z.string().max(200),
        // 곡 커스터마이징 (v7) — 장르 믹스 비율(0~1), 구 앨범에는 없음
        genreMix: z.object({
          dance: z.number().min(0).max(1), ballad: z.number().min(0).max(1), hiphop: z.number().min(0).max(1),
        }).optional(),
      }),
    )
    .max(100),
  history: z
    .array(
      z.object({
        day: z.number().int().min(1),
        fame: z.number().min(0).max(100000),
        income: z.number().min(-1e7).max(1e9),
      }),
    )
    .max(400),
  bills: z
    .array(
      z.object({
        day: z.number().int().min(1),
        rent: z.number().min(0).max(1e7),
        living: z.number().min(0).max(1e7),
        total: z.number().min(0).max(1e7),
      }),
    )
    .max(200),
  log: z.array(z.string().max(300)).max(60),
  lastAlbumDay: z.number().int().min(0).max(100000),
  gameOver: z.boolean(),
  muted: z.boolean(),
  totalEarned: z.number().min(0).max(1e12),
  scoutCount: z.number().int().min(0).max(100000),
  // 대형 확장 (v3) — v2 세이브 마이그레이션 위해 전부 optional
  chapter: z.number().int().min(0).max(20).optional(),
  storyDone: z.array(z.string().max(20)).max(30).optional(),
  flags: z.array(z.string().max(30)).max(60).optional(),
  fandom: z.number().min(0).max(100000).optional(),
  rivalFame: z.number().min(0).max(100000).optional(),
  staff: z.object({
    trainer: z.number().int().min(0).max(3),
    manager: z.number().int().min(0).max(3),
    promo: z.number().int().min(0).max(3),
  }).optional(),
  facilities: z.object({
    practice: z.number().int().min(0).max(3),
    studio: z.number().int().min(0).max(3),
    dorm: z.number().int().min(0).max(3),
  }).optional(),
  outfits: z.array(z.string().max(20)).max(20).optional(),
  equippedOutfit: z.string().max(20).optional(),
  endingsSeen: z.array(z.string().max(20)).max(20).optional(),
  endingId: z.string().max(20).nullable().optional(),
  best: z.object({
    rhythm: z.number().min(0).max(100),
    vocal: z.number().min(0).max(100),
    fan: z.number().min(0).max(100),
  }).optional(),
  strategy: z.string().max(20).optional(),
  district: z.string().max(20).optional(),
  trophies: z.array(z.string().max(40)).max(60).optional(),
  claimedMissions: z.array(z.string().max(30)).max(60).optional(),
  counselDay: z.number().int().min(0).max(100000).optional(),
  miniDay: z.number().int().min(0).max(100000).optional(),
  miniCount: z.number().int().min(0).max(1000).optional(),
  totalConcerts: z.number().int().min(0).max(100000).optional(),
  fanMeetings: z.number().int().min(0).max(100000).optional(),
  // 지속 확장 증분 1 (v4) — v3 이하 세이브 마이그레이션 위해 전부 optional
  quests: z.array(z.object({
    id: z.string().max(60), defId: z.string().max(40), title: z.string().max(60),
    giver: z.string().max(40), category: z.enum(["NPC 의뢰", "멤버 개인", "지역 퀘스트"]),
    desc: z.string().max(200), metric: z.string().max(40),
    target: z.number().min(0).max(10000), baseline: z.number().min(-10000).max(1000000),
    rewardMoney: z.number().min(0).max(10000), rewardFame: z.number().min(0).max(1000),
    rewardFandom: z.number().min(0).max(1000),
    memberId: z.string().max(60), stat: z.string().max(20), zoneId: z.string().max(30),
    acceptedDay: z.number().int().min(1).max(100000),
  })).max(30).optional(),
  completedQuests: z.array(z.string().max(60)).max(100).optional(),
  trackedQuestId: z.string().max(60).nullable().optional(),
  goalClaims: z.record(z.string().max(40), z.string().max(30)).optional(),
  counters: z.record(z.string().max(40), z.number().min(0).max(1000000)).optional(),
  daily: z.object({
    day: z.number().int().min(0).max(100000),
    cafe: z.number().int().min(0).max(10000), photo: z.number().int().min(0).max(10000),
    scout: z.number().int().min(0).max(10000), mini: z.number().int().min(0).max(10000),
    shop: z.number().int().min(0).max(10000),
  }).optional(),
  interiorOwned: z.array(z.string().max(40)).max(60).optional(),
  interiorEquipped: z.array(z.string().max(40)).max(60).optional(),
  accessoriesOwned: z.array(z.string().max(40)).max(30).optional(),
  equippedAccessory: z.string().max(40).optional(),
  stageOwned: z.array(z.string().max(40)).max(40).optional(),
  stageEquipped: z.record(z.string().max(20), z.string().max(40)).optional(),
  photocards: z.record(z.string().max(40), z.number().int().min(0).max(10000)).optional(),
  goods: z.record(z.string().max(40), z.number().int().min(0).max(10000)).optional(),
  festivalClaimed: z.array(z.string().max(20)).max(200).optional(),
  // 본격 개편 (v6) — 건물 단계/섭외 오퍼/대표 직접 홍보, 구 세이브 마이그레이션 위해 optional
  building: z.number().int().min(0).max(3).optional(),
  offers: z.array(z.object({
    id: z.string().max(60), memberId: z.string().max(60), memberName: z.string().max(12),
    kind: z.string().max(20), brand: z.string().max(30),
    reward: z.number().min(0).max(100000), fameGain: z.number().min(0).max(1000),
    fandomGain: z.number().min(0).max(1000), fatigue: z.number().min(0).max(100),
    createdDay: z.number().int().min(1), expiresDay: z.number().int().min(1),
  })).max(12).optional(),
  lastManualPromoDay: z.number().int().min(0).max(100000).optional(),
  // 팬덤 경제 증분 (v7) — 굿즈 재고/팬사인회/주간 차트, 구 세이브 마이그레이션 위해 optional
  merchStock: z.record(z.string().max(40), z.number().int().min(0).max(100000)).optional(),
  lastFansignDay: z.number().int().min(0).max(100000).optional(),
  fansignCount: z.number().int().min(0).max(100000).optional(),
  chartHistory: z.array(z.object({
    week: z.number().int().min(1), day: z.number().int().min(1),
    rank: z.number().int().min(1).max(10), score: z.number().min(0).max(100000),
    entries: z.array(z.object({
      name: z.string().max(30), score: z.number().min(0).max(100000),
      rank: z.number().int().min(1).max(10), isPlayer: z.boolean(),
    })).max(10),
    rewardMoney: z.number().min(0).max(100000), rewardFame: z.number().min(0).max(1000),
    rewardFandom: z.number().min(0).max(1000), albumScore: z.number().min(0).max(100000),
    promoDays: z.number().min(0).max(1000), fandomGain: z.number().min(0).max(100000),
    fameGain: z.number().min(0).max(100000),
  })).max(60).optional(),
  chartWeekStartDay: z.number().int().min(1).max(100000).optional(),
  chartBaseline: z.object({
    fame: z.number().min(0).max(100000), fandom: z.number().min(0).max(100000),
    albums: z.number().int().min(0).max(1000),
  }).optional(),
  weekPromoDays: z.number().min(0).max(1000).optional(),
  // 방송·CF·투어 증분 (v8) — 구 세이브 마이그레이션 위해 전부 optional
  lastTalkShowDay: z.number().int().min(0).max(100000).optional(),
  talkShowCount: z.number().int().min(0).max(100000).optional(),
  cfBillboard: z.object({
    memberId: z.string().max(60), memberName: z.string().max(12), brand: z.string().max(30),
    grade: z.string().max(4), score: z.number().min(0).max(100),
    startDay: z.number().int().min(1), endDay: z.number().int().min(1),
    hair: z.string().max(20), outfit: z.string().max(20), skin: z.string().max(20),
  }).nullable().optional(),
  cfShootCount: z.number().int().min(0).max(100000).optional(),
  lastTourDay: z.number().int().min(0).max(100000).optional(),
  tourCount: z.number().int().min(0).max(100000).optional(),
  tourHistory: z.array(z.object({
    region: z.enum(["busan", "jeju"]), day: z.number().int().min(1),
    revenue: z.number().min(0).max(1000000), fandomGain: z.number().min(0).max(100000),
    choice: z.string().max(40),
  })).max(30).optional(),
  tourRegionFandom: z.object({
    busan: z.number().min(0).max(100000), jeju: z.number().min(0).max(100000),
  }).optional(),
});

export const Actions = {
  getState: defineAction({
    description: "아이돌 육성 경영 게임의 저장된 진행 상태를 불러옵니다.",
    request: z.object({}),
    response: z.object({ state: stateSchema.nullable() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.gameState).where(eq(schema.gameState.id, 1));
      const row = rows[0];
      if (!row) return { state: null };
      try {
        const parsed = stateSchema.safeParse(JSON.parse(row.stateJson));
        return { state: parsed.success ? parsed.data : null };
      } catch {
        return { state: null };
      }
    },
  }),
  saveState: defineAction({
    description: "아이돌 육성 경영 게임의 진행 상태를 저장합니다.",
    request: z.object({ state: stateSchema }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const json = JSON.stringify(args.state);
      const now = Date.now();
      await db
        .insert(schema.gameState)
        .values({ id: 1, stateJson: json, updatedAt: now })
        .onConflictDoUpdate({ target: schema.gameState.id, set: { stateJson: json, updatedAt: now } });
      return { ok: true };
    },
  }),
  resetState: defineAction({
    description: "저장된 진행 상태를 지우고 새 기획사로 다시 시작합니다.",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.gameState).where(eq(schema.gameState.id, 1));
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
