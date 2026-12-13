// 3D 맵 월드 — 대표 캐릭터가 사무실/연습실/길거리/무대를 돌아다니며 말하고 행동하는 표현 레이어.
// 경영 수치·심리전 등 게임 로직은 App.tsx가 갖고, 여기는 렌더링/이동/애니메이션/상호작용 감지만 담당한다.
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { genderOf, type Look } from "./Character";
import { NPC_DEFS } from "./expansion";

export type ScheduleKey = "vocal" | "dance" | "charm" | "rest" | "promo";
export interface WorldMember { id: string; name: string; look: Look; schedule: ScheduleKey }
// 영입 전 후보: 등급·잠재력은 가챠의 묘미라 월드에도 넘기지 않는다 (합류 후 공개)
export interface WorldCandidate { name: string; look: Look }
export interface InteractPrompt { id: string; label: string }

interface WorldProps {
  members: WorldMember[];
  candidate: WorldCandidate | null;
  candidateSpot: { x: number; z: number };
  performing: boolean;
  choreo: number[]; // 컨셉별 안무 패턴 순서 (DANCE_PATTERNS 인덱스)
  fame: number; // 팀 팬덤지수 — 공연 관객 수와 환호 강도를 결정한다
  building: number; // 회사 건물 단계 0 반지하 ~ 3 대형 사옥 (본사 타워 성장)
  paused: boolean;
  objective: string | null;
  timePhase: number; // 0=자정 0.3=아침 0.5=낮 0.75=노을
  night: boolean; // 밤이면 멤버는 숙소 침대에서 자고 NPC는 집으로 들어간다
  weather: "sunny" | "cloudy" | "rain" | "snow";
  interiorEquipped: string[];
  accessory: string;
  stageEquipped: Record<string, string>;
  festivalColor: string;
  // CF 촬영 완료 후 거리 포스터 보드 광고판에 걸리는 광고 (기간 만료 시 null)
  billboard: { memberName: string; brand: string; grade: string; hair: string; outfit: string; skin: string; daysLeft: number } | null;
  // 공연장 앞 투어 포스터 (최근 투어 완료 시 갱신, 없으면 투어 안내)
  tourPoster: { regionLabel: string; groupName: string; recent: boolean } | null;
  teleport: { x: number; z: number; nonce: number } | null;
  joystickRef: MutableRefObject<{ x: number; y: number }>;
  onPrompt: (p: InteractPrompt | null) => void;
  onInteract: (id: string) => void;
  onPlayerPos: (x: number, z: number) => void;
}
export const ZONE_SPOTS: Record<string, { x: number; z: number; label: string }> = {
  studio: { x: -25.5, z: 1.8, label: "녹음실 · 보컬 미니게임" },
  dorm: { x: 25.5, z: 1.8, label: "숙소 · 꾸미기" },
  hongdae: { x: -24, z: 21, label: "홍대 거리 탐색" },
  school: { x: -11, z: 20.5, label: "학교 앞 탐색" },
  cafe: { x: 1, z: 21, label: "카페 별빛 · 주문/대화" },
  shop: { x: 5.5, z: 21, label: "굿즈 상점" },
  park: { x: -27, z: -12.5, label: "한강공원 포토존" },
  broadcast: { x: 13, z: 20.5, label: "방송국 · 오디션" },
  venue: { x: 26, z: 21, label: "공연장 · 리듬 댄스" },
  gangnam: { x: 16, z: 4.6, label: "강남 거리 탐색" },
  daehakro: { x: -43, z: 8, label: "대학로 거리 탐색" },
  seongsu: { x: 43, z: 8, label: "성수동 거리 탐색" },
};

// ---------- helpers ----------
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
// 팀 팬덤지수 → 무대 앞 관객 수. 무명일 땐 몇 명, 팬덤 400쯤이면 관객석이 가득 찬다(최대 55명).
export const AUDIENCE_MAX = 55;
export const audienceCountForFame = (fame: number) =>
  clamp(Math.round(4 + Math.pow(Math.max(0, fame), 0.62) * 1.55), 4, AUDIENCE_MAX);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt));
function dampAngle(a: number, b: number, lambda: number, dt: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * (1 - Math.exp(-lambda * dt));
}
// 카메라→캐릭터 선분이 건물 박스를 통과하는지 (건물 뒤 가림 반투명화 판정)
interface OccluderBox { x1: number; z1: number; x2: number; z2: number; y1: number; y2: number }
function segmentHitsBox(
  ax: number, ay: number, az: number, bx: number, by: number, bz: number, box: OccluderBox,
): boolean {
  // 매 프레임 수천 번 호출되므로 배열 할당 없이 축별로 검사한다
  let tmin = 0;
  let tmax = 1;
  const slab = (origin: number, dir: number, lo: number, hi: number): boolean => {
    if (Math.abs(dir) < 1e-8) return origin >= lo && origin <= hi;
    let t1 = (lo - origin) / dir;
    let t2 = (hi - origin) / dir;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    return tmin <= tmax;
  };
  if (!slab(ax, bx - ax, box.x1, box.x2)) return false;
  if (!slab(ay, by - ay, box.y1, box.y2)) return false;
  if (!slab(az, bz - az, box.z1, box.z2)) return false;
  // 카메라 바로 앞(0.02)과 캐릭터 지점(0.98) 사이의 교차만 가림으로 본다
  return tmax > 0.02 && tmin < 0.98;
}
const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, rough = 0.7, emissive = 0) {
  const key = `${color}|${rough}|${emissive}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: rough, metalness: 0.02,
      emissive: emissive > 0 ? new THREE.Color(color) : new THREE.Color(0x000000),
      emissiveIntensity: emissive,
    });
    matCache.set(key, m);
  }
  return m;
}
function mesh(geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, cast = true, receive = false) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number, rough = 0.8) =>
  mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.06, h / 4)), mat(color, rough), x, y, z, true, true);
const ball = (r: number, color: string, x: number, y: number, z: number, rough = 0.65) =>
  mesh(new THREE.SphereGeometry(r, 24, 18), mat(color, rough), x, y, z);
const capsule = (r: number, len: number, color: string, x: number, y: number, z: number, rough = 0.65) =>
  mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat(color, rough), x, y, z);
const cyl = (rt: number, rb: number, h: number, color: string, x: number, y: number, z: number, rough = 0.8) =>
  mesh(new THREE.CylinderGeometry(rt, rb, h, 24), mat(color, rough), x, y, z, true, true);

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function labelSprite(text: string, accent = "#ff5a76", scale = 1) {
  const tex = canvasTexture(320, 92, (g, w, h) => {
    g.fillStyle = "rgba(255,255,255,0.94)";
    g.strokeStyle = accent;
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(6, 10, w - 12, h - 26, 34);
    g.fill(); g.stroke();
    g.beginPath();
    g.moveTo(w / 2 - 13, h - 18); g.lineTo(w / 2 + 13, h - 18); g.lineTo(w / 2, h - 2);
    g.closePath(); g.fillStyle = "rgba(255,255,255,0.94)"; g.fill();
    g.fillStyle = "#2b2430";
    g.font = "bold 40px 'Malgun Gothic', sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 - 6);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(1.85 * scale, 0.53 * scale, 1);
  sp.renderOrder = 10;
  return sp;
}
function bubbleSprite(text: string) {
  const tex = canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = "rgba(255,255,255,0.96)";
    g.strokeStyle = "#ffb8c5"; g.lineWidth = 5;
    g.beginPath(); g.roundRect(6, 8, w - 12, h - 34, 30); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(w / 2 - 12, h - 28); g.lineTo(w / 2 + 12, h - 28); g.lineTo(w / 2, h - 6);
    g.closePath(); g.fillStyle = "rgba(255,255,255,0.96)"; g.fill();
    g.fillStyle = "#5c4a58";
    g.font = "bold 30px 'Malgun Gothic', sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    const words = text.split(" ");
    const lines: string[] = []; let cur = "";
    for (const word of words) {
      if ((cur + " " + word).trim().length > 17) { lines.push(cur.trim()); cur = word; }
      else cur += " " + word;
    }
    if (cur.trim()) lines.push(cur.trim());
    lines.slice(0, 2).forEach((line, i) => g.fillText(line, w / 2, h / 2 - 14 + i * 36 - (lines.length > 1 ? 14 : 0)));
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(3.1, 0.78, 1);
  sp.renderOrder = 11;
  sp.visible = false;
  return sp;
}
function glyphTexture(glyph: string, color: string) {
  return canvasTexture(128, 128, (g) => {
    g.font = "bold 92px sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = "rgba(255,255,255,0.9)"; g.shadowBlur = 10;
    g.fillStyle = color;
    g.fillText(glyph, 64, 68);
  });
}
function signPlane(text: string, w: number, h: number, bg: string, fg = "#ffffff", fontPx = 64) {
  const tex = canvasTexture(512, Math.round(512 * h / w), (g, cw, ch) => {
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = 8;
    g.strokeRect(10, 10, cw - 20, ch - 20);
    g.fillStyle = fg;
    g.font = `bold ${fontPx}px 'Malgun Gothic', sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, cw / 2, ch / 2 + 2);
  });
  return mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), 0, 0, 0, false);
}

// ---------- character rig (귀여운 2등신, 둥글둥글) ----------
type Activity = "idle" | "walk" | "dance" | "vocal" | "charm" | "rest" | "promo" | "talk" | "celebrate" | "sleep";
interface Rig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  shL: THREE.Group; shR: THREE.Group;
  elL: THREE.Group; elR: THREE.Group;
  legL: THREE.Group; legR: THREE.Group;
  eyes: THREE.Mesh[];
  mic: THREE.Group; flyer: THREE.Mesh; wand: THREE.Group;
  accessories: Record<string, THREE.Group>;
  pose: Record<string, number>;
  scaleMul: number; // 남자 멤버는 조금 크게 (체형 차별)
  facing: number;
  phase: number;
  spawnAt: number;
}
const POSE_KEYS = ["by", "bx", "bz", "tx", "tz", "ty", "hx", "hz", "hy", "slx", "slz", "el", "srx", "srz", "er", "llx", "llz", "lrx", "lrz", "squash"] as const;

function buildCharacter(look: Look, kind: "idol" | "player" | "npc", label?: string, labelAccent?: string): Rig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const outfit = kind === "player" ? "#2e3a5c" : look.outfit;
  const skin = look.skin;
  const male = kind === "player" || genderOf(look) === "male";

  // blob shadow
  const shadow = mesh(new THREE.CircleGeometry(0.52, 24),
    new THREE.MeshBasicMaterial({ color: 0x3a2430, transparent: true, opacity: 0.22, depthWrite: false }), 0, 0.02, 0, false);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  root.add(shadow);

  // legs
  const makeLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(0.17 * side, 0.66, 0);
    const legColor = male
      ? (kind === "player" ? "#2e3a5c" : kind === "idol" ? "#33415e" : "#5c6b8a")
      : skin;
    hip.add(capsule(male ? 0.13 : 0.115, 0.3, legColor, 0, -0.27, 0));
    if (!male) hip.add(capsule(0.125, 0.1, "#ffffff", 0, -0.44, 0)); // 양말
    const shoe = ball(0.14, kind === "player" ? "#5b3a2a" : male && kind === "idol" ? "#ffffff" : outfit, 0, -0.58, 0.06, 0.45);
    shoe.scale.set(0.9, 0.62, 1.35);
    hip.add(shoe);
    body.add(hip);
    return hip;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // torso group (hips pivot)
  const torso = new THREE.Group();
  torso.position.y = 0.72;
  body.add(torso);
  if (kind === "idol" && male) {
    // 남자 아이돌: 넓은 어깨 재킷 + 흰 티 + 지퍼 라인 + 목걸이
    const jacket = capsule(0.37, 0.34, outfit, 0, 0.36, 0, 0.6);
    jacket.scale.set(1.14, 1, 0.86);
    torso.add(jacket);
    const tee = ball(0.27, "#ffffff", 0, 0.4, 0.19, 0.6);
    tee.scale.set(0.72, 1.18, 0.55);
    torso.add(tee);
    torso.add(box(0.045, 0.52, 0.04, "#2b2430", 0, 0.3, 0.35, 0.4)); // 지퍼
    const chain = mesh(new THREE.TorusGeometry(0.15, 0.022, 8, 24), mat("#ffd166", 0.3, 0.35), 0, 0.58, 0.24, false);
    chain.rotation.x = 0.5;
    torso.add(chain);
    const belt = cyl(0.36, 0.38, 0.12, "#2b2430", 0, -0.02, 0, 0.55);
    belt.scale.set(1.08, 1, 0.88);
    torso.add(belt);
  } else if (kind === "idol" || !male) {
    const skirt = cyl(0.3, 0.54, 0.46, outfit, 0, 0.06, 0, 0.6);
    torso.add(skirt);
    const hem = mesh(new THREE.TorusGeometry(0.52, 0.045, 10, 32), mat("#ffffff", 0.6), 0, -0.16, 0);
    hem.rotation.x = Math.PI / 2;
    torso.add(hem);
    const top = capsule(0.34, 0.26, "#ffffff", 0, 0.42, 0, 0.6);
    top.scale.set(1, 1, 0.84);
    torso.add(top);
    const vest = capsule(0.355, 0.16, outfit, 0, 0.34, -0.015, 0.6);
    vest.scale.set(1, 1, 0.84);
    torso.add(vest);
    if (kind === "idol") {
      const ribbon = ball(0.09, "#ffd166", 0, 0.52, 0.3, 0.4);
      ribbon.scale.set(1.5, 0.8, 0.6);
      torso.add(ribbon);
    }
  } else {
    const top = capsule(0.36, 0.34, outfit, 0, 0.34, 0, 0.6);
    top.scale.set(male ? 1.13 : 1, 1, 0.86);
    torso.add(top);
    if (kind === "player") {
      const shirt = ball(0.26, "#ffffff", 0, 0.42, 0.2, 0.6);
      shirt.scale.set(0.75, 1.15, 0.55);
      torso.add(shirt);
      const tie = box(0.11, 0.42, 0.05, "#e5484d", 0, 0.36, 0.34, 0.5);
      tie.rotation.x = 0.08;
      torso.add(tie);
      torso.add(ball(0.07, "#ffd166", 0.24, 0.55, 0.27, 0.35)); // 사원증 배지
    }
  }

  // arms (어깨+팔꿈치 2관절)
  const makeArm = (side: number) => {
    const sh = new THREE.Group();
    sh.position.set((male ? 0.43 : 0.38) * side, 1.28, 0);
    body.add(sh);
    sh.add(capsule(male ? 0.135 : 0.115, 0.18, outfit, 0, -0.15, 0, 0.6));
    const el = new THREE.Group();
    el.position.y = -0.32;
    sh.add(el);
    el.add(capsule(0.095, 0.16, skin, 0, -0.14, 0));
    el.add(ball(0.115, skin, 0, -0.33, 0));
    sh.rotation.z = 0.16 * side;
    return { sh, el };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // hand props
  const mic = new THREE.Group();
  const micBody = cyl(0.035, 0.045, 0.3, "#2b2430", 0, 0, 0, 0.4);
  mic.add(micBody);
  mic.add(ball(0.1, "#8a7a88", 0, 0.2, 0, 0.9));
  mic.position.set(0, -0.36, 0.05);
  mic.rotation.x = 0.7;
  mic.visible = false;
  armR.el.add(mic);
  const flyer = box(0.3, 0.4, 0.02, "#fff3c9", 0, -0.42, 0.08, 0.7);
  flyer.visible = false;
  armL.el.add(flyer);
  const wand = new THREE.Group();
  wand.add(cyl(0.025, 0.025, 0.42, "#ffd166", 0, 0.1, 0, 0.4));
  const star = mesh(new THREE.OctahedronGeometry(0.13), mat("#ffd166", 0.3, 0.55), 0, 0.38, 0);
  wand.add(star);
  wand.position.set(0, -0.36, 0.04);
  wand.visible = false;
  armR.el.add(wand);
  if (kind === "player") {
    const tablet = box(0.34, 0.44, 0.04, "#2b2430", 0, -0.44, 0.1, 0.35);
    tablet.rotation.x = -0.5;
    armL.el.add(tablet);
  }

  // head
  const hair = look.hair;
  const head = new THREE.Group();
  head.position.y = 1.56;
  body.add(head);
  const face = ball(0.43, skin, 0, 0, 0, 0.55);
  face.scale.set(1, 0.95, 0.96);
  head.add(face);
  head.add(ball(0.09, skin, -0.42, -0.04, 0));
  head.add(ball(0.09, skin, 0.42, -0.04, 0));
  const eyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = ball(0.058, "#33222e", 0.155 * side, 0.01, 0.4, 0.3);
    eye.scale.set(1, 1.55, 0.6);
    head.add(eye);
    eyes.push(eye);
    head.add(ball(0.02, "#ffffff", 0.17 * side, 0.045, 0.445, 0.2));
    const blush = ball(0.085, "#ff9eb5", 0.26 * side, -0.12, 0.345, 0.8);
    blush.scale.set(male ? 0.7 : 1.25, male ? 0.4 : 0.62, 0.4);
    head.add(blush);
    if (male) { // 굵은 눈썹
      const brow = box(0.15, 0.035, 0.03, hair, 0.155 * side, 0.14, 0.415, 0.6);
      brow.rotation.z = -0.1 * side;
      head.add(brow);
    }
  }
  const mouth = mesh(new THREE.TorusGeometry(0.065, 0.02, 8, 16, Math.PI), mat("#b83a5c", 0.5), 0, -0.1, 0.415, false);
  mouth.rotation.z = Math.PI;
  head.add(mouth);
  head.add(ball(0.032, "#f0b79a", 0, -0.05, 0.43, 0.6));

  // hair
  const cap = mesh(new THREE.SphereGeometry(0.465, 28, 20, 0, Math.PI * 2, 0, Math.PI * (male ? 0.52 : 0.62)),
    mat(hair, 0.55), 0, 0.06, -0.045);
  cap.rotation.x = male ? -0.12 : -0.3;
  head.add(cap);
  if (male && kind !== "player") {
    // 남자 헤어 4종: 0 댄디컷 1 투블럭 2 리젠트 3 쉼표펌
    if (look.style === 0) {
      const bangs = ball(0.36, hair, 0, 0.29, 0.25, 0.55);
      bangs.scale.set(1.08, 0.56, 0.72);
      head.add(bangs);
    } else if (look.style === 1) {
      const top = ball(0.38, hair, 0, 0.4, 0.02, 0.55);
      top.scale.set(0.98, 0.62, 1.0);
      head.add(top);
      for (const side of [-1, 1]) head.add(capsule(0.085, 0.1, hair, 0.43 * side, 0.02, 0.05, 0.6)); // 짧은 옆머리
    } else if (look.style === 2) {
      const swept = ball(0.38, hair, 0, 0.42, -0.02, 0.55);
      swept.scale.set(1.0, 0.56, 1.06);
      head.add(swept);
      const quiff = ball(0.3, hair, 0, 0.46, 0.26, 0.55);
      quiff.scale.set(0.92, 0.5, 0.62);
      head.add(quiff);
    } else {
      for (let i = -1; i <= 1; i++) { // 웨이브 앞머리
        const wave = ball(0.2, hair, i * 0.23, 0.32 + (i === 0 ? 0.05 : 0), 0.3, 0.55);
        wave.scale.set(1.05, 0.72, 0.8);
        head.add(wave);
      }
      for (const side of [-1, 1]) head.add(ball(0.17, hair, 0.42 * side, 0.14, 0.08, 0.55)); // 옆 볼륨
    }
    head.add(ball(0.035, "#ffd166", -0.44, -0.13, 0.02, 0.3)); // 귀걸이 포인트
  } else if (!male) {
    const bangs = ball(0.36, hair, 0, 0.3, 0.24, 0.55);
    bangs.scale.set(1.08, 0.62, 0.72);
    head.add(bangs);
  } else {
    const bangs = ball(0.36, hair, 0, 0.34, 0.2, 0.55); // 대표님 단정한 앞머리
    bangs.scale.set(1.05, 0.5, 0.7);
    head.add(bangs);
  }
  if (!male) {
    for (const side of [-1, 1]) {
      const lock = capsule(0.11, 0.3, hair, 0.42 * side, -0.18, 0.08, 0.55);
      head.add(lock);
    }
    if (look.style === 0) { // 긴머리
      const back = capsule(0.36, 0.62, hair, 0, -0.42, -0.3, 0.55);
      back.scale.set(1.05, 1, 0.55);
      head.add(back);
    } else if (look.style === 1) { // 단발
      const bob = mesh(new THREE.SphereGeometry(0.48, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.78), mat(hair, 0.55), 0, 0.03, -0.07);
      bob.rotation.x = -0.22;
      head.add(bob);
    } else if (look.style === 2) { // 포니테일
      const pony = capsule(0.15, 0.55, hair, 0.34, -0.12, -0.34, 0.55);
      pony.rotation.z = 0.35; pony.rotation.x = -0.25;
      head.add(pony);
      head.add(ball(0.09, "#ff5a76", 0.27, 0.34, -0.26, 0.5));
    } else { // 양갈래
      for (const side of [-1, 1]) {
        const tail = capsule(0.14, 0.5, hair, 0.52 * side, -0.3, -0.05, 0.55);
        tail.rotation.z = 0.28 * side;
        head.add(tail);
        head.add(ball(0.085, "#ff5a76", 0.44 * side, 0.12, 0.02, 0.5));
      }
    }
    const pin = mesh(new THREE.OctahedronGeometry(0.07), mat("#ffd166", 0.3, 0.4), 0.3, 0.3, 0.34, false);
    head.add(pin);
  } else if (kind === "player") {
    // 대표 안경
    for (const side of [-1, 1]) {
      const ring = mesh(new THREE.TorusGeometry(0.115, 0.018, 8, 24), mat("#2b2430", 0.35), 0.155 * side, 0.01, 0.43, false);
      head.add(ring);
    }
    head.add(box(0.09, 0.025, 0.025, "#2b2430", 0, 0.03, 0.44, 0.35));
  }

  // 액세서리 (꾸미기에서 착용 시 표시)
  const accessories: Record<string, THREE.Group> = {};
  {
    const ribbon = new THREE.Group();
    for (const side of [-1, 1]) {
      const loop = ball(0.17, "#ff5a76", 0.19 * side, 0, 0, 0.5);
      loop.scale.set(1.35, 0.75, 0.55); loop.rotation.z = 0.45 * side;
      ribbon.add(loop);
    }
    ribbon.add(ball(0.09, "#ffd166", 0, 0, 0.04, 0.4));
    ribbon.position.set(0.16, 0.5, 0.14);
    accessories.ribbon = ribbon;
    const starPin = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      starPin.add(mesh(new THREE.OctahedronGeometry(0.085 - i * 0.015), mat("#ffd166", 0.3, 0.55), i * 0.15, -i * 0.1, 0, false));
    }
    starPin.position.set(0.3, 0.34, 0.34);
    accessories.star = starPin;
    const headset = new THREE.Group();
    const band = mesh(new THREE.TorusGeometry(0.46, 0.035, 8, 28, Math.PI), mat("#2b2430", 0.4), 0, 0.04, 0, false);
    headset.add(band);
    headset.add(ball(0.11, "#2b2430", -0.45, 0, 0, 0.4));
    const boom = cyl(0.022, 0.022, 0.42, "#2b2430", -0.32, -0.14, 0.2, 0.4);
    boom.rotation.z = 1.05; boom.rotation.x = -0.5;
    headset.add(boom);
    headset.add(ball(0.06, "#ff5a76", -0.14, -0.2, 0.38, 0.4));
    accessories.headset = headset;
    const flower = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      flower.add(ball(0.085, i % 2 ? "#ff9eb5" : "#ffd9e3", Math.cos(a) * 0.34, Math.sin(a) * 0.1 + 0.34, Math.sin(a) * 0.3 + 0.08, 0.6));
    }
    accessories.flower = flower;
    const glasses = new THREE.Group();
    for (const side of [-1, 1]) {
      const lens = mesh(new THREE.TorusGeometry(0.13, 0.032, 8, 24), mat("#e5484d", 0.35), 0.16 * side, 0.01, 0.43, false);
      lens.scale.y = 0.9;
      glasses.add(lens);
    }
    glasses.add(box(0.1, 0.035, 0.03, "#e5484d", 0, 0.04, 0.44, 0.35));
    accessories.glasses = glasses;
    const crown = new THREE.Group();
    crown.add(cyl(0.27, 0.31, 0.2, "#d9a514", 0, 0, 0, 0.3));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      crown.add(mesh(new THREE.OctahedronGeometry(0.075), mat("#ffd166", 0.25, 0.45), Math.cos(a) * 0.26, 0.16, Math.sin(a) * 0.26, false));
    }
    crown.position.set(0, 0.52, 0);
    crown.rotation.z = 0.1;
    accessories.crown = crown;
    for (const group of Object.values(accessories)) {
      group.visible = false;
      head.add(group);
    }
  }

  if (label) {
    const sp = labelSprite(label, labelAccent ?? "#ff5a76", kind === "player" ? 0.92 : 1);
    sp.position.y = 2.32;
    root.add(sp);
  }
  if (kind === "player") root.scale.setScalar(1.06);
  const scaleMul = male && kind === "idol" ? 1.05 : 1;

  const pose: Record<string, number> = {};
  for (const k of POSE_KEYS) pose[k] = 0;
  pose.squash = 1;
  return {
    root, body, torso, head,
    shL: armL.sh, shR: armR.sh, elL: armL.el, elR: armR.el,
    legL, legR, eyes, mic, flyer, wand, accessories,
    pose, scaleMul, facing: 0, phase: Math.random() * Math.PI * 2, spawnAt: performance.now(),
  };
}

// ---------- pose / animation ----------
type Pose = Record<(typeof POSE_KEYS)[number], number>;
function basePose(): Pose {
  return { by: 0, bx: 0, bz: 0, tx: 0, tz: 0, ty: 0, hx: 0, hz: 0, hy: 0, slx: 0, slz: -0.16, el: -0.15, srx: 0, srz: 0.16, er: -0.15, llx: 0, llz: -0.05, lrx: 0, lrz: 0.05, squash: 1 };
}
const BEAT = 2.2; // 132 BPM
// 안무 8종 — 패턴마다 4박(≈1.8초)씩, 컨셉별 순서(choreo)로 순환한다. 군무는 같은 t를 써서 동기화된다.
export const DANCE_PATTERNS = [
  "웨이브 팔", "점프 포인트", "바디 웨이브", "하트·볼포인트",
  "롤링 웨이브", "연속 턴", "스타 점프", "핑거 포인트",
] as const;
function dancePose(t: number, choreo: number[] = [0, 1, 2, 3, 4, 5, 6, 7]): { pose: Pose; spin: number } {
  const p = basePose();
  const beat = t * BEAT;
  const seq = choreo.length > 0 ? choreo : [0];
  const pattern = seq[Math.floor(beat / 4) % seq.length] ?? 0;
  const b = beat % 4;
  const s = Math.sin(beat * Math.PI); // 2박 주기
  const bounce = Math.abs(Math.sin(beat * Math.PI));
  let spin = 0;
  if (pattern === 0) {
    // 웨이브 팔 + 힙 스웨이 + 사이드 스텝
    p.by = bounce * 0.13;
    p.bz = s * 0.13; p.tz = s * 0.16; p.hz = -s * 0.14;
    p.slz = -2.5 + s * 0.55; p.srz = 2.5 + s * 0.55;
    p.slx = -0.3; p.srx = -0.3;
    p.el = -0.5 - Math.max(0, s) * 0.7; p.er = -0.5 - Math.max(0, -s) * 0.7;
    p.llz = -0.16 - Math.max(0, s) * 0.22; p.lrz = 0.16 + Math.max(0, -s) * 0.22;
    p.llx = Math.max(0, -s) * 0.35; p.lrx = Math.max(0, s) * 0.35;
    p.squash = 1 - bounce * 0.05;
  } else if (pattern === 1) {
    // 점프 + 포인트 + 마지막 박 턴
    const jumpPhase = beat % 1;
    const jump = Math.sin(jumpPhase * Math.PI);
    p.by = jump * 0.3;
    const side = Math.floor(beat) % 2 === 0 ? 1 : -1;
    p.srz = side > 0 ? 2.95 : 0.5; p.slz = side > 0 ? -0.5 : -2.95;
    p.srx = -0.25; p.slx = -0.25;
    p.er = side > 0 ? -0.1 : -0.9; p.el = side > 0 ? -0.9 : -0.1;
    p.llx = -jump * 0.55; p.lrx = jump * 0.4;
    p.tx = -0.1 + jump * 0.12; p.hx = -0.14;
    p.squash = 1 + jump * 0.06 - (jumpPhase < 0.15 ? 0.08 : 0);
    if (b >= 3) {
      const k = (b - 3) / 1;
      spin = (k * k * (3 - 2 * k)) * Math.PI * 2;
      p.slz = -1.5; p.srz = 1.5; p.el = -0.4; p.er = -0.4;
    }
  } else if (pattern === 2) {
    // 바디 웨이브 + 팔 스윕
    const w = Math.sin(beat * Math.PI * 0.5);
    p.by = 0.05 + bounce * 0.07;
    p.tx = 0.22 + w * 0.3; p.tz = w * 0.2; p.ty = w * 0.35;
    p.hx = -0.1 - w * 0.18; p.hz = w * 0.2; p.hy = -w * 0.3;
    p.slx = -1.5 + w * 0.5; p.srx = -1.5 + w * 0.5;
    p.slz = -0.7 - w * 0.5; p.srz = 0.7 - w * 0.5;
    p.el = -0.35; p.er = -0.35;
    p.llx = 0.3 + bounce * 0.2; p.lrx = 0.3 + bounce * 0.2;
    p.llz = -0.2; p.lrz = 0.2;
    p.squash = 0.94 + bounce * 0.05;
  } else if (pattern === 3) {
    // 하트 포즈 + 볼 포인트 + 킥
    p.by = bounce * 0.16;
    p.hz = s * 0.22; p.tz = -s * 0.1;
    if (b < 2) {
      p.slz = -2.75; p.srz = 2.75; p.el = -1.15; p.er = -1.15; // 머리 위 하트
      p.slx = -0.35; p.srx = -0.35; p.hx = -0.08;
    } else {
      const side = Math.floor(beat) % 2 === 0 ? 1 : -1;
      p.srx = side > 0 ? -0.7 : -0.15; p.srz = side > 0 ? 0.55 : 1.1;
      p.slx = side > 0 ? -0.15 : -0.7; p.slz = side > 0 ? -1.1 : -0.55;
      p.er = side > 0 ? -2.15 : -0.5; p.el = side > 0 ? -0.5 : -2.15; // 볼 콕
      p.hz = side * 0.26;
    }
    p.llx = Math.max(0, s) * -0.75; p.lrx = Math.max(0, -s) * -0.75; // 킥
    p.llz = -0.12; p.lrz = 0.12;
    p.squash = 1 - bounce * 0.04;
  } else if (pattern === 4) {
    // 롤링 웨이브: 팔 물결이 왼→오른쪽으로 흘러가고 몸통·머리가 따라 롤링
    const w = beat * Math.PI; // 2박 주기
    const waveL = Math.sin(w);
    const waveR = Math.sin(w - Math.PI * 0.55);
    p.by = 0.06 + bounce * 0.08;
    p.bz = Math.sin(w - 0.6) * 0.14;
    p.tz = Math.sin(w - 0.9) * 0.22; p.tx = 0.1 + Math.cos(w) * 0.14; p.ty = Math.sin(w) * 0.3;
    p.hz = Math.sin(w - 1.3) * 0.26; p.hy = Math.sin(w - 0.4) * 0.35;
    p.slz = -1.65 + waveL * 0.85; p.srz = 1.65 - waveR * 0.85;
    p.slx = -0.55 + Math.cos(w) * 0.4; p.srx = -0.55 + Math.cos(w - Math.PI * 0.55) * 0.4;
    p.el = -0.45 - Math.max(0, Math.cos(w)) * 0.85;
    p.er = -0.45 - Math.max(0, Math.cos(w - Math.PI * 0.55)) * 0.85;
    p.llz = -0.18 - Math.max(0, s) * 0.16; p.lrz = 0.18 + Math.max(0, -s) * 0.16;
    p.llx = Math.max(0, -s) * 0.3; p.lrx = Math.max(0, s) * 0.3;
    p.squash = 0.95 + bounce * 0.05;
  } else if (pattern === 5) {
    // 연속 턴: 4박 동안 두 바퀴 회전, 팔은 벌렸다 모으고 마지막 박에 포즈로 착지
    const k = clamp(b / 3.2, 0, 1);
    const eased = k * k * (3 - 2 * k);
    spin = eased * Math.PI * 4;
    const tuck = Math.sin(k * Math.PI); // 회전 중 팔 모으기
    p.by = Math.sin(k * Math.PI) * 0.16 + (b >= 3.2 ? Math.abs(Math.sin((b - 3.2) * Math.PI * 1.25)) * 0.1 : 0);
    p.slz = -2.35 + tuck * 1.15; p.srz = 2.35 - tuck * 1.15;
    p.slx = -0.3; p.srx = -0.3;
    p.el = -0.35 - tuck * 0.5; p.er = -0.35 - tuck * 0.5;
    p.llx = -0.45 * tuck; p.lrx = 0.3 * tuck; // 다리 크로스
    p.llz = -0.1; p.lrz = 0.22;
    p.tx = -0.08; p.hx = -0.12; p.hz = Math.sin(k * Math.PI * 2) * 0.12;
    if (b >= 3.2) { // 마무리 포인트 포즈
      p.srz = 2.9; p.er = -0.1; p.slz = -0.7; p.el = -1.5; p.hz = 0.24;
    }
    p.squash = 1 + Math.sin(k * Math.PI) * 0.04;
  } else if (pattern === 6) {
    // 스타 점프: 매 박 하이점프 + 팔다리 활짝, 착지 스쿼트
    const jumpPhase = beat % 1;
    const jump = Math.sin(jumpPhase * Math.PI);
    const star = Math.pow(jump, 1.4);
    p.by = jump * 0.42;
    p.slz = -0.35 - star * 2.35; p.srz = 0.35 + star * 2.35; // V자 팔
    p.slx = -0.2; p.srx = -0.2;
    p.el = -0.15; p.er = -0.15;
    p.llz = -0.08 - star * 0.55; p.lrz = 0.08 + star * 0.55; // 다리 벌리기
    p.llx = -star * 0.25; p.lrx = -star * 0.25;
    p.tx = -0.12 + jump * 0.1; p.hx = -0.18;
    p.bz = Math.sin(beat * Math.PI) * 0.06;
    p.squash = jumpPhase < 0.14 ? 0.88 : 1 + jump * 0.07; // 착지 눌림
  } else {
    // 핑거 포인트: 총쏘기 포인트를 좌우 번갈아 + 어깨 팝, 마지막 박 큰 하트 마무리
    const side = Math.floor(beat) % 2 === 0 ? 1 : -1;
    const pop = Math.abs(Math.sin(beat * Math.PI * 2)); // 반박 어깨 팝
    p.by = bounce * 0.12;
    if (b < 3) {
      // 한 손은 앞으로 쭉 포인트, 반대 손은 허리
      p.srx = side > 0 ? -1.55 : -0.2; p.srz = side > 0 ? 0.12 : 0.95;
      p.er = side > 0 ? -0.05 : -1.65;
      p.slx = side > 0 ? -0.2 : -1.55; p.slz = side > 0 ? -0.95 : -0.12;
      p.el = side > 0 ? -1.65 : -0.05;
      p.ty = side * 0.38; p.hy = side * 0.3; p.hz = side * 0.16;
      p.tz = pop * 0.1 * side;
      p.llx = side > 0 ? 0.32 : -0.2; p.lrx = side > 0 ? -0.2 : 0.32; // 스텝 터치
      p.llz = -0.16; p.lrz = 0.16;
    } else {
      // 큰 하트 마무리 + 윙크 고개 기울이기
      p.slz = -2.85; p.srz = 2.85; p.el = -1.25; p.er = -1.25;
      p.slx = -0.4; p.srx = -0.4;
      p.hz = 0.3; p.hx = -0.1; p.ty = 0;
      p.by = 0.14 + bounce * 0.1;
      p.llz = -0.2; p.lrz = 0.2;
    }
    p.squash = 1 - bounce * 0.045;
  }
  return { pose: p, spin };
}
function activityPose(activity: Activity, t: number, phase: number, choreo?: number[]): { pose: Pose; spin: number } {
  const p = basePose();
  const s = Math.sin(t * 2 + phase);
  switch (activity) {
    case "dance":
      return dancePose(t + phase * 0.02, choreo);
    case "walk": {
      const w = Math.sin(t * 11 + phase);
      p.by = Math.abs(Math.cos(t * 11 + phase)) * 0.07;
      p.llx = w * 0.75; p.lrx = -w * 0.75;
      p.slx = -w * 0.65; p.srx = w * 0.65;
      p.el = -0.35; p.er = -0.35;
      p.tx = 0.1; p.bz = w * 0.05; p.hz = -w * 0.04;
      p.squash = 1 - Math.abs(w) * 0.03;
      break;
    }
    case "vocal": {
      const sway = Math.sin(t * 1.8 + phase);
      p.by = Math.abs(Math.sin(t * 1.8 + phase)) * 0.045;
      p.bz = sway * 0.07; p.tz = sway * 0.09; p.hz = -sway * 0.1; p.hx = -0.12 + Math.sin(t * 3.6 + phase) * 0.05;
      p.srx = -0.85; p.srz = 0.35; p.er = -1.95; // 마이크를 입에
      p.slx = -0.5 + sway * 0.35; p.slz = -0.85; p.el = -0.4; // 감성 손짓
      p.llz = -0.1; p.lrz = 0.1;
      break;
    }
    case "charm": {
      const sway = Math.sin(t * 2.4 + phase);
      p.by = Math.abs(Math.sin(t * 2.4 + phase)) * 0.06;
      p.bz = sway * 0.1; p.hz = 0.24 + sway * 0.08; p.hy = sway * 0.25;
      p.srx = -0.55; p.srz = 0.5; p.er = -2.2; // 볼에 손
      p.slx = 0.25; p.slz = -0.95; p.el = -1.5; // 허리에 손
      p.llx = -0.18; p.lrx = 0.28; p.llz = -0.14; p.lrz = 0.14;
      break;
    }
    case "rest": {
      const breath = Math.sin(t * 1.4 + phase);
      p.by = -0.3 + breath * 0.012;
      p.tx = 0.16 + breath * 0.03; p.hx = 0.34 + Math.sin(t * 0.9 + phase) * 0.09; p.hz = 0.14;
      p.slx = -0.25; p.srx = -0.25; p.slz = -0.3; p.srz = 0.3; p.el = -0.55; p.er = -0.55;
      p.llx = -1.35; p.lrx = -1.35; p.llz = -0.12; p.lrz = 0.12;
      p.squash = 1 + breath * 0.015;
      break;
    }
    case "sleep": {
      // 침대에 누운 자세: 몸통을 뒤로 눕히고(bx≈-90°) 배 위에 손을 모은 채 숨쉬기
      const breath = Math.sin(t * 1.15 + phase);
      p.bx = -1.48;
      p.by = 0.03 + breath * 0.012;
      p.hz = 0.16 + Math.sin(t * 0.5 + phase) * 0.05; // 고개 살짝 기울임
      p.hx = 0.08;
      p.slx = -0.55; p.srx = -0.55; p.slz = -0.34; p.srz = 0.34; p.el = -1.05; p.er = -1.05;
      p.llx = 0.04; p.lrx = -0.03; p.llz = -0.07; p.lrz = 0.07;
      p.squash = 1 + breath * 0.02;
      break;
    }
    case "promo": {
      const wave = Math.sin(t * 7 + phase);
      p.by = Math.abs(Math.sin(t * BEAT * Math.PI + phase)) * 0.11;
      p.srz = 2.7 + wave * 0.45; p.er = -0.25 + wave * 0.3; // 손 흔들기
      p.slx = -1.25; p.slz = -0.25; p.el = -0.15; // 전단지 내밀기
      p.hz = Math.sin(t * 3.5 + phase) * 0.14; p.bz = Math.sin(t * 3.5 + phase) * 0.08;
      p.llz = -0.14; p.lrz = 0.14;
      break;
    }
    case "talk": {
      const g = Math.sin(t * 3.2 + phase);
      p.by = Math.abs(Math.sin(t * 3.2 + phase)) * 0.03;
      p.srx = -0.75 + g * 0.3; p.er = -0.7 - g * 0.3;
      p.slx = -0.35 - g * 0.25; p.el = -0.8;
      p.hx = g * 0.07; p.hz = Math.sin(t * 1.6 + phase) * 0.1;
      break;
    }
    case "celebrate": {
      const jump = Math.abs(Math.sin(t * 4.4 + phase));
      p.by = jump * 0.26;
      p.slz = -2.6; p.srz = 2.6; p.el = -0.3; p.er = -0.3;
      p.llx = -jump * 0.5; p.lrx = jump * 0.35;
      p.hx = -0.16; p.squash = 1 + jump * 0.05;
      break;
    }
    default: { // idle
      p.by = Math.sin(t * 1.8 + phase) * 0.018;
      p.slx = s * 0.06; p.srx = -s * 0.06;
      p.hy = Math.sin(t * 0.55 + phase) * 0.35;
      p.hz = Math.sin(t * 0.8 + phase) * 0.05;
      p.squash = 1 + Math.sin(t * 1.8 + phase) * 0.012;
    }
  }
  return { pose: p, spin: 0 };
}
function applyPose(rig: Rig, target: Pose, dt: number) {
  for (const k of POSE_KEYS) {
    rig.pose[k] = damp(rig.pose[k] ?? 0, target[k], k === "by" ? 26 : 15, dt);
  }
  const p = rig.pose;
  rig.body.position.y = p.by ?? 0;
  rig.body.rotation.set(p.bx ?? 0, 0, p.bz ?? 0);
  rig.body.scale.set(2 - (p.squash ?? 1), p.squash ?? 1, 2 - (p.squash ?? 1));
  rig.torso.rotation.set(p.tx ?? 0, p.ty ?? 0, p.tz ?? 0);
  rig.head.rotation.set(p.hx ?? 0, p.hy ?? 0, p.hz ?? 0);
  rig.shL.rotation.set(p.slx ?? 0, 0, p.slz ?? 0);
  rig.shR.rotation.set(p.srx ?? 0, 0, p.srz ?? 0);
  rig.elL.rotation.x = p.el ?? 0;
  rig.elR.rotation.x = p.er ?? 0;
  rig.legL.rotation.set(p.llx ?? 0, 0, p.llz ?? 0);
  rig.legR.rotation.set(p.lrx ?? 0, 0, p.lrz ?? 0);
}

// ---------- world layout ----------
interface Spot { x: number; z: number; y: number; face: number; activity: Activity }
const SCOUT_POS = { x: -13.5, z: 4.1 };
const DESK_POS = { x: 16, z: -11.6 };
const MIRROR_POS = { x: -13.7, z: -13.6 };
const STAGE_POS = { x: 0, z: -6.4 };

// 숙소 침대 6자리 (최대 멤버 수): 서쪽 벽 3개는 머리 서쪽, 동쪽 벽 3개는 머리 동쪽.
// root는 발 위치, 누우면 머리가 face 방향 반대로 약 1.56만큼 간다.
// 입구에서 가까운 침대부터 배정한다 (숙소 앞에 서면 자는 멤버가 바로 보이게).
// y는 이불 윗면(0.68)보다 살짝 위라 누운 몸이 이불에 묻히지 않는다.
const SLEEP_SPOTS: Spot[] = [
  { x: 23.65, z: -0.5, y: 0.78, face: Math.PI / 2, activity: "sleep" },
  { x: 26.45, z: -0.5, y: 0.78, face: -Math.PI / 2, activity: "sleep" },
  { x: 23.65, z: -2.2, y: 0.78, face: Math.PI / 2, activity: "sleep" },
  { x: 26.45, z: -2.2, y: 0.78, face: -Math.PI / 2, activity: "sleep" },
  { x: 23.65, z: -3.9, y: 0.78, face: Math.PI / 2, activity: "sleep" },
  { x: 26.45, z: -3.9, y: 0.78, face: -Math.PI / 2, activity: "sleep" },
];

function memberSpot(m: WorldMember, idxAmong: number, total: number, performing: boolean, order: number, night: boolean): Spot {
  if (performing) {
    // 공연 중에는 밤이어도 무대를 마친 뒤 숙소로 간다
    const spread = (order - (total - 1) / 2) * 2.0;
    const front = order === Math.floor(total / 2);
    return { x: spread, z: front ? -10.6 : -12.1, y: 0.45, face: 0, activity: "dance" };
  }
  if (night) return SLEEP_SPOTS[order % SLEEP_SPOTS.length]!;
  switch (m.schedule) {
    case "dance": return { x: -17.8 + idxAmong * 2.1, z: -10.2, y: 0, face: 0, activity: "dance" };
    case "vocal": return { x: -18.6 + idxAmong * 1.9, z: -13.2, y: 0, face: 0, activity: "vocal" };
    case "charm": return { x: -8.7, z: -13.4 + idxAmong * 1.9, y: 0, face: 0.6, activity: "charm" };
    case "rest": return idxAmong < 4
      ? { x: 14.6 + idxAmong * 1.45, z: -6.15, y: 0, face: 0, activity: "rest" }
      : { x: 19.2, z: -10.5, y: 0, face: -0.5, activity: "rest" };
    case "promo": return { x: 10.5 + idxAmong * 2.0, z: 4.7, y: 0, face: 0, activity: "promo" };
  }
}

interface Collider { x1: number; z1: number; x2: number; z2: number }
interface CircleCollider { x: number; z: number; r: number }

export function World3D(props: WorldProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#ffd9e6");
    scene.fog = new THREE.Fog("#ffd9e6", 55, 110);
    const camera = new THREE.PerspectiveCamera(48, 0.6, 0.1, 220);

    const hemi = new THREE.HemisphereLight("#fff4e0", "#c9a8c8", 0.95);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight("#ffe3c2", 1.9);
    sun.position.set(16, 26, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    scene.add(sun.target);
    scene.add(new THREE.AmbientLight("#ffffff", 0.22));

    const colliders: Collider[] = [];
    const circles: CircleCollider[] = [];
    const addBox = (parent: THREE.Object3D, m: THREE.Mesh, collide = false) => {
      parent.add(m);
      if (collide) {
        const p = m.position;
        const geo = m.geometry as THREE.BoxGeometry;
        const params = (geo as unknown as { parameters?: { width: number; depth: number } }).parameters;
        const w = params?.width ?? 1;
        const d = params?.depth ?? 1;
        colliders.push({ x1: p.x - w / 2, z1: p.z - d / 2, x2: p.x + w / 2, z2: p.z + d / 2 });
      }
      return m;
    };
    const world = new THREE.Group();
    scene.add(world);
    const animated: { obj: THREE.Object3D; fn: (t: number) => void }[] = [];
    let dormLight: THREE.PointLight | null = null; // 밤 숙소 취침 조명

    // ---- 건물 가림 반투명화 ----
    // 카메라와 캐릭터(플레이어/멤버/후보/NPC) 사이에 낀 건물·벽만 부드럽게 반투명해져
    // 건물 뒤에서도 캐릭터 위치를 알 수 있다. 재질은 건물마다 복제해 따로 페이드한다.
    interface Occluder { mats: THREE.MeshStandardMaterial[]; box: OccluderBox; opacity: number }
    const occluders: Occluder[] = [];
    const occluderMeshes = new Set<THREE.Mesh>();
    const registerOccluder = (objects: THREE.Object3D[], box: OccluderBox) => {
      const mats: THREE.MeshStandardMaterial[] = [];
      for (const obj of objects) {
        obj.traverse((o) => {
          if (o instanceof THREE.Mesh && !occluderMeshes.has(o)) {
            occluderMeshes.add(o);
            const cloned = (o.material as THREE.MeshStandardMaterial).clone();
            cloned.transparent = true;
            o.material = cloned;
            o.renderOrder = 3;
            mats.push(cloned);
          }
        });
      }
      if (mats.length > 0) occluders.push({ mats, box, opacity: 1 });
    };

    // ---- floors ----
    const tileTex = canvasTexture(256, 256, (g) => {
      g.fillStyle = "#f7e3d3"; g.fillRect(0, 0, 256, 256);
      g.fillStyle = "#f3d7c2";
      g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
      g.strokeStyle = "#e3c3ab"; g.lineWidth = 4;
      g.strokeRect(0, 0, 256, 256); g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
    });
    tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(38, 22);
    const ground = mesh(new THREE.PlaneGeometry(106, 62), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.9 }), 0, 0, 7, false, true);
    ground.rotation.x = -Math.PI / 2;
    world.add(ground);
    const floorPlane = (w: number, d: number, x: number, z: number, y: number, material: THREE.Material) => {
      const f = mesh(new THREE.PlaneGeometry(w, d), material, x, y, z, false, true);
      f.rotation.x = -Math.PI / 2;
      world.add(f);
      return f;
    };
    const woodTex = canvasTexture(256, 256, (g) => {
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? "#d9a06b" : "#e2ac76";
        g.fillRect(0, i * 43, 256, 43);
        g.fillStyle = "rgba(150,95,50,0.35)";
        g.fillRect(0, i * 43, 256, 3);
      }
    });
    woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
    woodTex.repeat.set(4, 3);
    floorPlane(13.5, 10.5, -13.75, -10.25, 0.02, new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.75 })); // 연습실
    floorPlane(13.5, 10.5, 13.75, -10.25, 0.02, mat("#bfe3d8", 0.95)); // 사무실 카펫
    floorPlane(102, 3.4, 0, 4.6, 0.03, mat("#e8d8c8", 0.95)); // 인도
    floorPlane(102, 6, 0, 9.3, 0.025, mat("#5c5a6e", 0.95)); // 도로
    floorPlane(102, 3.4, 0, 14.2, 0.03, mat("#e8d8c8", 0.95)); // 건너편 인도
    for (let i = -21; i <= 21; i++) { // 차선
      if (Math.abs(i) < 2) continue;
      floorPlane(1.4, 0.22, i * 2.3, 9.3, 0.04, mat("#ffd166", 0.8));
    }
    for (let i = 0; i < 6; i++) floorPlane(3.4, 0.55, 0, 6.9 + i * 0.95, 0.04, mat("#ffffff", 0.85)); // 횡단보도

    // ---- walls (연습실/사무실) ----
    const wallGroups: Record<string, THREE.Mesh[]> = { practice: [], office: [], dorm: [] };
    const decorObjects: Record<string, THREE.Object3D> = {};
    const festivalLanternMats: THREE.MeshStandardMaterial[] = [];
    const wall = (w: number, d: number, x: number, z: number, color: string, h = 3.1) => {
      const m = addBox(world, box(w, h, d, color, x, h / 2, z, 0.9), true);
      m.material = (m.material as THREE.MeshStandardMaterial).clone();
      if (color === "#e6dcff") wallGroups.practice!.push(m);
      else if (color === "#d8f0e6") wallGroups.office!.push(m);
      else if (color === "#fef3c7") wallGroups.dorm!.push(m);
      registerOccluder([m], { x1: x - w / 2, z1: z - d / 2, x2: x + w / 2, z2: z + d / 2, y1: 0, y2: h });
      return m;
    };
    // 연습실 (서북)
    wall(13.9, 0.4, -13.75, -15.6, "#e6dcff");
    wall(0.4, 10.9, -20.7, -10.25, "#e6dcff");
    wall(0.4, 6.2, -6.8, -12.5, "#e6dcff");
    wall(7.4, 0.4, -17, -5.0, "#e6dcff");
    wall(3.2, 0.4, -8.4, -5.0, "#e6dcff");
    // 사무실 (동북)
    wall(13.9, 0.4, 13.75, -15.6, "#d8f0e6");
    wall(0.4, 10.9, 20.7, -10.25, "#d8f0e6");
    wall(0.4, 6.2, 6.8, -12.5, "#d8f0e6");
    wall(7.4, 0.4, 17, -5.0, "#d8f0e6");
    wall(3.2, 0.4, 8.4, -5.0, "#d8f0e6");
    // 지붕 테두리(실내는 위에서 보이게 테두리 빔만) + 간판
    const roofTrim = (x: number, color: string) => {
      const trims: [THREE.Mesh, OccluderBox][] = [
        [box(14.3, 0.32, 0.55, color, x, 3.22, -15.6, 0.8), { x1: x - 7.15, z1: -15.88, x2: x + 7.15, z2: -15.32, y1: 3.06, y2: 3.38 }],
        [box(14.3, 0.32, 0.55, color, x, 3.22, -4.95, 0.8), { x1: x - 7.15, z1: -5.23, x2: x + 7.15, z2: -4.67, y1: 3.06, y2: 3.38 }],
        [box(0.55, 0.32, 11.2, color, x - 6.95, 3.22, -10.25, 0.8), { x1: x - 7.23, z1: -15.85, x2: x - 6.67, z2: -4.65, y1: 3.06, y2: 3.38 }],
        [box(0.55, 0.32, 11.2, color, x + 6.95, 3.22, -10.25, 0.8), { x1: x + 6.67, z1: -15.85, x2: x + 7.23, z2: -4.65, y1: 3.06, y2: 3.38 }],
      ];
      for (const [m, b] of trims) { world.add(m); registerOccluder([m], b); }
    };
    roofTrim(-13.75, "#b9a5f2");
    roofTrim(13.75, "#7fc9ae");
    const sign1 = signPlane("연습실", 3.6, 1.0, "#7c5cff");
    sign1.position.set(-11.5, 2.75, -4.72);
    world.add(sign1);
    registerOccluder([sign1], { x1: -13.3, z1: -4.85, x2: -9.7, z2: -4.6, y1: 2.25, y2: 3.25 });
    // 사무실 간판은 건물 단계별로 토글된다 (아래 buildingGroups 구간)
    // 창문
    const windowPane = (x: number, z: number, ry: number) => {
      const p = mesh(new THREE.PlaneGeometry(2.2, 1.5),
        new THREE.MeshStandardMaterial({ color: "#bfe8ff", roughness: 0.15, metalness: 0.35, emissive: "#9fd4ff", emissiveIntensity: 0.25 }),
        x, 1.85, z, false);
      p.rotation.y = ry;
      world.add(p);
    };
    windowPane(-17, -15.38, 0); windowPane(-10.5, -15.38, 0);
    windowPane(10.5, -15.38, 0); windowPane(17, -15.38, 0);
    // 창문·거울·보드도 벽과 함께 가림 반투명 대상 (벽만 비치고 창이 남는 케이스 방지)
    registerOccluder(world.children.filter((o) => o instanceof THREE.Mesh && Math.abs(o.position.z + 15.38) < 0.01),
      { x1: -20.7, z1: -15.8, x2: 20.7, z2: -15.1, y1: 0, y2: 3.1 });

    // ---- 연습실 내부: 거울, 스피커, 마이크 스탠드, 매트, 화장대 ----
    const mirrorTex = canvasTexture(512, 256, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#dff4ff"); grad.addColorStop(0.5, "#a8d8f0"); grad.addColorStop(1, "#e8f8ff");
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,0.55)";
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.moveTo(60 + i * 130, h); g.lineTo(150 + i * 130, 0); g.lineTo(200 + i * 130, 0); g.lineTo(110 + i * 130, h);
        g.closePath(); g.fill();
      }
      g.fillStyle = "rgba(124,92,255,0.5)";
      g.font = "bold 44px 'Malgun Gothic', sans-serif"; g.textAlign = "center";
      g.fillText("오늘도 화이팅!", w / 2, 52);
    });
    const mirror = mesh(new THREE.PlaneGeometry(9.5, 2.3),
      new THREE.MeshStandardMaterial({ map: mirrorTex, roughness: 0.08, metalness: 0.55 }), -14.2, 1.55, -15.36, false);
    world.add(mirror);
    const mirrorFrame = box(9.9, 2.6, 0.12, "#8a7a88", -14.2, 1.55, -15.46, 0.5);
    world.add(mirrorFrame);
    registerOccluder([mirror, mirrorFrame], { x1: -19.15, z1: -15.6, x2: -9.25, z2: -15.2, y1: 0.25, y2: 2.85 });
    for (const sx of [-19.6, -7.9]) { // 스피커
      addBox(world, box(0.9, 1.7, 0.9, "#2b2430", sx, 0.85, -14.6, 0.6), true);
      const cone = cyl(0.3, 0.36, 0.12, "#ff5a76", sx, 1.15, -14.12, 0.5);
      cone.rotation.x = Math.PI / 2;
      world.add(cone);
      const cone2 = cyl(0.18, 0.22, 0.12, "#ffd166", sx, 0.55, -14.12, 0.5);
      cone2.rotation.x = Math.PI / 2;
      world.add(cone2);
    }
    for (let i = 0; i < 5; i++) { // 마이크 스탠드 (보컬 자리)
      const x = -18.6 + i * 1.9;
      world.add(cyl(0.035, 0.035, 1.35, "#2b2430", x, 0.68, -12.55, 0.4));
      world.add(cyl(0.26, 0.3, 0.06, "#2b2430", x, 0.03, -12.55, 0.4));
      const micTop = ball(0.11, "#8a7a88", x, 1.42, -12.55, 0.9);
      world.add(micTop);
    }
    const matColors = ["#ffb8c5", "#b8e3ff", "#c9f2d8", "#ffe9a8", "#e0ccff"];
    for (let i = 0; i < 5; i++) floorPlane(1.7, 2.6, -17.8 + i * 2.1, -10.2, 0.035, mat(matColors[i] ?? "#ffb8c5", 0.95));
    // 화장대 (매력관리 자리, 동쪽 벽)
    addBox(world, box(0.8, 0.95, 8.6, "#ffffff", -7.45, 0.48, -9.6, 0.6), true);
    for (let i = 0; i < 4; i++) {
      const vm = mesh(new THREE.PlaneGeometry(1.5, 1.4),
        new THREE.MeshStandardMaterial({ color: "#ffe3f0", roughness: 0.12, metalness: 0.4, emissive: "#ffc9dd", emissiveIntensity: 0.3 }),
        -6.98, 1.85, -12.6 + i * 2.0, false);
      vm.rotation.y = -Math.PI / 2;
      world.add(vm);
      for (let b = 0; b < 4; b++) {
        const bulb = ball(0.055, "#ffd166", -7.0, 1.25 + b * 0.4, -13.45 + i * 2.0, 0.3);
        (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7;
        world.add(bulb);
      }
    }

    // ---- 사무실 내부: 책상, 모니터, 소파, 화이트보드, 책장 ----
    addBox(world, box(4.6, 0.16, 1.7, "#a9714b", 16, 0.92, -13.2, 0.6), true);
    addBox(world, box(4.2, 0.85, 1.4, "#8a5a3b", 16, 0.44, -13.2, 0.7), true);
    const monitor = box(1.5, 0.95, 0.08, "#2b2430", 15.2, 1.62, -13.55, 0.35);
    world.add(monitor);
    const screenTex = canvasTexture(256, 160, (g, w, h) => {
      g.fillStyle = "#17324a"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#2bb3a3"; g.lineWidth = 5; g.beginPath();
      g.moveTo(14, 130); g.lineTo(70, 105); g.lineTo(120, 118); g.lineTo(175, 62); g.lineTo(238, 30); g.stroke();
      g.fillStyle = "#ffd166"; g.font = "bold 26px sans-serif";
      g.fillText("인지도 UP!", 16, 34);
      g.fillStyle = "#ff9eb5";
      for (let i = 0; i < 5; i++) g.fillRect(20 + i * 46, 140 - i * 16, 30, 10 + i * 16);
    });
    const screen = mesh(new THREE.PlaneGeometry(1.36, 0.82),
      new THREE.MeshStandardMaterial({ map: screenTex, emissive: "#ffffff", emissiveMap: screenTex, emissiveIntensity: 0.55 }),
      15.2, 1.62, -13.5, false);
    world.add(screen);
    world.add(box(1.1, 0.05, 0.42, "#2b2430", 15.2, 1.02, -12.85, 0.4));
    world.add(cyl(0.16, 0.2, 0.3, "#ff5a76", 17.6, 1.15, -13.3, 0.5)); // 머그
    const chair = new THREE.Group();
    chair.position.set(16, 0, -11.9);
    chair.add(box(0.95, 0.14, 0.9, "#3b4a6b", 0, 0.55, 0, 0.6));
    chair.add(box(0.95, 1.15, 0.14, "#3b4a6b", 0, 1.2, 0.45, 0.6));
    chair.add(cyl(0.07, 0.07, 0.55, "#2b2430", 0, 0.28, 0, 0.4));
    world.add(chair);
    circles.push({ x: 16, z: -11.9, r: 0.55 });
    // 소파 (휴식 자리)
    addBox(world, box(6.4, 0.5, 1.5, "#ff9eb5", 16.4, 0.28, -7.55, 0.85), true);
    addBox(world, box(6.4, 1.05, 0.42, "#ff8fab", 16.4, 0.75, -8.25, 0.85), true);
    for (const cx of [13.5, 19.3]) world.add(box(0.5, 0.85, 1.5, "#ff8fab", cx, 0.55, -7.55, 0.85));
    for (let i = 0; i < 4; i++) {
      const cushion = box(1.25, 0.22, 1.2, i % 2 ? "#ffd9e3" : "#fff0f4", 14.6 + i * 1.45, 0.6, -7.6, 0.9);
      world.add(cushion);
    }
    const beanbag = ball(0.75, "#8fe3d4", 19.2, 0.32, -10.5, 0.9);
    beanbag.scale.y = 0.55;
    world.add(beanbag);
    // 화이트보드 차트
    const boardTex = canvasTexture(384, 256, (g, w, h) => {
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#2b2430"; g.font = "bold 34px 'Malgun Gothic', sans-serif";
      g.fillText("경영 목표", 24, 48);
      g.strokeStyle = "#ff5a76"; g.lineWidth = 6; g.beginPath();
      g.moveTo(30, 210); g.lineTo(120, 175); g.lineTo(200, 185); g.lineTo(285, 105); g.lineTo(355, 60); g.stroke();
      g.fillStyle = "#2bb3a3"; g.font = "bold 27px 'Malgun Gothic', sans-serif";
      g.fillText("데뷔 → 앨범 → 정상!", 24, 92);
    });
    const board = mesh(new THREE.PlaneGeometry(3.4, 2.25),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.5 }), 9.6, 1.8, -15.36, false);
    world.add(board);
    registerOccluder([board], { x1: 7.9, z1: -15.55, x2: 11.3, z2: -15.2, y1: 0.65, y2: 2.95 });
    // 책장
    addBox(world, box(0.7, 2.5, 4.4, "#a9714b", 20.15, 1.25, -12.4, 0.7), true);
    const bookColors = ["#ff5a76", "#7c5cff", "#2bb3a3", "#f59e0b", "#3b82f6", "#ec4899"];
    for (let shelf = 0; shelf < 3; shelf++) {
      for (let i = 0; i < 9; i++) {
        world.add(box(0.34, 0.62, 0.3, bookColors[(i + shelf * 3) % bookColors.length] ?? "#ff5a76",
          19.78, 0.55 + shelf * 0.8, -14.2 + i * 0.44, 0.7));
      }
    }

    // ---- 인테리어 꾸미기 오브젝트 (구매/적용 시 표시) ----
    {
      const plant = new THREE.Group();
      plant.position.set(7.9, 0, -6.3);
      plant.add(cyl(0.42, 0.52, 0.7, "#c96f4a", 0, 0.35, 0, 0.8));
      plant.add(ball(0.72, "#2bb3a3", 0, 1.25, 0, 0.85));
      plant.add(ball(0.5, "#5b8c5a", -0.45, 1.0, 0.2, 0.85));
      plant.add(ball(0.48, "#8fd8a8", 0.45, 1.05, -0.15, 0.85));
      plant.visible = false; world.add(plant); decorObjects.office_plant = plant;
      const trophy = new THREE.Group();
      trophy.position.set(11.2, 0, -14.75);
      trophy.add(box(2.6, 2.2, 0.55, "#5c3a5e", 0, 1.1, 0, 0.6));
      for (let i = 0; i < 3; i++) {
        trophy.add(cyl(0.09, 0.16, 0.42, "#d9a514", -0.8 + i * 0.8, 1.55, 0.36, 0.3));
        trophy.add(ball(0.17, "#ffd166", -0.8 + i * 0.8, 1.92, 0.36, 0.3));
        trophy.add(box(0.5, 0.08, 0.3, "#8a5a3b", -0.8 + i * 0.8, 1.28, 0.36, 0.6));
      }
      trophy.visible = false; world.add(trophy); decorObjects.office_trophy = trophy;
      const neon = signPlane("★ DREAM ★", 3.2, 0.85, "#2b2430", "#ff7d9c", 58);
      neon.position.set(18.6, 2.45, -15.34);
      neon.visible = false; world.add(neon); decorObjects.office_neon = neon;
      const lights = new THREE.Group();
      for (let i = 0; i < 9; i++) {
        const bulb = ball(0.09, i % 2 ? "#ffd166" : "#ff9eb5", -18.2 + i * 1.0, 2.92, -15.18, 0.3);
        (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.0;
        lights.add(bulb);
      }
      lights.visible = false; world.add(lights); decorObjects.practice_lights = lights;
      const rainbow = new THREE.Group();
      const rainbowColors = ["#ff5a76", "#ff9e6b", "#ffd166", "#2bb3a3", "#3b82f6", "#7c5cff"];
      rainbowColors.forEach((c, i) => {
        const strip = mesh(new THREE.PlaneGeometry(9.6, 0.42), mat(c, 0.95), -13.9, 0.045, -11.45 + i * 0.44, false, true);
        strip.rotation.x = -Math.PI / 2;
        rainbow.add(strip);
      });
      rainbow.visible = false; world.add(rainbow); decorObjects.practice_mat = rainbow;
      const posterWall = signPlane("화이팅!", 2.8, 1.6, "#ec4899", "#ffffff", 64);
      posterWall.position.set(-20.42, 1.9, -9.2);
      posterWall.rotation.y = Math.PI / 2;
      posterWall.visible = false; world.add(posterWall); decorObjects.practice_poster = posterWall;
    }

    // ---- 무대 (중앙 북쪽) ----
    const stageBase = addBox(world, box(12.4, 0.45, 7.6, "#4a2c4d", 0, 0.225, -11.7, 0.7), false);
    stageBase.receiveShadow = true;
    floorPlane(12.4, 7.6, 0, -11.7, 0.46, mat("#6b3a63", 0.55));
    // 계단 (남쪽 중앙)
    world.add(box(4.2, 0.15, 0.7, "#8a5a80", 0, 0.075, -7.45, 0.7));
    world.add(box(4.2, 0.3, 0.7, "#7a4d72", 0, 0.15, -7.95, 0.7));
    // 커튼 백드롭
    const curtainTex = canvasTexture(512, 256, (g, w, h) => {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? "#7a1f3d" : "#93284c";
        g.fillRect(i * (w / 16), 0, w / 16, h);
      }
      g.fillStyle = "#ffd166";
      for (let i = 0; i < 26; i++) {
        const x = (i * 97) % w, y = (i * 61) % (h - 40) + 16;
        g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill();
      }
    });
    const curtain = mesh(new THREE.PlaneGeometry(12.4, 5.2),
      new THREE.MeshStandardMaterial({ map: curtainTex, roughness: 0.85 }), 0, 3.0, -15.45, false);
    world.add(curtain);
    // 무대 배경 꾸미기 패널 (별빛/야경/벚꽃)
    const backdropTex = (kind: string) => canvasTexture(512, 256, (g, w, h) => {
      if (kind === "star") {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, "#191940"); grad.addColorStop(1, "#4a2c6d");
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        g.fillStyle = "#ffffff";
        for (let i = 0; i < 90; i++) { g.beginPath(); g.arc((i * 67) % w, (i * 41) % h, 2 + (i % 3), 0, Math.PI * 2); g.fill(); }
        g.fillStyle = "#fff6d8"; g.beginPath(); g.arc(w - 80, 52, 30, 0, Math.PI * 2); g.fill();
      } else if (kind === "city") {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, "#101c38"); grad.addColorStop(1, "#2c4a73");
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 14; i++) {
          const bh = 70 + ((i * 53) % 120);
          g.fillStyle = i % 2 ? "#1d2c4d" : "#24365e";
          g.fillRect(i * 38, h - bh, 34, bh);
          g.fillStyle = "#ffd166";
          for (let wy = 0; wy < 5; wy++) for (let wx = 0; wx < 3; wx++) {
            if ((i + wy + wx) % 2 === 0) g.fillRect(i * 38 + 5 + wx * 10, h - bh + 10 + wy * 20, 6, 8);
          }
        }
      } else {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, "#ffe3f0"); grad.addColorStop(1, "#cdeed3");
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 70; i++) {
          g.fillStyle = i % 2 ? "#ff9eb5" : "#ffc9dd";
          g.beginPath(); g.arc((i * 59) % w, (i * 37) % h, 5 + (i % 4) * 2, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = "#7fc98f"; g.fillRect(0, h - 42, w, 42);
      }
    });
    const stageBackdrops: Record<string, THREE.Mesh> = {};
    for (const kind of ["star", "city", "garden"]) {
      const panel = mesh(new THREE.PlaneGeometry(12.4, 5.2),
        new THREE.MeshStandardMaterial({ map: backdropTex(kind), roughness: 0.85 }), 0, 3.0, -15.4, false);
      panel.visible = false;
      world.add(panel);
      stageBackdrops[kind] = panel;
    }
    colliders.push({ x1: -6.4, z1: -15.8, x2: 6.4, z2: -15.2 });
    const stageSign = signPlane("★ DREAM STAGE ★", 6.4, 1.05, "#2b2430", "#ffd166", 52);
    stageSign.position.set(0, 5.15, -15.3);
    world.add(stageSign);
    registerOccluder([curtain, ...Object.values(stageBackdrops), stageSign],
      { x1: -6.4, z1: -15.8, x2: 6.4, z2: -15.1, y1: 0.4, y2: 5.7 });
    for (const sx of [-5.6, 5.6]) { // 무대 스피커 타워
      const tower = addBox(world, box(1.0, 2.2, 1.0, "#2b2430", sx, 1.55, -14.4, 0.6), true);
      registerOccluder([tower], { x1: sx - 0.5, z1: -14.9, x2: sx + 0.5, z2: -13.9, y1: 0.45, y2: 2.65 });
      const c1 = cyl(0.34, 0.4, 0.12, "#7c5cff", sx, 2.05, -13.87, 0.5);
      c1.rotation.x = Math.PI / 2; world.add(c1);
      const c2 = cyl(0.24, 0.3, 0.12, "#ff5a76", sx, 1.25, -13.87, 0.5);
      c2.rotation.x = Math.PI / 2; world.add(c2);
    }
    // 조명 트러스 + 스포트 콘
    const truss = cyl(0.07, 0.07, 11.6, "#2b2430", 0, 5.6, -8.6, 0.4);
    truss.rotation.z = Math.PI / 2;
    world.add(truss);
    for (const px of [-5.9, 5.9]) { world.add(cyl(0.09, 0.09, 5.6, "#2b2430", px, 2.8, -8.6, 0.4)); circles.push({ x: px, z: -8.6, r: 0.3 }); }
    const spotColors = ["#ffd166", "#ff9eb5", "#8fe3d4", "#c9b8ff"];
    const spotCones: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const x = -4.5 + i * 3;
      const headLamp = cyl(0.2, 0.28, 0.5, "#2b2430", x, 5.35, -8.6, 0.4);
      headLamp.rotation.x = 0.7;
      world.add(headLamp);
      const coneGeo = new THREE.ConeGeometry(1.7, 6.4, 24, 1, true);
      const coneMat = new THREE.MeshBasicMaterial({
        color: spotColors[i], transparent: true, opacity: 0.13,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(x, 2.6, -10.2);
      cone.rotation.x = 0.42;
      cone.renderOrder = 6;
      world.add(cone);
      spotCones.push(cone);
    }
    for (let i = 0; i < 11; i++) { // 무대 가장자리 전구
      const bulb = ball(0.09, i % 2 ? "#ffd166" : "#ff9eb5", -5.5 + i * 1.1, 0.52, -7.98, 0.3);
      (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.85;
      world.add(bulb);
    }

    // ---- 광장: 화단 분수, 나무, 가로등 ----
    const planter = cyl(1.7, 1.9, 0.55, "#d9b8a6", 0, 0.28, -0.6, 0.85);
    world.add(planter);
    const water = cyl(1.45, 1.45, 0.08, "#7fd4f7", 0, 0.56, -0.6, 0.15);
    world.add(water);
    circles.push({ x: 0, z: -0.6, r: 2.05 });
    const fountainJet = cyl(0.05, 0.14, 1.15, "#c9f2ff", 0, 1.15, -0.6, 0.1);
    (fountainJet.material as THREE.MeshStandardMaterial).transparent = true;
    (fountainJet.material as THREE.MeshStandardMaterial).opacity = 0.75;
    world.add(fountainJet);
    animated.push({ obj: fountainJet, fn: (t) => { fountainJet.scale.y = 1 + Math.sin(t * 5) * 0.14; } });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      world.add(ball(0.17, i % 2 ? "#ff9eb5" : "#ffd166", Math.cos(a) * 1.72, 0.62, -0.6 + Math.sin(a) * 1.72, 0.7));
    }
    const tree = (x: number, z: number, foliage: string, s = 1) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.add(cyl(0.16 * s, 0.24 * s, 1.7 * s, "#7a5238", 0, 0.85 * s, 0, 0.9));
      g.add(ball(1.05 * s, foliage, 0, 2.35 * s, 0, 0.85));
      g.add(ball(0.75 * s, foliage, -0.7 * s, 1.95 * s, 0.25 * s, 0.85));
      g.add(ball(0.7 * s, foliage, 0.72 * s, 2.0 * s, -0.2 * s, 0.85));
      world.add(g);
      registerOccluder([g], { x1: x - 1.45 * s, z1: z - 1.25 * s, x2: x + 1.45 * s, z2: z + 1.25 * s, y1: 0, y2: 3.4 * s });
      circles.push({ x, z, r: 0.55 * s });
      animated.push({ obj: g, fn: (t) => { g.rotation.z = Math.sin(t * 0.9 + x) * 0.018; } });
    };
    tree(-19.5, 1.5, "#ffb8c5", 1.15); tree(19.5, 1.5, "#ffb8c5", 1.15);
    tree(-10, 1.2, "#8fd8a8"); tree(10, 1.2, "#8fd8a8");
    tree(-19.5, 13.8, "#ffb8c5"); tree(19.5, 13.8, "#ffb8c5");
    tree(-4.5, -3.4, "#8fd8a8", 0.9); tree(4.5, -3.4, "#8fd8a8", 0.9);
    const lamp = (x: number, z: number) => {
      const g = new THREE.Group();
      g.add(cyl(0.07, 0.09, 3.1, "#3b4a6b", x, 1.55, z, 0.5));
      const bulb = ball(0.24, "#fff3c9", x, 3.25, z, 0.3);
      (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.9;
      g.add(bulb);
      world.add(g);
      registerOccluder([g], { x1: x - 0.28, z1: z - 0.28, x2: x + 0.28, z2: z + 0.28, y1: 0, y2: 3.5 });
      circles.push({ x, z, r: 0.3 });
    };
    lamp(-16, 3.4); lamp(-3.4, 3.4); lamp(3.4, 3.4); lamp(16, 3.4);
    lamp(-16, 12.6); lamp(16, 12.6);
    // 벤치
    for (const bx of [-9.5, 9.5]) {
      addBox(world, box(2.4, 0.14, 0.7, "#a9714b", bx, 0.5, 1.8, 0.8), true);
      addBox(world, box(2.4, 0.6, 0.12, "#a9714b", bx, 0.9, 2.12, 0.8), false);
      world.add(box(0.14, 0.5, 0.6, "#5c4a58", bx - 1, 0.25, 1.8, 0.7));
      world.add(box(0.14, 0.5, 0.6, "#5c4a58", bx + 1, 0.25, 1.8, 0.7));
    }

    // ---- 길거리: 탐색 표지판(버스정류장), 포스터 보드, 상점 건물, 자판기 ----
    const busStop = new THREE.Group();
    busStop.position.set(SCOUT_POS.x, 0, SCOUT_POS.z - 0.9);
    busStop.add(cyl(0.07, 0.07, 3.3, "#3b4a6b", 0, 1.65, 0, 0.5));
    const scoutSign = signPlane("길거리 탐색", 2.5, 0.85, "#ff5a76", "#ffffff", 58);
    scoutSign.position.set(0, 3.05, 0.06);
    busStop.add(scoutSign);
    const scoutSignBack = signPlane("캐스팅", 2.5, 0.85, "#ff9e6b", "#ffffff", 58);
    scoutSignBack.position.set(0, 3.05, -0.06);
    scoutSignBack.rotation.y = Math.PI;
    busStop.add(scoutSignBack);
    const busRoof = box(3.2, 0.12, 1.5, "#7c5cff", 0, 2.42, 0.35, 0.6);
    busStop.add(busRoof);
    registerOccluder([scoutSign, scoutSignBack, busRoof],
      { x1: SCOUT_POS.x - 1.6, z1: SCOUT_POS.z - 1.7, x2: SCOUT_POS.x + 1.6, z2: SCOUT_POS.z + 0.1, y1: 2.3, y2: 3.55 });
    busStop.add(box(2.6, 0.13, 0.65, "#a9714b", 0, 0.55, 0.3, 0.8));
    world.add(busStop);
    circles.push({ x: SCOUT_POS.x, z: SCOUT_POS.z - 0.9, r: 0.45 });
    // 포스터 보드 = CF 광고판: 촬영 완료 광고가 기간 동안 걸리고, 만료되면 기본 포스터로 돌아간다
    const billboardCanvas = document.createElement("canvas");
    billboardCanvas.width = 256; billboardCanvas.height = 340;
    const billboardTex = new THREE.CanvasTexture(billboardCanvas);
    billboardTex.colorSpace = THREE.SRGBColorSpace;
    billboardTex.anisotropy = 4;
    const drawBillboard = (bb: WorldProps["billboard"]) => {
      const g = billboardCanvas.getContext("2d")!;
      const w = 256, h = 340;
      g.textAlign = "center";
      if (!bb) {
        g.fillStyle = "#2b2430"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#ff5a76"; g.beginPath(); g.arc(w / 2, 118, 74, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ffe3d3"; g.beginPath(); g.arc(w / 2, 108, 46, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#6b4226"; g.beginPath(); g.arc(w / 2, 88, 48, Math.PI, Math.PI * 2); g.fill();
        g.fillStyle = "#ffd166"; g.font = "bold 44px 'Malgun Gothic', sans-serif";
        g.fillText("신인 데뷔!", w / 2, 248);
        g.fillStyle = "#ffffff"; g.font = "bold 30px 'Malgun Gothic', sans-serif";
        g.fillText("응원해 주세요", w / 2, 296);
      } else {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, bb.outfit); grad.addColorStop(1, "#2b2430");
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        g.strokeStyle = "#ffd166"; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
        // 모델 일러스트 (머리색/피부/의상 색 반영)
        g.fillStyle = bb.skin; g.beginPath(); g.arc(w / 2, 112, 48, 0, Math.PI * 2); g.fill();
        g.fillStyle = bb.hair; g.beginPath(); g.arc(w / 2, 92, 50, Math.PI, Math.PI * 2); g.fill();
        g.fillRect(w / 2 - 50, 92, 16, 62); g.fillRect(w / 2 + 34, 92, 16, 62);
        g.fillStyle = "#33222e";
        g.beginPath(); g.arc(w / 2 - 17, 114, 4.5, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(w / 2 + 17, 114, 4.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#b83a5c"; g.lineWidth = 4;
        g.beginPath(); g.arc(w / 2, 126, 13, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
        g.fillStyle = "rgba(255,255,255,0.92)";
        g.beginPath(); g.moveTo(w / 2 - 52, h); g.quadraticCurveTo(w / 2, 150, w / 2 + 52, h); g.closePath(); g.fill();
        g.fillStyle = "#ffd166"; g.font = "bold 25px 'Malgun Gothic', sans-serif";
        g.fillText(`${bb.grade}등급 CF`, w / 2, 34);
        g.fillStyle = "#ffffff"; g.font = "bold 40px 'Malgun Gothic', sans-serif";
        g.fillText(bb.brand, w / 2, 238);
        g.font = "bold 30px 'Malgun Gothic', sans-serif";
        g.fillText(`모델 ${bb.memberName}`, w / 2, 280);
        g.fillStyle = "#ffd166"; g.font = "bold 23px 'Malgun Gothic', sans-serif";
        g.fillText(`광고 ${bb.daysLeft}일 남음`, w / 2, 314);
      }
      billboardTex.needsUpdate = true;
    };
    drawBillboard(null);
    const poster = mesh(new THREE.PlaneGeometry(1.9, 2.55),
      new THREE.MeshStandardMaterial({ map: billboardTex, roughness: 0.6 }), 14, 1.75, 3.15, false);
    world.add(poster);
    const posterBack = addBox(world, box(2.1, 2.75, 0.14, "#5c4a58", 14, 1.7, 3.05, 0.7), true);
    registerOccluder([poster, posterBack], { x1: 12.95, z1: 2.95, x2: 15.05, z2: 3.25, y1: 0.3, y2: 3.1 });
    const billboardSign = signPlane("CF 광고판", 1.9, 0.5, "#f59e0b", "#ffffff", 54);
    billboardSign.position.set(14, 3.32, 3.12);
    world.add(billboardSign);
    registerOccluder([billboardSign], { x1: 13.05, z1: 2.95, x2: 14.95, z2: 3.25, y1: 3.05, y2: 3.6 });

    // 투어 포스터 보드 (공연장 앞): 평소엔 전국 투어 안내, 투어 완료 후엔 완료 포스터로 갱신
    const tourCanvas = document.createElement("canvas");
    tourCanvas.width = 256; tourCanvas.height = 340;
    const tourTex = new THREE.CanvasTexture(tourCanvas);
    tourTex.colorSpace = THREE.SRGBColorSpace;
    tourTex.anisotropy = 4;
    const drawTourPoster = (tp: WorldProps["tourPoster"]) => {
      const g = tourCanvas.getContext("2d")!;
      const w = 256, h = 340;
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#0c4a6e"); grad.addColorStop(0.65, "#14b8a6"); grad.addColorStop(1, "#ffd166");
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,0.9)";
      g.beginPath(); g.arc(196, 58, 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255,255,255,0.55)";
      g.beginPath(); g.ellipse(70, 76, 42, 15, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(112, 62, 32, 12, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(12,74,110,0.85)";
      g.beginPath(); g.moveTo(0, 252); g.quadraticCurveTo(64, 222, 128, 252);
      g.quadraticCurveTo(192, 282, 256, 252); g.lineTo(256, 340); g.lineTo(0, 340); g.closePath(); g.fill();
      g.textAlign = "center";
      g.fillStyle = "#ffd166"; g.font = "bold 30px 'Malgun Gothic', sans-serif";
      g.fillText("전국 투어", w / 2, 128);
      g.fillStyle = "#ffffff"; g.font = "bold 42px 'Malgun Gothic', sans-serif";
      if (tp && tp.recent) {
        g.fillText(tp.regionLabel, w / 2, 180);
        g.font = "bold 27px 'Malgun Gothic', sans-serif";
        g.fillText(`${tp.groupName} 완료!`, w / 2, 222);
      } else {
        g.fillText("부산 · 제주", w / 2, 180);
        g.font = "bold 25px 'Malgun Gothic', sans-serif";
        g.fillText("메뉴 → 방송·투어", w / 2, 222);
      }
      tourTex.needsUpdate = true;
    };
    drawTourPoster(null);
    const tourPosterMesh = mesh(new THREE.PlaneGeometry(1.9, 2.55),
      new THREE.MeshStandardMaterial({ map: tourTex, roughness: 0.6 }), 21.5, 1.75, 18.55, false);
    world.add(tourPosterMesh);
    const tourPosterBack = addBox(world, box(2.1, 2.75, 0.14, "#0c4a6e", 21.5, 1.7, 18.45, 0.7), true);
    registerOccluder([tourPosterMesh, tourPosterBack], { x1: 20.45, z1: 18.35, x2: 22.55, z2: 18.65, y1: 0.3, y2: 3.1 });
    const tourSign = signPlane("투어 안내", 1.9, 0.5, "#0ea5e9", "#ffffff", 54);
    tourSign.position.set(21.5, 3.32, 18.52);
    world.add(tourSign);
    registerOccluder([tourSign], { x1: 20.55, z1: 18.35, x2: 22.45, z2: 18.65, y1: 3.05, y2: 3.6 });
    // 자판기
    const vending = addBox(world, box(1.15, 2.1, 0.8, "#e5484d", -18.6, 1.05, 3.6, 0.5), true);
    registerOccluder([vending], { x1: -19.18, z1: 3.2, x2: -18.02, z2: 4.0, y1: 0, y2: 2.1 });
    world.add(box(0.8, 1.1, 0.06, "#bfe8ff", -18.6, 1.4, 4.02, 0.2));
    // 상점 건물 (양쪽)
    const shopTex = (name: string, bg: string) => canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,0.75)";
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g.fillRect(28 + c * 74, 30 + r * 58, 52, 40);
      g.fillStyle = "#2b2430"; g.fillRect(0, h - 56, w, 56);
      g.fillStyle = "#ffd166"; g.font = "bold 36px 'Malgun Gothic', sans-serif"; g.textAlign = "center";
      g.fillText(name, w / 2, h - 16);
    });
    const shops: [number, number, string, string][] = [
      [-20.6, 8.5, "노래방", "#c9b8ff"], [-20.6, 13.5, "카페", "#ffd9a8"],
      [20.6, 8.5, "음반점", "#ffb8c5"], [20.6, 13.5, "분식집", "#b8e3d8"],
    ];
    for (const [x, z, name, bg] of shops) {
      const b = box(3.4, 6.4, 4.6, "#f2e4d8", x, 3.2, z, 0.9);
      world.add(b);
      colliders.push({ x1: x - 1.7, z1: z - 2.3, x2: x + 1.7, z2: z + 2.3 });
      const face = mesh(new THREE.PlaneGeometry(4.4, 6.2),
        new THREE.MeshStandardMaterial({ map: shopTex(name, bg), roughness: 0.8 }),
        x + (x < 0 ? 1.72 : -1.72), 3.15, z, false);
      face.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
      world.add(face);
      registerOccluder([b, face], { x1: x - 1.7, z1: z - 2.3, x2: x + 1.7, z2: z + 2.3, y1: 0, y2: 6.4 });
    }
    // ---- 확장 구역: 녹음실/숙소/홍대/학교/카페·상점/방송국/공연장 ----
    floorPlane(102, 3.2, 0, 16.6, 0.028, mat("#d8cbb8", 0.95)); // 남쪽 대로 인도
    floorPlane(4.4, 12, 0, 23.5, 0.026, mat("#e8d8c8", 0.95)); // 중앙 산책로
    floorPlane(16, 10, -24, 23, 0.024, mat("#f2d7e0", 0.95)); // 홍대 광장
    floorPlane(13, 10, -11, 23, 0.024, mat("#d8ecd8", 0.95)); // 학교 운동장
    floorPlane(15, 10, 13, 23, 0.024, mat("#dde3f5", 0.95)); // 방송국 앞
    floorPlane(15, 10, 26, 23, 0.024, mat("#f5dede", 0.95)); // 공연장 앞
    const districtBuilding = (x: number, z: number, w: number, h: number, d: number, color: string, sign: string, signBg: string) => {
      const parts: THREE.Object3D[] = [];
      const b = box(w, h, d, color, x, h / 2, z, 0.9);
      b.castShadow = false;
      world.add(b); parts.push(b);
      colliders.push({ x1: x - w / 2, z1: z - d / 2, x2: x + w / 2, z2: z + d / 2 });
      const roof = box(w + 0.5, 0.35, d + 0.5, signBg, x, h + 0.17, z, 0.8);
      roof.castShadow = false;
      world.add(roof); parts.push(roof);
      const sp = signPlane(sign, Math.min(w - 0.6, 6.4), 1.05, signBg, "#ffffff", 54);
      sp.position.set(x, h - 0.85, z - d / 2 - 0.06);
      sp.rotation.y = Math.PI;
      world.add(sp); parts.push(sp);
      for (let r = 0; r < Math.floor(h / 1.7); r++) {
        for (let c = 0; c < Math.floor(w / 1.8); c++) {
          const win = mesh(new THREE.PlaneGeometry(1.05, 0.95),
            new THREE.MeshStandardMaterial({ color: "#bfe8ff", roughness: 0.2, emissive: "#9fd4ff", emissiveIntensity: 0.35 }),
            x - w / 2 + 1.15 + c * 1.8, 1.5 + r * 1.7, z - d / 2 - 0.04, false);
          win.rotation.y = Math.PI;
          world.add(win); parts.push(win);
        }
      }
      const door = box(1.5, 2.3, 0.14, "#2b2430", x, 1.15, z - d / 2 - 0.05, 0.5);
      world.add(door); parts.push(door);
      registerOccluder(parts, { x1: x - w / 2, z1: z - d / 2, x2: x + w / 2, z2: z + d / 2, y1: 0, y2: h + 0.35 });
      return b;
    };
    districtBuilding(-25.5, -2.2, 9, 5.2, 5.5, "#dbeafe", "녹음실 STUDIO", "#3b82f6");
    // 멤버 숙소: 들어갈 수 있는 실내 (침대/테이블/소파 + 꾸미기)
    {
      floorPlane(9, 5.5, 25.5, -2.2, 0.035, mat("#f7e3c8", 0.95));
      wall(9.2, 0.4, 25.5, -4.95, "#fef3c7");
      wall(0.4, 5.9, 21.0, -2.2, "#fef3c7");
      wall(0.4, 5.9, 30.0, -2.2, "#fef3c7");
      wall(3.8, 0.4, 22.9, 0.55, "#fef3c7");
      wall(3.8, 0.4, 28.1, 0.55, "#fef3c7");
      const dormTrim1 = box(9.6, 0.32, 0.55, "#f59e0b", 25.5, 3.22, -4.95, 0.8);
      world.add(dormTrim1);
      registerOccluder([dormTrim1], { x1: 20.7, z1: -5.23, x2: 30.3, z2: -4.67, y1: 3.06, y2: 3.38 });
      const dormTrim2 = box(9.6, 0.32, 0.55, "#f59e0b", 25.5, 3.22, 0.55, 0.8);
      world.add(dormTrim2);
      registerOccluder([dormTrim2], { x1: 20.7, z1: 0.27, x2: 30.3, z2: 0.83, y1: 3.06, y2: 3.38 });
      const dormSign = signPlane("멤버 숙소", 3.8, 1.0, "#f59e0b");
      dormSign.position.set(25.5, 2.72, 0.82);
      world.add(dormSign);
      registerOccluder([dormSign], { x1: 23.6, z1: 0.7, x2: 27.4, z2: 0.95, y1: 2.22, y2: 3.22 });
      // 침대 6개 (멤버 전원 취침): 서쪽 벽 3개 + 동쪽 벽 3개, 가운데 복도로 출입
      const blanketColors = ["#ffb8c5", "#b8e3ff", "#ffe3a3", "#c9f2d8", "#e3d4ff", "#ffd9c4"];
      let bedIdx = 0;
      for (const side of [-1, 1]) {
        for (const bz of [-3.9, -2.2, -0.5]) {
          const bx = side < 0 ? 22.6 : 28.4;
          addBox(world, box(2.7, 0.42, 1.45, "#ffffff", bx, 0.26, bz, 0.85), true); // 프레임
          world.add(box(2.55, 0.18, 1.32, "#fff8ef", bx, 0.5, bz, 0.9)); // 매트리스
          const blanketX = side < 0 ? 23.15 : 27.85;
          world.add(box(1.6, 0.16, 1.36, blanketColors[bedIdx % blanketColors.length]!, blanketX, 0.6, bz, 0.9)); // 이불
          const pillowX = side < 0 ? 21.78 : 29.22;
          world.add(box(0.62, 0.2, 0.95, "#ffffff", pillowX, 0.62, bz, 0.9)); // 베개
          const headX = side < 0 ? 21.32 : 29.68;
          world.add(box(0.16, 0.95, 1.45, "#c98a5a", headX, 0.55, bz, 0.8)); // 헤드보드
          bedIdx += 1;
        }
      }
      addBox(world, box(2.0, 2.3, 0.55, "#c98a5a", 25.5, 1.15, -4.45, 0.75), true); // 옷장 (북쪽 벽)
      dormLight = new THREE.PointLight("#ffd9a0", 0, 13, 1.6);
      dormLight.position.set(25.5, 2.7, -2.2);
      world.add(dormLight);
      const lampDecor = new THREE.Group();
      lampDecor.position.set(24.35, 0, -4.4);
      lampDecor.add(cyl(0.05, 0.07, 1.45, "#8a5a3b", 0, 0.72, 0, 0.6));
      const shade = mesh(new THREE.ConeGeometry(0.42, 0.55, 20), mat("#ffd166", 0.6, 0.55), 0, 1.62, 0, false);
      lampDecor.add(shade);
      lampDecor.visible = false; world.add(lampDecor); decorObjects.dorm_lamp = lampDecor;
      const rug = mesh(new THREE.CircleGeometry(1.45, 32), mat("#ff8fab", 0.95), 25.5, 0.05, -1.75, false, true);
      rug.rotation.x = -Math.PI / 2;
      rug.scale.set(1.25, 0.85, 1);
      rug.visible = false; world.add(rug); decorObjects.dorm_rug = rug;
      const dormPoster = signPlane("우리 숙소 ★", 3.0, 1.35, "#3b82f6", "#ffffff", 56);
      dormPoster.position.set(22.6, 2.0, -4.72);
      dormPoster.visible = false; world.add(dormPoster); decorObjects.dorm_poster = dormPoster;
      const dormPlant = new THREE.Group();
      dormPlant.position.set(24.15, 0, 0.05);
      dormPlant.add(cyl(0.34, 0.42, 0.55, "#c96f4a", 0, 0.28, 0, 0.8));
      dormPlant.add(ball(0.55, "#5b8c5a", 0, 0.95, 0, 0.85));
      dormPlant.add(ball(0.38, "#8fd8a8", 0.35, 0.78, 0.15, 0.85));
      dormPlant.visible = false; world.add(dormPlant); decorObjects.dorm_plant = dormPlant;
    }
    districtBuilding(-11, 26.8, 11, 6.2, 4.6, "#e7f2df", "꿈빛고등학교", "#14b8a6");
    districtBuilding(-2.5, 26.6, 6.4, 4.6, 4.4, "#fff1e0", "카페 별빛", "#f97316");
    districtBuilding(4.8, 26.6, 5.6, 4.6, 4.4, "#ffe4ef", "의상 상점", "#ec4899");
    districtBuilding(13, 26.8, 10.5, 9.5, 4.8, "#e0e7ff", "방송국 TV", "#6366f1");
    // 방송국 안테나 + 송신탑 불빛
    world.add(cyl(0.09, 0.16, 4.6, "#3b4a6b", 13, 11.8, 26.8, 0.4));
    const antennaLight = ball(0.24, "#ff5a76", 13, 14.2, 26.8, 0.3);
    (antennaLight.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.2;
    world.add(antennaLight);
    animated.push({ obj: antennaLight, fn: (t) => { antennaLight.visible = Math.sin(t * 2.4) > -0.25; } });
    // 공연장 돔
    const arena = cyl(5.6, 6.1, 3.4, "#f3e8f5", 26, 1.7, 26.6, 0.85);
    arena.castShadow = false;
    world.add(arena);
    colliders.push({ x1: 20.2, z1: 21.4, x2: 31.8, z2: 31.8 });
    const dome = mesh(new THREE.SphereGeometry(5.7, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat("#7c5cff", 0.55), 26, 3.4, 26.6, false);
    dome.scale.y = 0.62;
    world.add(dome);
    const arenaSign = signPlane("공연장 ARENA", 6.6, 1.1, "#e5484d", "#ffffff", 50);
    arenaSign.position.set(26, 3.0, 20.55);
    arenaSign.rotation.y = Math.PI;
    world.add(arenaSign);
    registerOccluder([arena, dome, arenaSign], { x1: 20.2, z1: 21.4, x2: 31.8, z2: 31.8, y1: 0, y2: 7.0 });
    // 홍대 버스킹 무대 + 그래피티 벽 + 상점 줄
    const busk = cyl(2.5, 2.7, 0.32, "#8a5a80", -24, 0.16, 23.5, 0.7);
    world.add(busk);
    circles.push({ x: -24, z: 23.5, r: 2.75 });
    const grafTex = canvasTexture(512, 192, (g, w, h) => {
      g.fillStyle = "#3b2a4a"; g.fillRect(0, 0, w, h);
      const cols = ["#ff5a76", "#ffd166", "#2bb3a3", "#7c5cff", "#ff9e6b"];
      for (let i = 0; i < 22; i++) {
        g.fillStyle = cols[i % cols.length]!;
        g.beginPath(); g.arc((i * 83) % w, 34 + ((i * 47) % (h - 60)), 13 + (i % 4) * 6, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = "#ffffff"; g.font = "bold 58px 'Malgun Gothic', sans-serif"; g.textAlign = "center";
      g.fillText("HONGDAE ★ MUSIC", w / 2, h / 2 + 20);
    });
    const graf = mesh(new THREE.PlaneGeometry(11, 3.4), new THREE.MeshStandardMaterial({ map: grafTex, roughness: 0.85 }), -24, 1.9, 27.6, false);
    graf.rotation.y = Math.PI;
    world.add(graf);
    registerOccluder([graf], { x1: -29.5, z1: 27.3, x2: -18.5, z2: 28.2, y1: 0.2, y2: 3.6 });
    colliders.push({ x1: -29.5, z1: 27.3, x2: -18.5, z2: 28.2 });
    districtBuilding(-30.5, 19.5, 4.6, 5.4, 4, "#ffe4ef", "노래방", "#ec4899");
    districtBuilding(-17.8, 19.5, 4.4, 4.8, 4, "#e0f2fe", "댄스학원", "#0ea5e9");
    // 카페 야외 테이블 + 파라솔
    for (const [tx, tz] of [[-3.4, 22.6], [-0.6, 22.6], [2.2, 22.6]] as [number, number][]) {
      world.add(cyl(0.62, 0.62, 0.09, "#ffffff", tx, 0.78, tz, 0.6));
      world.add(cyl(0.06, 0.06, 0.78, "#8a5a3b", tx, 0.39, tz, 0.6));
      const umb = mesh(new THREE.ConeGeometry(1.25, 0.55, 18), mat("#ff9eb5", 0.8), tx, 2.05, tz, false);
      world.add(umb);
      circles.push({ x: tx, z: tz, r: 0.75 });
    }
    // 학교 정문 아치 + 운동장 골대
    for (const gx of [-14.2, -7.8]) { world.add(cyl(0.16, 0.16, 3.4, "#14b8a6", gx, 1.7, 21.2, 0.6)); circles.push({ x: gx, z: 21.2, r: 0.34 }); }
    const schoolArch = signPlane("학교 앞", 5.4, 0.85, "#14b8a6", "#ffffff", 54);
    schoolArch.position.set(-11, 3.55, 21.2);
    world.add(schoolArch);
    registerOccluder([schoolArch], { x1: -13.7, z1: 21.0, x2: -8.3, z2: 21.4, y1: 3.1, y2: 4.0 });
    // 강남 럭셔리 간판 아치
    for (const gx of [12.5, 19.5]) { world.add(cyl(0.16, 0.16, 3.8, "#b97a0a", gx, 1.9, 2.6, 0.5)); circles.push({ x: gx, z: 2.6, r: 0.34 }); }
    const gangnamArch = signPlane("강남 GANGNAM", 6.4, 0.9, "#2b2430", "#ffd166", 50);
    gangnamArch.position.set(16, 3.95, 2.6);
    world.add(gangnamArch);
    registerOccluder([gangnamArch], { x1: 12.8, z1: 2.4, x2: 19.2, z2: 2.8, y1: 3.5, y2: 4.4 });
    // 구역 안내 표지판 기둥들
    for (const [sx, sz, txt, bg] of [
      [-24, 18.2, "홍대 거리", "#ec4899"], [13, 18.2, "방송국", "#6366f1"], [26, 18.2, "공연장", "#e5484d"],
    ] as [number, number, string, string][]) {
      world.add(cyl(0.07, 0.07, 2.9, "#3b4a6b", sx, 1.45, sz, 0.5));
      const sp2 = signPlane(txt, 2.6, 0.8, bg, "#ffffff", 56);
      sp2.position.set(sx, 2.75, sz);
      world.add(sp2);
      registerOccluder([sp2], { x1: sx - 1.3, z1: sz - 0.15, x2: sx + 1.3, z2: sz + 0.15, y1: 2.35, y2: 3.15 });
      circles.push({ x: sx, z: sz, r: 0.35 });
    }
    tree(-31, 24, "#ffb8c5", 1.1); tree(-18, 25.5, "#8fd8a8"); tree(-6, 18.6, "#ffb8c5", 0.95);
    tree(8, 18.6, "#8fd8a8", 0.95); tree(19, 24, "#ffb8c5"); tree(32, 18.8, "#8fd8a8");
    tree(-31, -4, "#8fd8a8"); tree(31, -4, "#ffb8c5"); tree(-22, 13.8, "#ffb8c5"); tree(22, 13.8, "#8fd8a8");
    lamp(-24, 17.8); lamp(-11, 17.8); lamp(1, 17.8); lamp(13, 17.8); lamp(26, 17.8);
    lamp(-28, 3.4); lamp(28, 3.4);

    // ---- 맵 확장: 대학로(서쪽) · 성수동(동쪽) ----
    floorPlane(15, 11, -43, 8.5, 0.024, mat("#e6dcff", 0.95)); // 대학로 광장
    floorPlane(15, 11, 43, 8.5, 0.024, mat("#ffe3c8", 0.95)); // 성수동 광장
    districtBuilding(-46.5, 15.5, 7, 5.2, 4.6, "#ede9fe", "연극 소극장", "#7c5cff");
    districtBuilding(-39.5, 15.5, 6, 4.4, 4.6, "#fff1e0", "대학로 카페", "#f59e0b");
    districtBuilding(39.5, 15.5, 6, 4.8, 4.6, "#e0f2fe", "성수 편집숍", "#0ea5e9");
    districtBuilding(46.5, 15.5, 7, 5.6, 4.6, "#ffe4ef", "팝업스토어", "#ec4899");
    for (const [ax, txt, bg] of [[-43, "대학로", "#7c5cff"], [43, "성수동", "#f97316"]] as [number, string, string][]) {
      for (const gx of [ax - 3.4, ax + 3.4]) { world.add(cyl(0.16, 0.16, 3.8, bg, gx, 1.9, 3.2, 0.5)); circles.push({ x: gx, z: 3.2, r: 0.34 }); }
      const arch = signPlane(txt, 5.6, 0.9, "#2b2430", "#ffd166", 54);
      arch.position.set(ax, 3.95, 3.2);
      world.add(arch);
      registerOccluder([arch], { x1: ax - 2.8, z1: 3.0, x2: ax + 2.8, z2: 3.4, y1: 3.5, y2: 4.4 });
    }
    tree(-49, 5, "#ffb8c5"); tree(-37.5, 5, "#8fd8a8", 0.95); tree(-49, 11, "#8fd8a8");
    tree(49, 5, "#8fd8a8"); tree(37.5, 5, "#ffb8c5", 0.95); tree(49, 11, "#ffb8c5");
    lamp(-43, 11.5); lamp(43, 11.5); lamp(-37, 17.8); lamp(37, 17.8);

    // ---- 본사 건물 단계: 반지하 간판 → 작은 사무실 → 중형 빌딩 → 대형 사옥 ----
    // 연습실/사무실 뒤 북쪽에 타워가 단계별로 자란다. 이사하면 실제로 건물이 커진다.
    const buildingGroups: THREE.Group[] = [];
    const officeSigns: THREE.Mesh[] = [];
    {
      const tower = (h: number, w: number, color: string, sign: string, signBg: string) => {
        const g = new THREE.Group();
        const body = box(w, h, 5, color, 0, h / 2, -19.6, 0.85);
        body.castShadow = false;
        g.add(body);
        const roof = box(w + 0.6, 0.4, 5.6, signBg, 0, h + 0.2, -19.6, 0.8);
        roof.castShadow = false;
        g.add(roof);
        const sp = signPlane(sign, Math.min(w - 1, 9), 1.25, signBg, "#ffffff", 52);
        sp.position.set(0, h - 0.95, -17.02);
        g.add(sp);
        for (let r = 0; r < Math.floor((h - 2.2) / 1.8); r++) {
          for (let c = 0; c < Math.floor(w / 1.9); c++) {
            const win = mesh(new THREE.PlaneGeometry(1.15, 1.0),
              new THREE.MeshStandardMaterial({ color: "#bfe8ff", roughness: 0.2, emissive: "#ffd98a", emissiveIntensity: 0.4 }),
              -w / 2 + 1.25 + c * 1.9, 1.9 + r * 1.8, -17.06, false);
            g.add(win);
          }
        }
        g.visible = false;
        world.add(g);
        buildingGroups.push(g);
        registerOccluder([g], { x1: -w / 2, z1: -22.4, x2: w / 2, z2: -16.9, y1: 0, y2: h + 0.45 });
        return g;
      };
      // 0 반지하: 건물 없이 지하 입구 간판과 계단만
      const basement = new THREE.Group();
      const bSign = signPlane("반지하 연습실", 4.6, 1.0, "#5c4a58", "#ffd166", 52);
      bSign.position.set(0, 1.7, -17.4);
      basement.add(bSign);
      basement.add(cyl(0.08, 0.08, 1.7, "#3b4a6b", -2.1, 0.85, -17.4, 0.5));
      basement.add(cyl(0.08, 0.08, 1.7, "#3b4a6b", 2.1, 0.85, -17.4, 0.5));
      for (let i = 0; i < 4; i++) {
        basement.add(box(3.2 - i * 0.3, 0.16, 0.55, "#9a8a9a", 0, 0.08 + i * 0.02, -18.3 - i * 0.5, 0.9));
      }
      basement.visible = false;
      world.add(basement);
      buildingGroups.push(basement);
      registerOccluder([basement], { x1: -2.4, z1: -20.2, x2: 2.4, z2: -17.1, y1: 0, y2: 2.25 });
      tower(6.2, 13, "#e8f4ee", "작은 사무실", "#2bb3a3"); // 1
      tower(11.5, 16, "#e3e9fb", "중형 빌딩", "#6366f1"); // 2
      tower(17.5, 19, "#2e3a5c", "대형 사옥 ★", "#ff5a76"); // 3
      // 사무실 간판도 단계별로 바뀐다
      for (const [txt, bg] of [["반지하 사무실", "#5c4a58"], ["사무실", "#2bb3a3"], ["기획사 본사", "#6366f1"], ["대형 사옥", "#ff5a76"]] as [string, string][]) {
        const sp = signPlane(txt, 3.6, 1.0, bg);
        sp.position.set(11.5, 2.75, -4.72);
        sp.visible = false;
        world.add(sp);
        registerOccluder([sp], { x1: 9.7, z1: -4.85, x2: 13.3, z2: -4.6, y1: 2.25, y2: 3.25 });
        officeSigns.push(sp);
      }
    }


    // ---- 한강공원 · 포토존 · 축제 배너 (신규 구역) ----
    floorPlane(13.5, 9.6, -27, -10.6, 0.024, mat("#cdeed3", 0.95));
    floorPlane(3.2, 9.6, -27, -10.6, 0.03, mat("#f2e4d8", 0.95));
    {
      const pond = cyl(2.05, 2.2, 0.22, "#7fd4f7", -30.6, 0.11, -12.8, 0.2);
      world.add(pond);
      circles.push({ x: -30.6, z: -12.8, r: 2.3 });
      const jet = cyl(0.04, 0.12, 0.95, "#c9f2ff", -30.6, 0.68, -12.8, 0.1);
      world.add(jet);
      animated.push({ obj: jet, fn: (t) => { jet.scale.y = 1 + Math.sin(t * 4.5) * 0.16; } });
      // 포토존 아치
      for (const px of [-28.7, -25.3]) {
        world.add(cyl(0.13, 0.13, 3.5, "#ff5a76", px, 1.75, -8.3, 0.55));
        circles.push({ x: px, z: -8.3, r: 0.32 });
        world.add(ball(0.3, "#ffd166", px, 3.62, -8.3, 0.4));
      }
      const archSign = signPlane("★ 포토존 ★", 3.9, 0.9, "#ff5a76", "#ffffff", 56);
      archSign.position.set(-27, 3.45, -8.3);
      world.add(archSign);
      registerOccluder([archSign], { x1: -28.95, z1: -8.5, x2: -25.05, z2: -8.1, y1: 3.0, y2: 3.9 });
      const heartDeco = mesh(new THREE.TorusGeometry(0.55, 0.14, 10, 28), mat("#ff7d9c", 0.5, 0.3), -27, 2.35, -8.45, false);
      world.add(heartDeco);
      animated.push({ obj: heartDeco, fn: (t) => { heartDeco.rotation.y = Math.sin(t * 1.4) * 0.35; } });
      // 피크닉 매트 + 바구니
      const blanket = mesh(new THREE.PlaneGeometry(2.6, 2.0), mat("#ffb8c5", 0.95), -23.6, 0.04, -12.4, false, true);
      blanket.rotation.x = -Math.PI / 2;
      world.add(blanket);
      world.add(box(0.7, 0.45, 0.5, "#c98a5a", -23.6, 0.24, -12.4, 0.8));
      // 축제 배너 + 랜턴 줄 (월별 축제 색 반영)
      for (const px of [-31.5, -22.5]) {
        world.add(cyl(0.08, 0.08, 3.6, "#5c4a58", px, 1.8, -14.3, 0.55));
        circles.push({ x: px, z: -14.3, r: 0.3 });
      }
      const bannerMat = new THREE.MeshStandardMaterial({ color: "#ff9eb5", roughness: 0.7 });
      festivalLanternMats.push(bannerMat);
      const banner = mesh(new THREE.PlaneGeometry(8.6, 0.95), bannerMat, -27, 3.15, -14.3, false);
      world.add(banner);
      const bannerSign = signPlane("축제", 2.2, 0.8, "#2b2430", "#ffd166", 64);
      bannerSign.position.set(-27, 3.15, -14.22);
      world.add(bannerSign);
      for (let i = 0; i < 9; i++) {
        const lm = new THREE.MeshStandardMaterial({
          color: i % 2 ? "#ffd166" : "#ff9eb5", roughness: 0.5,
          emissive: new THREE.Color(i % 2 ? "#ffd166" : "#ff9eb5"), emissiveIntensity: 0.55,
        });
        festivalLanternMats.push(lm);
        const lantern = mesh(new THREE.SphereGeometry(0.21, 16, 12), lm, -31 + i * 1.0, 2.45 - Math.sin((i / 8) * Math.PI) * 0.28, -14.3, false);
        lantern.scale.y = 1.2;
        world.add(lantern);
      }
      // 공원 벤치
      for (const bx of [-24.2, -29.8]) {
        addBox(world, box(2.2, 0.14, 0.65, "#a9714b", bx, 0.5, -6.9, 0.8), true);
        world.add(box(0.14, 0.5, 0.55, "#5c4a58", bx - 0.9, 0.25, -6.9, 0.7));
        world.add(box(0.14, 0.5, 0.55, "#5c4a58", bx + 0.9, 0.25, -6.9, 0.7));
      }
    }
    tree(-32, -7.2, "#ffb8c5", 1.15); tree(-22.2, -8.6, "#ffb8c5", 1.05);
    tree(-22.4, -13.8, "#8fd8a8", 0.95); tree(-32.2, -14.6, "#ffb8c5", 0.9);
    lamp(-27, -5.9);

    // 북쪽 스카이라인 + 구름
    const skyColors = ["#e8d8f2", "#d8e8f7", "#f7e3d3", "#e3f2e0", "#f9dce4"];
    for (let i = 0; i < 17; i++) {
      const hgt = 7 + ((i * 37) % 9);
      const bx = -36 + i * 4.5, bz = -23 - (i % 3) * 2.5;
      const b = box(4.6, hgt, 3.5, skyColors[i % skyColors.length] ?? "#e8d8f2", bx, hgt / 2, bz, 0.95);
      b.castShadow = false;
      world.add(b);
      registerOccluder([b], { x1: bx - 2.3, z1: bz - 1.75, x2: bx + 2.3, z2: bz + 1.75, y1: 0, y2: hgt });
    }
    const clouds: THREE.Group[] = [];
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Group();
      const cm = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, transparent: true, opacity: 0.92 });
      for (let j = 0; j < 4; j++) {
        const s = mesh(new THREE.SphereGeometry(1.3 - j * 0.18, 18, 14), cm, j * 1.25 - 1.8, (j % 2) * 0.35, 0, false);
        s.scale.y = 0.55;
        c.add(s);
      }
      c.position.set(-26 + i * 10, 13.5 + (i % 3) * 1.6, -26 - (i % 2) * 5);
      scene.add(c);
      clouds.push(c);
    }
    // 남쪽 울타리 화단
    for (let i = 0; i < 20; i++) {
      const hedge = ball(0.85, i % 2 ? "#7fc98f" : "#95d8a4", -34 + i * 3.65, 0.55, 30.6, 0.9);
      hedge.scale.y = 0.75;
      world.add(hedge);
    }
    for (let i = 0; i < 15; i++) {
      const hgt = 6 + ((i * 41) % 8);
      const bx = -33 + i * 4.8;
      const bz = 36 + (i % 3) * 2.5;
      const b = box(4.8, hgt, 3.5, skyColors[(i + 2) % skyColors.length] ?? "#e8d8f2", bx, hgt / 2, bz, 0.95);
      b.castShadow = false;
      world.add(b);
      registerOccluder([b], { x1: bx - 2.4, z1: bz - 1.75, x2: bx + 2.4, z2: bz + 1.75, y1: 0, y2: hgt });
    }

    // ---- 상호작용 링 + 목표 빔 + 탭 마커 ----
    const ring = mesh(new THREE.RingGeometry(0.85, 1.05, 40),
      new THREE.MeshBasicMaterial({ color: "#ff5a76", transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
      0, 0.06, 0, false);
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 5;
    ring.visible = false;
    scene.add(ring);
    const beam = mesh(new THREE.CylinderGeometry(0.55, 0.85, 7, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: "#ffd166", transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      0, 3.5, 0, false);
    beam.renderOrder = 4;
    scene.add(beam);
    const tapMarker = mesh(new THREE.RingGeometry(0.32, 0.45, 32),
      new THREE.MeshBasicMaterial({ color: "#2bb3a3", transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
      0, 0.07, 0, false);
    tapMarker.rotation.x = -Math.PI / 2;
    tapMarker.renderOrder = 5;
    tapMarker.visible = false;
    scene.add(tapMarker);

    // ---- 날씨 파티클 (비/눈) + 밤하늘 별 ----
    const precipCount = 650;
    const precipPos = new Float32Array(precipCount * 3);
    for (let i = 0; i < precipCount; i++) {
      precipPos[i * 3] = (Math.random() - 0.5) * 46;
      precipPos[i * 3 + 1] = Math.random() * 18;
      precipPos[i * 3 + 2] = (Math.random() - 0.5) * 46;
    }
    const precipGeo = new THREE.BufferGeometry();
    precipGeo.setAttribute("position", new THREE.BufferAttribute(precipPos, 3));
    const precipMat = new THREE.PointsMaterial({ color: "#bfe3ff", size: 0.14, transparent: true, opacity: 0.75, depthWrite: false });
    const precip = new THREE.Points(precipGeo, precipMat);
    precip.visible = false;
    precip.frustumCulled = false;
    scene.add(precip);
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 130;
      starPos[i * 3 + 1] = 22 + Math.random() * 26;
      starPos[i * 3 + 2] = -45 + Math.random() * 70;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: "#ffffff", size: 0.32, transparent: true, opacity: 0, depthWrite: false });
    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    scene.add(stars);
    const moon = ball(1.7, "#fff6d8", -24, 24, -42, 0.4);
    (moon.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.9;
    moon.castShadow = false;
    scene.add(moon);

    // ---- 파티클 풀 ----
    const glyphTex = {
      note: glyphTexture("♪", "#ff5a76"),
      heart: glyphTexture("♥", "#ff7d9c"),
      star: glyphTexture("✦", "#f5a623"),
      zzz: glyphTexture("Z", "#7c9cff"),
    };
    interface Particle { sp: THREE.Sprite; vel: THREE.Vector3; life: number; max: number }
    const particles: Particle[] = [];
    for (let i = 0; i < 70; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTex.star, transparent: true, depthWrite: false, opacity: 0 }));
      sp.scale.setScalar(0.42);
      sp.visible = false;
      sp.renderOrder = 9;
      scene.add(sp);
      particles.push({ sp, vel: new THREE.Vector3(), life: 0, max: 1 });
    }
    let particleIdx = 0;
    const spawnParticle = (kind: keyof typeof glyphTex, x: number, y: number, z: number, spread = 0.35) => {
      const p = particles[particleIdx++ % particles.length];
      if (!p) return;
      const m = p.sp.material as THREE.SpriteMaterial;
      m.map = glyphTex[kind];
      m.opacity = 0.95;
      p.sp.position.set(x + (Math.random() - 0.5) * spread * 2, y, z + (Math.random() - 0.5) * spread * 2);
      p.sp.scale.setScalar(kind === "zzz" ? 0.5 : 0.36 + Math.random() * 0.22);
      p.vel.set((Math.random() - 0.5) * 0.5, 0.85 + Math.random() * 0.5, (Math.random() - 0.5) * 0.5);
      p.life = 0;
      p.max = 1.5 + Math.random() * 0.7;
      p.sp.visible = true;
    };

    // ---- 가림 반투명 자동 등록 ----
    // 건물·벽은 위에서 명시적으로 등록했지만, 가구·파라솔·배너·아치 기둥처럼
    // 등록을 빠뜨린 구조물이 캐릭터를 가리는 일이 없도록 정적 월드 전체를 한 번 훑어
    // 키가 있는 메시는 전부 가림 대상으로 등록한다 (바닥·낮은 소품·반투명 효과 제외).
    {
      world.updateMatrixWorld(true);
      const pending: THREE.Mesh[] = [];
      world.traverse((o) => { if (o instanceof THREE.Mesh) pending.push(o); });
      const bb = new THREE.Box3();
      const size = new THREE.Vector3();
      for (const m of pending) {
        if (occluderMeshes.has(m)) continue;
        const material = m.material as THREE.MeshStandardMaterial;
        if (!(material instanceof THREE.MeshStandardMaterial)) continue;
        if (material.transparent && material.opacity < 0.99) continue; // 분수 물줄기 등 효과
        bb.setFromObject(m);
        if (bb.isEmpty()) continue;
        bb.getSize(size);
        if (size.y < 0.5 || bb.max.y < 0.95) continue; // 바닥·침대·낮은 소품은 가리지 않는다
        if (size.x > 25 || size.z > 25) continue;
        const festIdx = festivalLanternMats.indexOf(material);
        registerOccluder([m], {
          x1: bb.min.x, z1: bb.min.z, x2: bb.max.x, z2: bb.max.z,
          y1: bb.min.y, y2: bb.max.y,
        });
        // 축제 색 변경이 복제된 재질에도 닿도록 참조를 교체한다
        if (festIdx >= 0) festivalLanternMats[festIdx] = m.material as THREE.MeshStandardMaterial;
      }
    }

    // ---- 캐릭터들 ----
    const player = buildCharacter(
      { hair: "#2b2430", outfit: "#2e3a5c", style: 1, skin: "#ffe3d3", gender: "male" }, "player", "대표님", "#2e3a5c");
    player.root.position.set(0, 0, 2.7);
    scene.add(player.root);
    const memberRigs = new Map<string, Rig>();
    const memberLookKeys = new Map<string, string>();
    const memberAgents = new Map<string, AgentPath>();
    const memberActivities = new Map<string, Activity>(); // 파티클(Zzz 등) 판정용 현재 행동
    let candidateRig: Rig | null = null;
    let candidateKey = "";
    // NPC_DEFS 순서와 맞춤: 민준·도윤·태양·준호·강민·서준은 남자 외형
    const npcLooks: Look[] = [
      { hair: "#4a3428", outfit: "#3b82f6", style: 0, skin: "#ffd9c4", gender: "male" },
      { hair: "#b5651d", outfit: "#2bb3a3", style: 2, skin: "#ffe3d3", gender: "female" },
      { hair: "#2b2430", outfit: "#f59e0b", style: 1, skin: "#f7c8a8", gender: "male" },
      { hair: "#7c5cff", outfit: "#ec4899", style: 3, skin: "#ffe9dc", gender: "female" },
      { hair: "#2b3a5c", outfit: "#14b8a6", style: 3, skin: "#ffd9c4", gender: "male" },
      { hair: "#c98a2d", outfit: "#f97316", style: 1, skin: "#ffe3d3", gender: "female" },
      { hair: "#4a4a4a", outfit: "#6366f1", style: 1, skin: "#f7c8a8", gender: "male" },
      { hair: "#d94f70", outfit: "#ffd166", style: 3, skin: "#ffe9dc", gender: "female" },
      { hair: "#3b2a35", outfit: "#2b2430", style: 2, skin: "#ffd9c4", gender: "male" },
      { hair: "#6b4226", outfit: "#0ea5e9", style: 0, skin: "#ffe3d3", gender: "male" },
      { hair: "#d94f70", outfit: "#f59e0b", style: 0, skin: "#ffe9dc", gender: "female" },
    ];
    // NPC 생활 패턴: 구역 웨이포인트를 오가며 가끔 멈춰 말풍선
    const npcRoutes: { x: number; z: number }[][] = [
      [{ x: -2, z: 20.8 }, { x: 2.5, z: 20.8 }, { x: 1, z: 18.6 }],
      [{ x: -45.5, z: 8.5 }, { x: -40.5, z: 8.5 }, { x: -43, z: 5.2 }], // 하늘 대학로
      [{ x: 10, z: 20.5 }, { x: 16, z: 20.5 }, { x: 13, z: 18.8 }],
      [{ x: -8, z: 4.6 }, { x: 8, z: 4.6 }, { x: 0, z: 1.6 }],
      [{ x: -15, z: -2.5 }, { x: -8, z: -2.5 }, { x: -11.5, z: 1.2 }],
      [{ x: 18, z: 4.6 }, { x: 12, z: 4.6 }, { x: 16, z: 1.8 }],
      [{ x: 8, z: -2.5 }, { x: 15, z: -2.5 }, { x: 11.5, z: 1.2 }],
      [{ x: -14, z: 20.5 }, { x: -8, z: 20.5 }, { x: -11, z: 18.8 }],
      [{ x: 23, z: 20.5 }, { x: 29, z: 20.5 }, { x: 26, z: 18.8 }],
      [{ x: -27, z: -6.6 }, { x: -24.5, z: -10.5 }, { x: -29.5, z: -10.8 }],
      [{ x: 40.5, z: 8.5 }, { x: 45.5, z: 8.5 }, { x: 43, z: 5.2 }], // 라희 성수동
    ];
    // NPC 밤 귀가처: 각자 일터/집 건물 문 앞까지 걸어가 들어가고 아침에 다시 나온다
    const npcHomes: { x: number; z: number }[] = [
      { x: -2.5, z: 23.9 },   // 민준 카페
      { x: -46.5, z: 12.9 },  // 하늘 대학로 소극장
      { x: 13, z: 23.9 },     // 도윤 방송국
      { x: 4.8, z: 23.9 },    // 지아 의상 상점
      { x: -17.8, z: 16.9 },  // 태양 댄스학원
      { x: 24.6, z: 20.8 },   // 수민 공연장
      { x: -25.5, z: 1.15 },  // 준호 녹음실(회사 경비)
      { x: -11, z: 23.9 },    // 예나 학교
      { x: 14.6, z: 23.9 },   // 강민 방송국
      { x: -4.1, z: 23.9 },   // 서준 카페
      { x: 46.5, z: 12.9 },   // 라희 성수 팝업스토어
    ];
    const npcs = NPC_DEFS.map((def, i) => {
      const look = npcLooks[i % npcLooks.length]!;
      const rig = buildCharacter(look, "npc", def.name, "#8a7a88");
      rig.root.scale.setScalar(0.96);
      rig.root.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = false; });
      const bubble = bubbleSprite(def.line);
      bubble.position.y = 3.05;
      rig.root.add(bubble);
      const route = npcRoutes[i % npcRoutes.length]!;
      rig.root.position.set(route[0]!.x, 0, route[0]!.z);
      scene.add(rig.root);
      return {
        rig, def, bubble, route, wp: 1, wait: Math.random() * 3,
        speed: 1.5 + (i % 4) * 0.28, bubbleTimer: 4 + i * 2.7, talking: 0,
        agent: null as AgentPath | null,
        home: npcHomes[i % npcHomes.length]!,
        homeT: 0, // 0=밖, 1=집 안 (밤에 문으로 들어가 사라지는 연출)
      };
    });

    // ---- 공연 관객 (인지도만큼 모였다가 공연이 끝나면 흩어진다) ----
    // 풀 리그(멤버/NPC)보다 가벼운 피규어로 최대 55명까지. 뒷모습이 보이므로 얼굴 디테일은 생략.
    interface Fan {
      root: THREE.Group; body: THREE.Group; armL: THREE.Group; armR: THREE.Group;
      stick: THREE.Group; stickGlow: THREE.Mesh;
      seat: { x: number; z: number }; entry: { x: number; z: number };
      t: number; delay: number; phase: number; stickRatio: number; facing: number;
    }
    const fanOutfits = ["#ff9eb5", "#8fe3d4", "#c9b8ff", "#ffd166", "#7fd4f7", "#ffb59e", "#a7e8a0", "#f7a8c4"];
    const fanHairs = ["#3b2a35", "#6b4226", "#b5651d", "#4a4a4a", "#d94f70", "#2b6cb0", "#c98a2d"];
    const fanSkins = ["#ffe3d3", "#ffd9c4", "#f7c8a8", "#ffe9dc"];
    const stickColors = ["#ff5a76", "#ffd166", "#7c5cff", "#2bb3a3", "#38bdf8"];
    // 좌석: 무대 앞 5줄. 앞줄 중앙부터 채워지도록 정렬해 관객이 적을 때도 무대 앞에 모인다.
    const seats: { x: number; z: number }[] = [];
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 11; col++) {
        seats.push({
          x: (col - 5) * 1.18 + (row % 2 ? 0.34 : -0.1) + (((row * 11 + col) * 37) % 10 - 5) * 0.03,
          z: -6.65 + row * 0.98 + (((row * 11 + col) * 53) % 10 - 5) * 0.025,
        });
      }
    }
    seats.sort((a, b) => (a.z - b.z) || (Math.abs(a.x) - Math.abs(b.x)));
    const fans: Fan[] = seats.map((seat, i) => {
      const outfit = fanOutfits[i % fanOutfits.length]!;
      const hair = fanHairs[(i * 3 + 1) % fanHairs.length]!;
      const skin = fanSkins[(i * 5 + 2) % fanSkins.length]!;
      const root = new THREE.Group();
      const body = new THREE.Group();
      root.add(body);
      const shadow = mesh(new THREE.CircleGeometry(0.42, 20),
        new THREE.MeshBasicMaterial({ color: 0x3a2430, transparent: true, opacity: 0.2, depthWrite: false }), 0, 0.02, 0, false);
      shadow.rotation.x = -Math.PI / 2;
      shadow.renderOrder = 1;
      root.add(shadow);
      body.add(cyl(0.24, 0.44, 0.62, outfit, 0, 0.42, 0, 0.65)); // 치마/하의
      const torsoM = capsule(0.32, 0.3, outfit, 0, 0.98, 0, 0.65);
      torsoM.scale.set(1, 1, 0.85);
      body.add(torsoM);
      const headM = ball(0.39, skin, 0, 1.62, 0, 0.55);
      headM.scale.set(1, 0.95, 0.96);
      body.add(headM);
      const hairCap = mesh(new THREE.SphereGeometry(0.425, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.66), mat(hair, 0.55), 0, 1.68, -0.04);
      hairCap.rotation.x = -0.32;
      body.add(hairCap);
      const hairBack = capsule(0.33, 0.5, hair, 0, 1.28, -0.28, 0.55); // 뒷머리 (관객은 무대를 향해 선다)
      hairBack.scale.set(1.05, 1, 0.55);
      body.add(hairBack);
      const makeFanArm = (side: number) => {
        const sh = new THREE.Group();
        sh.position.set(0.35 * side, 1.24, 0);
        sh.add(capsule(0.1, 0.3, outfit, 0, -0.24, 0, 0.65));
        sh.add(ball(0.1, skin, 0, -0.52, 0));
        sh.rotation.z = 0.14 * side;
        body.add(sh);
        return sh;
      };
      const armL = makeFanArm(-1);
      const armR = makeFanArm(1);
      // 응원봉 (인지도가 오를수록 든 관객 비율과 빛이 커진다)
      const stick = new THREE.Group();
      const stickColor = stickColors[i % stickColors.length]!;
      stick.add(cyl(0.03, 0.03, 0.52, "#ffffff", 0, 0.18, 0, 0.4));
      const stickGlow = ball(0.17, stickColor, 0, 0.56, 0, 0.3);
      stickGlow.material = new THREE.MeshStandardMaterial({
        color: stickColor, roughness: 0.3, emissive: new THREE.Color(stickColor), emissiveIntensity: 0.9,
      });
      stick.add(stickGlow);
      stick.position.set(0, -0.52, 0.03);
      stick.rotation.x = 0.35;
      armR.add(stick);
      root.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = false; });
      root.scale.setScalar(0.92 + ((i * 29) % 10) * 0.012);
      root.visible = false;
      scene.add(root);
      // 입장/퇴장 지점: 광장 양옆과 뒤쪽에서 걸어 들어왔다가 그쪽으로 흩어진다
      const side = i % 3;
      const entry = side === 0
        ? { x: -12.5 - (i % 5), z: seat.z + 3.5 + (i % 4) }
        : side === 1
          ? { x: 12.5 + (i % 5), z: seat.z + 3.5 + (i % 4) }
          : { x: seat.x * 1.9 + (i % 2 ? 3.5 : -3.5), z: 4.6 + (i % 4) * 0.8 };
      root.position.set(entry.x, 0, entry.z);
      return {
        root, body, armL, armR, stick, stickGlow, seat, entry,
        t: 0, delay: (i % 16) * 0.045, phase: (i * 1.37) % (Math.PI * 2),
        stickRatio: ((i * 41) % 100) / 100, facing: Math.PI,
      };
    });
    // 환호 말풍선 (인지도가 어느 정도 오르면 공연 중 떠오른다)
    const cheerBubbles = ["와아아아!", "앵콜! 앵콜!", "최고예요!!"].map((text, i) => {
      const b = bubbleSprite(text);
      b.position.set(-3.4 + i * 3.4, 3.1, -5.2 + (i % 2) * 1.1);
      b.scale.set(2.3, 0.58, 1);
      scene.add(b);
      return b;
    });

    // ---- 입력 ----
    const keys = new Set<string>();
    let tapTarget: { x: number; z: number } | null = null;
    let currentPrompt: InteractPrompt | null = null;
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if ((k === "e" || k === " ") && currentPrompt && !propsRef.current.paused) {
        propsRef.current.onInteract(currentPrompt.id);
        return;
      }
      keys.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const onPointerDown = (e: PointerEvent) => {
      if (propsRef.current.paused) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, hit)) {
        tapTarget = { x: clamp(hit.x, -49.2, 49.2), z: clamp(hit.z, -15.2, 31.2) };
        tapMarker.position.set(tapTarget.x, 0.07, tapTarget.z);
        tapMarker.visible = true;
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);

    const resize = () => {
      const w = container.clientWidth || 390;
      const h = container.clientHeight || 600;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const collide = (pos: THREE.Vector3, radius: number) => {
      pos.x = clamp(pos.x, -49.4, 49.4);
      pos.z = clamp(pos.z, -15.1, 31.4);
      for (const c of colliders) {
        const nx = clamp(pos.x, c.x1, c.x2);
        const nz = clamp(pos.z, c.z1, c.z2);
        const dx = pos.x - nx, dz = pos.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          if (d2 > 0.0001) {
            const d = Math.sqrt(d2);
            pos.x = nx + (dx / d) * radius;
            pos.z = nz + (dz / d) * radius;
          } else {
            const pushL = pos.x - c.x1, pushR = c.x2 - pos.x, pushT = pos.z - c.z1, pushB = c.z2 - pos.z;
            const m = Math.min(pushL, pushR, pushT, pushB);
            if (m === pushL) pos.x = c.x1 - radius;
            else if (m === pushR) pos.x = c.x2 + radius;
            else if (m === pushT) pos.z = c.z1 - radius;
            else pos.z = c.z2 + radius;
          }
        }
      }
      for (const c of circles) {
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const d = Math.hypot(dx, dz);
        const min = c.r + radius;
        if (d < min && d > 0.001) {
          pos.x = c.x + (dx / d) * min;
          pos.z = c.z + (dz / d) * min;
        }
      }
    };
    const groundY = (x: number, z: number) =>
      x > -6.2 && x < 6.2 && z > -15.5 && z < -7.9 ? 0.45 : 0;

    // ---- 길찾기: 충돌체 기반 그리드 A* (NPC/멤버가 벽·건물·오브젝트에 걸리지 않게) ----
    const NAV = { x0: -50, z0: -16, cell: 0.5, w: 201, h: 97, radius: 0.42 };
    const pointBlocked = (x: number, z: number, r = NAV.radius) =>
      colliders.some((c) => x > c.x1 - r && x < c.x2 + r && z > c.z1 - r && z < c.z2 + r) ||
      circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + r);
    const navBlocked = new Uint8Array(NAV.w * NAV.h);
    for (let j = 0; j < NAV.h; j++) {
      for (let i = 0; i < NAV.w; i++) {
        if (pointBlocked(NAV.x0 + i * NAV.cell, NAV.z0 + j * NAV.cell)) navBlocked[j * NAV.w + i] = 1;
      }
    }
    const cellOf = (x: number, z: number) => ({
      i: clamp(Math.round((x - NAV.x0) / NAV.cell), 0, NAV.w - 1),
      j: clamp(Math.round((z - NAV.z0) / NAV.cell), 0, NAV.h - 1),
    });
    const cellCenter = (i: number, j: number) => ({ x: NAV.x0 + i * NAV.cell, z: NAV.z0 + j * NAV.cell });
    const nearestFreeCell = (i0: number, j0: number) => {
      if (!navBlocked[j0 * NAV.w + i0]) return { i: i0, j: j0 };
      for (let ring = 1; ring <= 14; ring++) {
        for (let dj = -ring; dj <= ring; dj++) {
          for (let di = -ring; di <= ring; di++) {
            if (Math.max(Math.abs(di), Math.abs(dj)) !== ring) continue;
            const i = i0 + di, j = j0 + dj;
            if (i < 0 || j < 0 || i >= NAV.w || j >= NAV.h) continue;
            if (!navBlocked[j * NAV.w + i]) return { i, j };
          }
        }
      }
      return { i: i0, j: j0 };
    };
    const lineOfSight = (ax: number, az: number, bx: number, bz: number) => {
      const dist = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(dist / 0.2));
      for (let sIdx = 1; sIdx < steps; sIdx++) {
        const t = sIdx / steps;
        if (pointBlocked(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
      }
      return true;
    };
    const findPath = (sx: number, sz: number, tx: number, tz: number): { x: number; z: number }[] => {
      if (lineOfSight(sx, sz, tx, tz) && !pointBlocked(tx, tz)) return [{ x: tx, z: tz }];
      const startC = cellOf(sx, sz);
      const goalC = cellOf(tx, tz);
      const start = nearestFreeCell(startC.i, startC.j);
      const goal = nearestFreeCell(goalC.i, goalC.j);
      const startIdx = start.j * NAV.w + start.i;
      const goalIdx = goal.j * NAV.w + goal.i;
      const gScore = new Float32Array(NAV.w * NAV.h).fill(Infinity);
      const came = new Int32Array(NAV.w * NAV.h).fill(-1);
      const closed = new Uint8Array(NAV.w * NAV.h);
      const heap: number[] = [startIdx];
      const fScore = new Float32Array(NAV.w * NAV.h).fill(Infinity);
      const heuristic = (idx: number) => {
        const i = idx % NAV.w, j = Math.floor(idx / NAV.w);
        return Math.hypot(i - goal.i, j - goal.j);
      };
      gScore[startIdx] = 0;
      fScore[startIdx] = heuristic(startIdx);
      const heapPush = (idx: number) => {
        heap.push(idx);
        let c = heap.length - 1;
        while (c > 0) {
          const parent = Math.floor((c - 1) / 2);
          if ((fScore[heap[parent]!] ?? Infinity) <= (fScore[heap[c]!] ?? Infinity)) break;
          [heap[parent], heap[c]] = [heap[c]!, heap[parent]!];
          c = parent;
        }
      };
      const heapPop = (): number => {
        const top = heap[0]!;
        const last = heap.pop()!;
        if (heap.length > 0) {
          heap[0] = last;
          let c = 0;
          for (;;) {
            const l = c * 2 + 1, r = l + 1;
            let smallest = c;
            if (l < heap.length && (fScore[heap[l]!] ?? Infinity) < (fScore[heap[smallest]!] ?? Infinity)) smallest = l;
            if (r < heap.length && (fScore[heap[r]!] ?? Infinity) < (fScore[heap[smallest]!] ?? Infinity)) smallest = r;
            if (smallest === c) break;
            [heap[smallest], heap[c]] = [heap[c]!, heap[smallest]!];
            c = smallest;
          }
        }
        return top;
      };
      const dirs: [number, number, number][] = [
        [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
        [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
      ];
      let found = false;
      while (heap.length > 0) {
        const cur = heapPop();
        if (closed[cur]) continue;
        closed[cur] = 1;
        if (cur === goalIdx) { found = true; break; }
        const ci = cur % NAV.w, cj = Math.floor(cur / NAV.w);
        for (const [di, dj, cost] of dirs) {
          const ni = ci + di, nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= NAV.w || nj >= NAV.h) continue;
          const nIdx = nj * NAV.w + ni;
          if (navBlocked[nIdx] || closed[nIdx]) continue;
          // 대각선 모서리 끼임 방지
          if (di !== 0 && dj !== 0 && (navBlocked[cj * NAV.w + ni] || navBlocked[nj * NAV.w + ci])) continue;
          const tentative = (gScore[cur] ?? Infinity) + cost;
          if (tentative < (gScore[nIdx] ?? Infinity)) {
            gScore[nIdx] = tentative;
            fScore[nIdx] = tentative + heuristic(nIdx);
            came[nIdx] = cur;
            heapPush(nIdx);
          }
        }
      }
      if (!found) return [{ x: tx, z: tz }];
      const cells: { x: number; z: number }[] = [];
      let cur = goalIdx;
      while (cur !== -1 && cur !== startIdx) {
        cells.push(cellCenter(cur % NAV.w, Math.floor(cur / NAV.w)));
        cur = came[cur]!;
      }
      cells.reverse();
      // 목적지가 막혀 있지 않으면 정확한 지점으로 마무리
      if (!pointBlocked(tx, tz)) cells.push({ x: tx, z: tz });
      // 시야가 닿는 구간은 직선으로 단축 (부드러운 우회)
      const smoothed: { x: number; z: number }[] = [];
      let from = { x: sx, z: sz };
      let idx = 0;
      while (idx < cells.length) {
        let furthest = idx;
        for (let k = cells.length - 1; k > idx; k--) {
          if (lineOfSight(from.x, from.z, cells[k]!.x, cells[k]!.z)) { furthest = k; break; }
        }
        smoothed.push(cells[furthest]!);
        from = cells[furthest]!;
        idx = furthest + 1;
      }
      return smoothed;
    };

    interface AgentPath {
      destKey: string; path: { x: number; z: number }[]; idx: number;
      stuckTime: number; lastX: number; lastZ: number; repaths: number;
      progressTime: number; bestWpDist: number;
    }
    const makeAgent = (): AgentPath => ({
      destKey: "", path: [], idx: 0, stuckTime: 0, lastX: 0, lastZ: 0, repaths: 0,
      progressTime: 0, bestWpDist: Infinity,
    });
    // 막힘 해소: 같은 경로 재계산은 같은 자리에서 다시 막힌다. 옆으로 비켜서는
    // 우회 지점을 먼저 찍고 거기서 다시 경로를 잡는다 (광고판+가로등 뒤 장시간 정지 방지).
    // 그래도 반복해서 막히면 경로를 따라 조금 앞선 빈 지점으로 옮겨 확실히 빠져나온다.
    const sidestep = (agent: AgentPath, pos: THREE.Vector3, tx: number, tz: number) => {
      agent.repaths += 1;
      if (agent.repaths >= 3) {
        // 마지막 수단: 새 경로를 잡아 그 경로 위 약 2.2 앞의 빈 지점으로 이동한다.
        // 반복될 때마다 경로를 더 전진하므로 결국 목적지에 닿는 것이 보장된다.
        const path = findPath(pos.x, pos.z, tx, tz);
        let remain = 2.2;
        let from = { x: pos.x, z: pos.z };
        for (const wp of path) {
          const seg = Math.hypot(wp.x - from.x, wp.z - from.z);
          if (seg >= remain && seg > 0.001) {
            const cand = {
              x: from.x + ((wp.x - from.x) / seg) * remain,
              z: from.z + ((wp.z - from.z) / seg) * remain,
            };
            if (!pointBlocked(cand.x, cand.z)) { pos.x = cand.x; pos.z = cand.z; }
            break;
          }
          remain -= seg;
          from = wp;
          if (!pointBlocked(wp.x, wp.z)) { pos.x = wp.x; pos.z = wp.z; }
        }
        agent.repaths = 0;
        agent.path = findPath(pos.x, pos.z, tx, tz);
        agent.idx = 0;
      } else {
        const toTarget = Math.atan2(tx - pos.x, tz - pos.z);
        let best: { x: number; z: number } | null = null;
        let bestScore = Infinity;
        for (let k = 0; k < 12; k++) {
          // 좌우 번갈아 시도해 한쪽 벽에 계속 붙는 경우를 피한다
          const dir = (k % 2 === 0 ? 1 : -1) * (Math.PI / 2 + Math.floor(k / 2) * (Math.PI / 7));
          const cand = { x: pos.x + Math.sin(toTarget + dir) * 1.45, z: pos.z + Math.cos(toTarget + dir) * 1.45 };
          if (cand.x < -49.2 || cand.x > 49.2 || cand.z < -15.0 || cand.z > 31.2) continue;
          if (pointBlocked(cand.x, cand.z)) continue;
          if (!lineOfSight(pos.x, pos.z, cand.x, cand.z)) continue;
          const score = Math.hypot(tx - cand.x, tz - cand.z) + (k % 2 === agent.repaths % 2 ? 0 : 0.6);
          if (score < bestScore) { bestScore = score; best = cand; }
        }
        if (best) {
          agent.path = [best, ...findPath(best.x, best.z, tx, tz)];
          agent.idx = 0;
        } else {
          agent.path = findPath(pos.x, pos.z, tx, tz);
          agent.idx = 0;
        }
      }
      agent.stuckTime = 0;
      agent.progressTime = 0;
      agent.bestWpDist = Infinity;
      agent.lastX = pos.x;
      agent.lastZ = pos.z;
    };
    // 경로를 따라 이동. 막힘 판정은 목적지 직선 거리가 아니라 현재 웨이포인트까지의
    // 거리로 한다 — 건물을 돌아가는 정상 우회(직선 거리가 잠시 멀어짐)를 막힘으로
    // 오인해 옆으로 튀는 일을 막는다. arriveDist는 침대·문 앞처럼 목적지 자체가
    // 충돌체 안이라 정확히 설 수 없는 자리용 도착 허용 거리다.
    const steerAgent = (
      agent: AgentPath, pos: THREE.Vector3, tx: number, tz: number,
      speed: number, dt: number, destKey: string, arriveDist = 0.45,
    ): { arrived: boolean; mx: number; mz: number } => {
      if (agent.destKey !== destKey) {
        agent.destKey = destKey;
        agent.path = findPath(pos.x, pos.z, tx, tz);
        agent.idx = 0;
        agent.stuckTime = 0;
        agent.repaths = 0;
        agent.progressTime = 0;
        agent.bestWpDist = Infinity;
        agent.lastX = pos.x;
        agent.lastZ = pos.z;
      }
      while (agent.idx < agent.path.length) {
        const wp = agent.path[agent.idx]!;
        if (Math.hypot(wp.x - pos.x, wp.z - pos.z) < 0.34) {
          agent.idx += 1;
          agent.bestWpDist = Infinity;
          agent.progressTime = 0;
        } else break;
      }
      if (agent.idx >= agent.path.length) {
        // 도착 후 겹침 분리 등으로 밀려났으면 다시 경로를 잡아 돌아온다
        if (Math.hypot(tx - pos.x, tz - pos.z) <= arriveDist) {
          return { arrived: true, mx: 0, mz: 0 };
        }
        agent.path = findPath(pos.x, pos.z, tx, tz);
        agent.idx = 0;
        agent.bestWpDist = Infinity;
        agent.progressTime = 0;
        if (agent.path.length === 0) return { arrived: true, mx: 0, mz: 0 };
      }
      const wp = agent.path[agent.idx]!;
      const dx = wp.x - pos.x, dz = wp.z - pos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const step = Math.min(dist, speed * dt);
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      collide(pos, NAV.radius);
      const moved = Math.hypot(pos.x - agent.lastX, pos.z - agent.lastZ);
      agent.lastX = pos.x;
      agent.lastZ = pos.z;
      if (moved < speed * dt * 0.25) agent.stuckTime += dt;
      else agent.stuckTime = Math.max(0, agent.stuckTime - dt * 2);
      // 벽에 미끄러지며 움직여도 웨이포인트에 가까워지지 않으면 막힌 것으로 본다
      const wpDist = Math.hypot(wp.x - pos.x, wp.z - pos.z);
      if (wpDist < agent.bestWpDist - 0.1) {
        agent.bestWpDist = wpDist;
        agent.progressTime = 0;
      } else {
        agent.progressTime += dt;
      }
      if (agent.stuckTime > 0.9 || agent.progressTime > 1.6) {
        sidestep(agent, pos, tx, tz);
      }
      return { arrived: false, mx: dx / dist, mz: dz / dist };
    };

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    let promptId: string | null = null;
    let particleTimer = 0;
    let lastTeleportNonce = 0;
    let wasPerforming = false;
    let perfCameraSnap = false; // 공연 시작 프레임에 카메라를 무대 시점으로 즉시 맞춘다
    let nightStartReal = 0; // 밤 시작 실제 시각 (저프레임에서도 취침이 늦어지지 않게)
    let posReportTimer = 0;
    let initialMemberSync = true;
    let lastDecorKey = "";
    let lastBillboardKey = "";
    let lastTourPosterKey = "";
    const camPos = new THREE.Vector3(0, 15, 13);
    const tmpV = new THREE.Vector3();

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      try {
        const dt = clamp((now - last) / 1000, 0.001, 0.1);
        last = now;
        elapsed += dt;
        const t = elapsed;
        const pr = propsRef.current;

        // ---- 꾸미기 적용 (인테리어/무대/축제 색) ----
        {
          const decorKey = `${pr.interiorEquipped.join(",")}|${pr.stageEquipped.light}|${pr.stageEquipped.bg}|${pr.festivalColor}|${pr.building}`;
          if (decorKey !== lastDecorKey) {
            lastDecorKey = decorKey;
            buildingGroups.forEach((g, i) => { g.visible = i === pr.building; });
            officeSigns.forEach((sp, i) => { sp.visible = i === pr.building; });
            const equipped = new Set(pr.interiorEquipped);
            for (const [id, obj] of Object.entries(decorObjects)) obj.visible = equipped.has(id);
            const wallpaper: Record<string, [string, string]> = {
              office_wall_pink: ["office", "#ffd9e3"], office_wall_navy: ["office", "#33415e"],
              practice_wall_violet: ["practice", "#c9b8ff"], practice_wall_peach: ["practice", "#ffd9b8"],
              dorm_wall_mint: ["dorm", "#b8ecd8"], dorm_wall_lavender: ["dorm", "#d9ccff"],
            };
            const wallColors: Record<string, string> = { office: "#d8f0e6", practice: "#e6dcff", dorm: "#fef3c7" };
            for (const id of equipped) {
              const wp = wallpaper[id];
              if (wp) wallColors[wp[0]] = wp[1];
            }
            for (const [room, meshes] of Object.entries(wallGroups)) {
              for (const m of meshes) (m.material as THREE.MeshStandardMaterial).color.set(wallColors[room] ?? "#ffffff");
            }
            const bg = pr.stageEquipped.bg ?? "bg_curtain";
            curtain.visible = bg === "bg_curtain";
            if (stageBackdrops.star) stageBackdrops.star.visible = bg === "bg_star";
            if (stageBackdrops.city) stageBackdrops.city.visible = bg === "bg_city";
            if (stageBackdrops.garden) stageBackdrops.garden.visible = bg === "bg_garden";
            festivalLanternMats.forEach((m, i) => {
              if (i === 0) m.color.set(pr.festivalColor);
              else if (i % 2 === 0) { m.color.set(pr.festivalColor); m.emissive.set(pr.festivalColor); }
            });
          }
        }

        // ---- CF 광고판 · 투어 포스터 동기화 (바뀔 때만 다시 그림) ----
        {
          const bb = pr.billboard;
          const bbKey = bb ? `${bb.memberName}|${bb.brand}|${bb.grade}|${bb.hair}|${bb.outfit}|${bb.skin}|${bb.daysLeft}` : "";
          if (bbKey !== lastBillboardKey) { lastBillboardKey = bbKey; drawBillboard(bb); }
          const tp = pr.tourPoster;
          const tpKey = tp ? `${tp.regionLabel}|${tp.groupName}|${tp.recent}` : "";
          if (tpKey !== lastTourPosterKey) { lastTourPosterKey = tpKey; drawTourPoster(tp); }
        }

        // ---- 멤버 리그 동기화 ----
        // 공연이 시작되는 순간 멤버는 이미 무대에 서 있어야 한다 (빈 무대 구간 방지).
        // 환영 공연처럼 패널이 닫히며 시작되는 경우도 같은 경로로 즉시 배치된다.
        const perfJustStarted = pr.performing && !wasPerforming;
        if (perfJustStarted) perfCameraSnap = true;
        wasPerforming = pr.performing;
        if (pr.night && !pr.performing) { if (!nightStartReal) nightStartReal = now; }
        else nightStartReal = 0;
        const scheduleCounts = new Map<ScheduleKey, number>();
        const seen = new Set<string>();
        pr.members.forEach((m, order) => {
          seen.add(m.id);
          const idxAmong = scheduleCounts.get(m.schedule) ?? 0;
          scheduleCounts.set(m.schedule, idxAmong + 1);
          let rig = memberRigs.get(m.id);
          const spot = memberSpot(m, idxAmong, pr.members.length, pr.performing, order, pr.night);
          const lookKey = `${m.look.hair}|${m.look.outfit}|${m.look.style}|${m.look.skin}|${genderOf(m.look)}`;
          if (rig && memberLookKeys.get(m.id) !== lookKey) {
            const oldPos = rig.root.position.clone();
            const oldFacing = rig.facing;
            scene.remove(rig.root);
            rig = buildCharacter(m.look, "idol", m.name, m.look.outfit);
            rig.root.position.copy(oldPos);
            rig.facing = oldFacing;
            rig.spawnAt = now - 1000;
            scene.add(rig.root);
            memberRigs.set(m.id, rig);
          }
          memberLookKeys.set(m.id, lookKey);
          if (!rig) {
            rig = buildCharacter(m.look, "idol", m.name, m.look.outfit);
            if (initialMemberSync) {
              rig.root.position.set(spot.x, spot.y, spot.z);
              rig.facing = spot.face;
            } else {
              // 새로 합류한 멤버는 길거리에서 걸어 들어온다
              rig.root.position.set(pr.candidateSpot.x, 0, pr.candidateSpot.z);
              rig.facing = 0;
            }
            scene.add(rig.root);
            memberRigs.set(m.id, rig);
          }
          const pos = rig.root.position;
          let agent = memberAgents.get(m.id);
          if (!agent) { agent = makeAgent(); memberAgents.set(m.id, agent); }
          if (pr.performing) {
            // 공연 중에는 매 프레임 포메이션 자리에 고정한다. 시작 순간뿐 아니라
            // 중간 합류·외형 교체·겹침 분리로 밀린 경우에도 빈 무대/자리 이탈이 없다.
            if (Math.hypot(spot.x - pos.x, spot.z - pos.z) > 0.03 || Math.abs(spot.y - pos.y) > 0.03) {
              pos.set(spot.x, spot.y, spot.z);
            }
            rig.facing = spot.face;
            agent.destKey = "";
          } else if (pr.night && nightStartReal > 0 && now - nightStartReal > 6000
            && Math.hypot(spot.x - pos.x, spot.z - pos.z) > 0.18) {
            // 밤 귀가가 길어져도 침대가 비어 있지 않게: 6초 안에 전원 침대에 눕는다
            pos.set(spot.x, spot.y, spot.z);
            rig.facing = spot.face;
            agent.destKey = "";
          }
          const finalDist = Math.hypot(spot.x - pos.x, spot.z - pos.z);
          let activity: Activity = spot.activity;
          if (finalDist > 0.18) {
            const speed = pr.performing ? 5.4 : pr.night ? 5.0 : 3.4;
            // 침대 자리는 프레임 충돌체 안이라 직접 걸어갈 수 없다. 침대 발치 복도까지
            // 걸어간 뒤 아래 블렌드로 올라가 눕는다 (동쪽 침대도 도착 판정이 닿게).
            const steerX = spot.activity === "sleep" ? (spot.x < 25.5 ? 24.6 : 25.4) : spot.x;
            const steer = steerAgent(agent, pos, steerX, spot.z, speed, dt,
              `${steerX.toFixed(2)},${spot.z.toFixed(2)}`);
            if (!steer.arrived) {
              activity = "walk";
              rig.facing = dampAngle(rig.facing, Math.atan2(steer.mx, steer.mz), 10, dt);
            } else {
              rig.facing = dampAngle(rig.facing, spot.face, 6, dt);
              if (spot.activity === "sleep") {
                // 침대 옆 복도까지 왔으면 침대 위로 올라가 눕는다 (충돌 무시 블렌드).
                // 실제로 침대에 닿기 전에는 걷는 자세를 유지하고, 닿으면 취침+Zzz.
                pos.x = damp(pos.x, spot.x, 3.2, dt);
                pos.z = damp(pos.z, spot.z, 3.2, dt);
                if (finalDist > 0.55) activity = "walk";
              }
            }
          } else {
            rig.facing = dampAngle(rig.facing, spot.face, 6, dt);
          }
          memberActivities.set(m.id, activity);
          pos.y = damp(pos.y, activity === "sleep" ? spot.y : finalDist > 0.18 ? groundY(pos.x, pos.z) : spot.y, 8, dt);
          const { pose, spin } = activityPose(activity, t, pr.performing && activity === "dance" ? 0 : rig.phase, pr.choreo);
          applyPose(rig, pose, dt);
          rig.root.rotation.y = rig.facing + spin;
          for (const [accId, group] of Object.entries(rig.accessories)) group.visible = accId === pr.accessory;
          rig.mic.visible = activity === "vocal";
          rig.flyer.visible = activity === "promo";
          rig.wand.visible = activity === "charm";
          const spawnScale = clamp((now - rig.spawnAt) / 380, 0, 1);
          rig.root.scale.setScalar((0.6 + 0.4 * (1 - Math.pow(1 - spawnScale, 3))) * rig.scaleMul);
          blink(rig, t);
          if (activity === "sleep") for (const eye of rig.eyes) eye.scale.y = 0.12; // 자는 동안 눈 감기
        });
        for (const [id, rig] of memberRigs) {
          if (!seen.has(id)) {
            scene.remove(rig.root);
            memberRigs.delete(id);
            memberAgents.delete(id);
            memberLookKeys.delete(id);
            memberActivities.delete(id);
          }
        }
        initialMemberSync = false;

        // ---- 후보 NPC ----
        const cKey = pr.candidate ? `${pr.candidate.name}|${genderOf(pr.candidate.look)}|${pr.candidate.look.hair}|${pr.candidate.look.style}|${pr.candidateSpot.x},${pr.candidateSpot.z}` : "";
        if (cKey !== candidateKey) {
          candidateKey = cKey;
          if (candidateRig) { scene.remove(candidateRig.root); candidateRig = null; }
          if (pr.candidate) {
            candidateRig = buildCharacter(pr.candidate.look, "idol", `${pr.candidate.name} · 잠재력 ?`, "#ff5a76");
            candidateRig.root.position.set(pr.candidateSpot.x, 0, pr.candidateSpot.z);
            scene.add(candidateRig.root);
          }
        }
        if (candidateRig) {
          const nearPlayer = candidateRig.root.position.distanceTo(player.root.position) < 4.5;
          const { pose } = activityPose(nearPlayer ? "talk" : "idle", t, candidateRig.phase);
          applyPose(candidateRig, pose, dt);
          const toPlayer = Math.atan2(
            player.root.position.x - candidateRig.root.position.x,
            player.root.position.z - candidateRig.root.position.z);
          candidateRig.facing = dampAngle(candidateRig.facing, nearPlayer ? toPlayer : 0.25, 6, dt);
          candidateRig.root.rotation.y = candidateRig.facing;
          const spawnScale = clamp((now - candidateRig.spawnAt) / 420, 0, 1);
          const bounce = 1 + Math.sin(spawnScale * Math.PI) * 0.18;
          candidateRig.root.scale.setScalar((0.5 + 0.5 * spawnScale) * bounce * candidateRig.scaleMul);
          blink(candidateRig, t);
        }

        // ---- 행인 NPC 생활 패턴 (밤에는 각자 집/일터로 들어가고 아침에 나온다) ----
        for (const npc of npcs) {
          const pos = npc.rig.root.position;
          let activity: Activity = "walk";
          if (pr.night) {
            npc.talking = 0;
            npc.bubble.visible = false;
            if (npc.homeT < 1) {
              npc.agent ??= makeAgent();
              const steer = steerAgent(npc.agent, pos, npc.home.x, npc.home.z, npc.speed * 1.3, dt, "home", 0.95);
              if (steer.arrived) {
                // 문 앞에서 집 안으로 들어간다 (줄어들며 사라짐)
                npc.homeT = Math.min(1, npc.homeT + dt * 2.4);
                activity = "idle";
              } else {
                npc.rig.facing = dampAngle(npc.rig.facing, Math.atan2(steer.mx, steer.mz), 8, dt);
              }
            } else {
              activity = "idle";
            }
            npc.rig.root.visible = npc.homeT < 0.98;
            npc.rig.root.scale.setScalar(0.96 * (1 - npc.homeT * 0.92));
            const { pose } = activityPose(activity, t, npc.rig.phase);
            applyPose(npc.rig, pose, dt);
            npc.rig.root.rotation.y = npc.rig.facing;
            continue;
          }
          if (npc.homeT > 0) {
            // 아침: 집에서 나와 생활 패턴 재개
            npc.homeT = Math.max(0, npc.homeT - dt * 2.4);
            npc.rig.root.visible = true;
            npc.rig.root.scale.setScalar(0.96 * (1 - npc.homeT * 0.92));
            if (npc.homeT === 0) npc.wait = 0.4;
            const { pose } = activityPose("idle", t, npc.rig.phase);
            applyPose(npc.rig, pose, dt);
            npc.rig.root.rotation.y = npc.rig.facing;
            continue;
          }
          npc.rig.root.visible = true;
          npc.rig.root.scale.setScalar(0.96);
          const target = npc.route[npc.wp % npc.route.length]!;
          if (npc.wait > 0) {
            npc.wait -= dt;
            activity = npc.talking > 0 ? "talk" : "idle";
          } else {
            npc.agent ??= makeAgent();
            const steer = steerAgent(npc.agent, pos, target.x, target.z, npc.speed, dt, `wp${npc.wp}`);
            if (steer.arrived) {
              npc.wp += 1;
              npc.wait = 2.2 + Math.random() * 4.5;
              if (Math.random() < 0.55) npc.talking = 2.6;
              activity = "idle";
            } else {
              npc.rig.facing = dampAngle(npc.rig.facing, Math.atan2(steer.mx, steer.mz), 8, dt);
            }
          }
          if (npc.talking > 0) npc.talking -= dt;
          const nearPlayer = pos.distanceTo(player.root.position) < 5.5;
          npc.bubbleTimer -= dt;
          if (npc.bubbleTimer <= 0) {
            npc.bubbleTimer = 9 + Math.random() * 9;
            npc.talking = Math.max(npc.talking, 3.2);
            if (npc.wait <= 0) npc.wait = 3.2;
          }
          npc.bubble.visible = npc.talking > 0 && nearPlayer && !pr.paused;
          if (nearPlayer && npc.wait > 0) {
            const toPlayer = Math.atan2(player.root.position.x - pos.x, player.root.position.z - pos.z);
            npc.rig.facing = dampAngle(npc.rig.facing, toPlayer, 6, dt);
          }
          const { pose } = activityPose(activity, t, npc.rig.phase);
          applyPose(npc.rig, pose, dt);
          npc.rig.root.rotation.y = npc.rig.facing;
          blink(npc.rig, t);
        }

        // ---- 공연 관객: 인지도만큼 모여들고, 끝나면 흩어져 사라진다 ----
        {
          const audienceCount = audienceCountForFame(pr.fame);
          // 환호 강도 0.15(무명, 조용한 박수) ~ 1(인지도 300+, 응원봉 물결+점프)
          const energy = clamp(0.15 + pr.fame / 300, 0.15, 1);
          const stickShare = clamp(0.2 + pr.fame / 350, 0.2, 1);
          fans.forEach((fan, i) => {
            const target = pr.performing && i < audienceCount ? 1 : 0;
            if (fan.t !== target) {
              const speed = target === 1 ? dt / 2.6 : dt / 2.1; // 모일 때보다 흩어질 때 조금 빠르게
              fan.t = clamp(fan.t + (target === 1 ? speed : -speed), 0, 1);
            }
            fan.root.visible = fan.t > 0.002;
            if (!fan.root.visible) return;
            const local = clamp((fan.t - fan.delay * 0.4) / (1 - fan.delay * 0.4), 0, 1);
            const eased = local * local * (3 - 2 * local);
            const pos = fan.root.position;
            pos.x = lerp(fan.entry.x, fan.seat.x, eased);
            pos.z = lerp(fan.entry.z, fan.seat.z, eased);
            const walking = local > 0.001 && local < 0.999;
            const arrived = local >= 0.999 && pr.performing;
            if (walking) {
              const dir = target === 1
                ? Math.atan2(fan.seat.x - fan.entry.x, fan.seat.z - fan.entry.z)
                : Math.atan2(fan.entry.x - fan.seat.x, fan.entry.z - fan.seat.z);
              fan.facing = dampAngle(fan.facing, dir, 7, dt);
              fan.body.position.y = Math.abs(Math.sin(t * 9 + fan.phase)) * 0.07;
              const swing = Math.sin(t * 9 + fan.phase) * 0.55;
              fan.armL.rotation.x = swing;
              fan.armR.rotation.x = -swing;
              fan.armL.rotation.z = -0.14;
              fan.armR.rotation.z = 0.14;
            } else if (arrived) {
              fan.facing = dampAngle(fan.facing, Math.PI, 6, dt); // 무대를 향해 선다
              const beat = t * (2.6 + energy * 3.6) + fan.phase;
              fan.body.position.y = Math.abs(Math.sin(beat)) * (0.03 + energy * 0.2);
              fan.body.rotation.z = Math.sin(beat * 0.5) * 0.05 * energy;
              // 응원봉 든 팔은 높이 흔들고, 반대 팔은 박수/흔들기 — 인지도 높을수록 격하게
              fan.armR.rotation.x = -0.4 + Math.sin(beat) * 0.35 * energy;
              fan.armR.rotation.z = 2.55 + Math.sin(beat * 1.0) * 0.45 * energy;
              fan.armL.rotation.x = -0.5 + Math.cos(beat) * 0.3 * energy;
              fan.armL.rotation.z = -(0.9 + energy * 1.5) + Math.cos(beat) * 0.35 * energy;
            } else {
              fan.body.position.y = Math.sin(t * 1.8 + fan.phase) * 0.015;
              fan.body.rotation.z = 0;
              fan.armL.rotation.x = 0;
              fan.armR.rotation.x = 0;
              fan.armL.rotation.z = -0.14;
              fan.armR.rotation.z = 0.14;
            }
            fan.root.rotation.y = fan.facing;
            fan.stick.visible = arrived && fan.stickRatio < stickShare;
            if (fan.stick.visible) {
              const glow = 0.75 + energy * 0.9 + Math.sin(t * 6 + fan.phase) * 0.25 * energy;
              (fan.stickGlow.material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
              fan.stickGlow.scale.setScalar(0.85 + energy * 0.45);
            }
          });
          // 환호 말풍선: 인지도 60부터, 높을수록 자주·많이
          cheerBubbles.forEach((b, i) => {
            const cycle = (t * (0.35 + energy * 0.4) + i * 0.37) % 1;
            b.visible = pr.performing && pr.fame >= 60 && cycle < 0.42;
            if (b.visible) b.position.y = 3.05 + Math.sin(t * 3 + i * 2) * 0.12;
          });
        }

        // ---- 구역 이동(텔레포트) ----
        if (pr.teleport && pr.teleport.nonce !== lastTeleportNonce) {
          lastTeleportNonce = pr.teleport.nonce;
          player.root.position.set(pr.teleport.x, 0, pr.teleport.z);
          tapTarget = null;
          tapMarker.visible = false;
          camPos.set(pr.teleport.x * 0.92, camPos.y, pr.teleport.z + 12.2);
          for (let i = 0; i < 10; i++) spawnParticle(i % 2 ? "star" : "heart", pr.teleport.x, 1.6, pr.teleport.z, 0.8);
        }
        posReportTimer -= dt;
        if (posReportTimer <= 0) {
          posReportTimer = 0.25;
          pr.onPlayerPos(player.root.position.x, player.root.position.z);
        }

        // ---- 플레이어 이동 ----
        let mx = 0, mz = 0;
        if (!pr.paused) {
          const joy = pr.joystickRef.current;
          mx = joy.x; mz = joy.y;
          if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
          if (keys.has("d") || keys.has("arrowright")) mx += 1;
          if (keys.has("w") || keys.has("arrowup")) mz -= 1;
          if (keys.has("s") || keys.has("arrowdown")) mz += 1;
          const mag = Math.hypot(mx, mz);
          if (mag > 0.12) {
            tapTarget = null;
            tapMarker.visible = false;
            const speed = 5.4 * Math.min(1, mag);
            mx /= mag; mz /= mag;
            player.root.position.x += mx * speed * dt;
            player.root.position.z += mz * speed * dt;
            player.facing = dampAngle(player.facing, Math.atan2(mx, mz), 14, dt);
          } else if (tapTarget) {
            // 분수 화단을 돌아가기: 경로가 원에 걸리면 옆으로 우회
            let destX = tapTarget.x, destZ = tapTarget.z;
            const fx = 0, fz = -0.6, fr = 2.65;
            const px = player.root.position.x, pz = player.root.position.z;
            const segX = tapTarget.x - px, segZ = tapTarget.z - pz;
            const segLen2 = segX * segX + segZ * segZ;
            if (segLen2 > 0.01 && Math.hypot(px - fx, pz - fz) > fr - 0.4) {
              const tt = clamp(((fx - px) * segX + (fz - pz) * segZ) / segLen2, 0, 1);
              const nearX = px + segX * tt, nearZ = pz + segZ * tt;
              if (Math.hypot(nearX - fx, nearZ - fz) < fr && tt > 0.05 && tt < 0.98) {
                const side = (px - fx) * segZ - (pz - fz) * segX > 0 ? 1 : -1;
                const segLen = Math.sqrt(segLen2);
                destX = fx + (-segZ / segLen) * fr * side;
                destZ = fz + (segX / segLen) * fr * side;
              }
            }
            const dx = destX - player.root.position.x;
            const dz = destZ - player.root.position.z;
            const dist = Math.hypot(dx, dz);
            const finalDist = Math.hypot(tapTarget.x - player.root.position.x, tapTarget.z - player.root.position.z);
            if (finalDist < 0.25) {
              tapTarget = null;
              tapMarker.visible = false;
            } else if (dist > 0.05) {
              mx = dx / dist; mz = dz / dist;
              player.root.position.x += mx * 5.4 * dt;
              player.root.position.z += mz * 5.4 * dt;
              player.facing = dampAngle(player.facing, Math.atan2(mx, mz), 14, dt);
            }
          }
        }
        collide(player.root.position, 0.48);
        player.root.position.y = damp(player.root.position.y,
          groundY(player.root.position.x, player.root.position.z), 10, dt);
        const moving = Math.hypot(mx, mz) > 0.12;
        const playerActivity: Activity = moving ? "walk" : (currentPrompt ? "talk" : "idle");
        const pp = activityPose(playerActivity, t, 0);
        applyPose(player, pp.pose, dt);
        player.root.rotation.y = player.facing;
        blink(player, t);
        if (tapMarker.visible) {
          const s = 1 + Math.sin(t * 6) * 0.18;
          tapMarker.scale.setScalar(s);
        }

        // ---- 캐릭터 겹침 분리: 최소 거리(약 0.84)를 유지하도록 서로 밀어낸다 ----
        // 공연 포메이션/취침/후보/관객 좌석은 고정 장애물로 두고, 움직이는 쪽이 비켜선다.
        {
          interface Body { pos: THREE.Vector3; weight: number; radius: number; collideR: number }
          const bodies: Body[] = [
            { pos: player.root.position, weight: 1, radius: 0.44, collideR: 0.48 },
          ];
          for (const m of pr.members) {
            const rig = memberRigs.get(m.id);
            if (!rig) continue;
            // 공연 포메이션과 밤 숙소 귀가·취침 중에는 멤버가 밀리지 않는다
            const fixed = pr.performing || pr.night || memberActivities.get(m.id) === "sleep";
            bodies.push({ pos: rig.root.position, weight: fixed ? 0 : 1, radius: 0.44, collideR: fixed ? 0 : 0.42 });
          }
          if (candidateRig) {
            bodies.push({ pos: candidateRig.root.position, weight: 0, radius: 0.42, collideR: 0 });
          }
          for (const npc of npcs) {
            if (npc.homeT > 0.4 || !npc.rig.root.visible) continue;
            bodies.push({ pos: npc.rig.root.position, weight: npc.wait > 0 ? 0.35 : 1, radius: 0.42, collideR: 0.42 });
          }
          for (const fan of fans) {
            if (!fan.root.visible) continue;
            bodies.push({ pos: fan.root.position, weight: 0, radius: 0.4, collideR: 0 });
          }
          // 한 번 밀어낸 뒤 벽 충돌로 되밀리면 다시 겹칠 수 있어, 분리와 벽 충돌을
          // 번갈아 몇 번 반복해 렌더 시점에 겹침이 남지 않게 한다.
          for (let pass = 0; pass < 3; pass++) {
            for (let i = 0; i < bodies.length; i++) {
              for (let j = i + 1; j < bodies.length; j++) {
                const a = bodies[i]!, b = bodies[j]!;
                const totalWeight = a.weight + b.weight;
                if (totalWeight === 0) continue;
                if (Math.abs(a.pos.y - b.pos.y) > 1.3) continue; // 높이가 다르면 겹친 게 아니다
                const minDist = a.radius + b.radius;
                let dx = b.pos.x - a.pos.x;
                let dz = b.pos.z - a.pos.z;
                let dist = Math.hypot(dx, dz);
                if (dist >= minDist) continue;
                if (dist < 0.001) {
                  const ang = (i * 7 + j * 13) % (Math.PI * 2);
                  dx = Math.sin(ang); dz = Math.cos(ang); dist = 1;
                }
                const push = minDist - Math.min(dist, minDist);
                const ux = dx / dist, uz = dz / dist;
                a.pos.x -= ux * push * (a.weight / totalWeight);
                a.pos.z -= uz * push * (a.weight / totalWeight);
                b.pos.x += ux * push * (b.weight / totalWeight);
                b.pos.z += uz * push * (b.weight / totalWeight);
              }
            }
            for (const body of bodies) {
              if (body.collideR > 0 && body.weight > 0) collide(body.pos, body.collideR);
            }
          }
        }

        // ---- 상호작용 감지 ----
        interface Target { id: string; label: string; x: number; z: number; r: number; bonus: number }
        const targets: Target[] = [];
        if (pr.candidate) targets.push({ id: "candidate", label: `${pr.candidate.name}에게 말 걸기`, x: pr.candidateSpot.x, z: pr.candidateSpot.z, r: 2.9, bonus: 1.2 });
        targets.push({ id: "scout", label: pr.candidate ? "다른 후보 탐색" : "길거리 후보 탐색", x: SCOUT_POS.x, z: SCOUT_POS.z, r: 3.0, bonus: 0 });
        targets.push({ id: "desk", label: "경영 데스크", x: DESK_POS.x, z: DESK_POS.z, r: 3.2, bonus: 0 });
        targets.push({ id: "mirror", label: "연습실 거울 · 스케줄", x: MIRROR_POS.x, z: MIRROR_POS.z, r: 3.6, bonus: 0 });
        targets.push({ id: "stage", label: "무대 · 데뷔/앨범", x: STAGE_POS.x, z: STAGE_POS.z, r: 3.8, bonus: 0 });
        for (const [zid, spot] of Object.entries(ZONE_SPOTS)) {
          targets.push({ id: `zone:${zid}`, label: spot.label, x: spot.x, z: spot.z, r: 3.6, bonus: 0.15 });
        }
        for (const npc of npcs) {
          if (npc.homeT > 0.4) continue; // 밤에 집에 들어간 NPC와는 대화할 수 없다
          targets.push({
            id: `npc:${npc.def.name}`, label: `${npc.def.name}(${npc.def.role})와 대화`,
            x: npc.rig.root.position.x, z: npc.rig.root.position.z, r: 2.4, bonus: 0.55,
          });
        }
        if (!pr.performing) {
          for (const m of pr.members) {
            const rig = memberRigs.get(m.id);
            if (rig) targets.push({
              id: `member:${m.id}`,
              label: pr.night ? `${m.name} 자는 모습 보기` : `${m.name}와 대화`,
              x: rig.root.position.x, z: rig.root.position.z, r: 2.3, bonus: 0.4,
            });
          }
        }
        let best: Target | null = null;
        let bestScore = Infinity;
        for (const tg of targets) {
          const d = Math.hypot(player.root.position.x - tg.x, player.root.position.z - tg.z);
          if (d < tg.r && d - tg.bonus < bestScore) { bestScore = d - tg.bonus; best = tg; }
        }
        const nextPrompt = best && !pr.paused ? { id: best.id, label: best.label } : null;
        currentPrompt = nextPrompt;
        if ((nextPrompt?.id ?? null) !== promptId) {
          promptId = nextPrompt?.id ?? null;
          pr.onPrompt(nextPrompt);
        }
        if (best && !pr.paused) {
          ring.visible = true;
          ring.position.set(best.x, groundY(best.x, best.z) + 0.07, best.z);
          ring.scale.setScalar(1 + Math.sin(t * 5) * 0.1);
        } else {
          ring.visible = false;
        }

        // ---- 목표 빔 ----
        const beamPos = pr.objective === "candidate" ? pr.candidateSpot
          : pr.objective === "scout" ? SCOUT_POS
          : pr.objective === "stage" ? STAGE_POS
          : pr.objective && ZONE_SPOTS[pr.objective] ? ZONE_SPOTS[pr.objective]! : null;
        if (beamPos && !pr.paused) {
          beam.visible = true;
          beam.position.set(beamPos.x, 3.5, beamPos.z);
          (beam.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(t * 3) * 0.05;
          beam.rotation.y = t * 0.8;
        } else {
          beam.visible = false;
        }

        // ---- 낮/밤 + 날씨 ----
        {
          const phase = pr.timePhase;
          // 태양 고도: 0.25 일출, 0.5 정오, 0.78 일몰
          const sunAngle = ((phase - 0.25) / 0.53) * Math.PI;
          const daylight = clamp(Math.sin(sunAngle), 0, 1);
          const dusk = clamp(1 - Math.abs(phase - 0.78) * 9, 0, 1) + clamp(1 - Math.abs(phase - 0.25) * 9, 0, 1);
          const night = 1 - clamp(daylight * 2.2, 0, 1);
          const cloudy = pr.weather === "cloudy" || pr.weather === "rain" || pr.weather === "snow";
          const dayBg = new THREE.Color(cloudy ? "#c8d4e2" : "#ffd9e6");
          const duskBg = new THREE.Color("#ffb37a");
          const nightBg = new THREE.Color("#232044");
          const bg = nightBg.clone().lerp(dayBg, clamp(daylight * 1.6, 0, 1)).lerp(duskBg, clamp(dusk, 0, 1) * 0.55);
          scene.background = bg;
          (scene.fog as THREE.Fog).color.copy(bg);
          sun.intensity = (0.12 + daylight * 1.85) * (cloudy ? 0.55 : 1);
          sun.position.set(
            player.root.position.x + Math.cos(sunAngle) * 26,
            6 + daylight * 24,
            player.root.position.z + 14,
          );
          sun.target.position.copy(player.root.position);
          sun.target.updateMatrixWorld();
          sun.color.set(dusk > 0.35 ? "#ffab6b" : "#ffe3c2");
          hemi.intensity = 0.32 + daylight * 0.68;
          if (dormLight) dormLight.intensity = night * 15; // 밤에는 숙소 불빛 아래서 잔다
          starMat.opacity = night * 0.95;
          moon.visible = night > 0.25;
          moon.position.x = player.root.position.x - 24;
          clouds.forEach((c) => {
            c.children.forEach((part) => {
              const m = (part as THREE.Mesh).material as THREE.MeshStandardMaterial;
              m.color.set(cloudy ? "#9aa7ba" : night > 0.5 ? "#4a4470" : "#ffffff");
              m.opacity = cloudy ? 0.98 : 0.9;
            });
          });
          // 비/눈
          const isPrecip = pr.weather === "rain" || pr.weather === "snow";
          precip.visible = isPrecip;
          if (isPrecip) {
            precipMat.color.set(pr.weather === "rain" ? "#9fd4ff" : "#ffffff");
            precipMat.size = pr.weather === "rain" ? 0.11 : 0.2;
            precipMat.opacity = pr.weather === "rain" ? 0.7 : 0.9;
            const arr = precipGeo.attributes.position!.array as Float32Array;
            const fall = pr.weather === "rain" ? 15 : 3.2;
            for (let i = 0; i < precipCount; i++) {
              arr[i * 3 + 1]! -= fall * dt * (0.75 + ((i * 37) % 10) / 22);
              if (pr.weather === "snow") arr[i * 3]! += Math.sin(t * 1.6 + i) * dt * 0.7;
              if (arr[i * 3 + 1]! < 0) {
                arr[i * 3] = player.root.position.x + (Math.random() - 0.5) * 46;
                arr[i * 3 + 1] = 16 + Math.random() * 3;
                arr[i * 3 + 2] = player.root.position.z + (Math.random() - 0.5) * 46;
              }
            }
            precipGeo.attributes.position!.needsUpdate = true;
          }
        }

        // ---- 무대 조명 / 구름 / 장식 애니메이션 ----
        spotCones.forEach((cone, i) => {
          cone.rotation.z = Math.sin(t * (pr.performing ? 1.7 : 0.5) + i * 1.7) * (pr.performing ? 0.34 : 0.1);
          const coneMat = cone.material as THREE.MeshBasicMaterial;
          coneMat.opacity = pr.performing ? 0.2 : 0.09;
          const light = pr.stageEquipped.light ?? "light_pink";
          coneMat.color.set(
            light === "light_gold" ? "#ffd166"
            : light === "light_mint" ? "#8fe3d4"
            : light === "light_violet" ? "#c9b8ff"
            : (spotColors[i] ?? "#ff9eb5"));
        });
        clouds.forEach((c, i) => {
          c.position.x += dt * (0.22 + i * 0.03);
          if (c.position.x > 34) c.position.x = -34;
        });
        for (const a of animated) a.fn(t);

        // ---- 파티클 ----
        particleTimer -= dt;
        if (particleTimer <= 0) {
          particleTimer = 0.32;
          for (const m of pr.members) {
            const rig = memberRigs.get(m.id);
            if (!rig) continue;
            const p = rig.root.position;
            if (pr.performing) {
              const fx = pr.stageEquipped.fx ?? "fx_none";
              const kind = fx === "fx_hearts" ? "heart"
                : fx === "fx_sparkle" ? "star"
                : fx === "fx_confetti" ? (Math.random() < 0.5 ? "star" : "note")
                : (Math.random() < 0.5 ? "star" : "heart");
              spawnParticle(kind, p.x, p.y + 2.1, p.z, fx === "fx_none" ? 0.55 : 0.95);
            }
            else if (memberActivities.get(m.id) === "sleep") {
              // 침대에서 자는 중: 머리 위로 Zzz가 떠오른다
              const hx = p.x - Math.sin(rig.facing) * 1.45;
              const hz = p.z - Math.cos(rig.facing) * 1.45;
              spawnParticle("zzz", hx, p.y + 0.95, hz, 0.1);
              if (Math.random() < 0.6) spawnParticle("zzz", hx + 0.3, p.y + 1.25, hz, 0.08);
            }
            else if (pr.night) { /* 밤 귀가 중에는 연습 파티클 없음 */ }
            else if (m.schedule === "dance" && Math.random() < 0.75) spawnParticle(Math.random() < 0.5 ? "note" : "star", p.x, p.y + 2.05, p.z);
            else if (m.schedule === "vocal" && Math.random() < 0.8) spawnParticle("note", p.x + 0.3, p.y + 1.85, p.z + 0.3, 0.18);
            else if (m.schedule === "charm" && Math.random() < 0.6) spawnParticle("star", p.x, p.y + 2.0, p.z, 0.3);
            else if (m.schedule === "rest" && Math.random() < 0.55) spawnParticle("zzz", p.x + 0.35, p.y + 1.7, p.z, 0.12);
            else if (m.schedule === "promo" && Math.random() < 0.55) spawnParticle("heart", p.x, p.y + 2.05, p.z, 0.3);
          }
          if (candidateRig && Math.random() < 0.5) {
            const p = candidateRig.root.position;
            spawnParticle("heart", p.x, p.y + 2.15, p.z, 0.25);
          }
          // 관객석에서 떠오르는 하트 — 인지도(관객 수·환호)가 클수록 많이
          if (pr.performing) {
            const energy = clamp(0.15 + pr.fame / 300, 0.15, 1);
            const hearts = Math.round(energy * 4 * Math.random());
            for (let i = 0; i < hearts; i++) {
              const fan = fans[Math.floor(Math.random() * audienceCountForFame(pr.fame))];
              if (fan && fan.root.visible) {
                spawnParticle(Math.random() < 0.7 ? "heart" : "star",
                  fan.root.position.x, 2.15, fan.root.position.z, 0.3);
              }
            }
          }
        }
        for (const p of particles) {
          if (!p.sp.visible) continue;
          p.life += dt;
          if (p.life >= p.max) { p.sp.visible = false; continue; }
          p.sp.position.addScaledVector(p.vel, dt);
          p.sp.position.x += Math.sin((p.life + p.sp.position.y) * 4) * dt * 0.25;
          (p.sp.material as THREE.SpriteMaterial).opacity = 0.95 * (1 - p.life / p.max);
        }

        // ---- 카메라 추적 (공연 중에는 무대+관객석이 한눈에 보이는 관객 시점으로) ----
        const aspect = camera.aspect;
        const camDist = aspect < 0.75 ? 1.14 : aspect < 1.1 ? 1.02 : 0.9;
        if (pr.performing) {
          tmpV.set(0, 11.2 * camDist, 10.2 * camDist);
        } else {
          tmpV.set(
            clamp(player.root.position.x * 0.92, -45, 45),
            11.4 * camDist,
            player.root.position.z + 12.2 * camDist,
          );
        }
        if (pr.performing && perfCameraSnap) {
          // 멀리서 공연이 시작돼도 첫 프레임부터 무대+포메이션이 한눈에 보인다
          camPos.copy(tmpV);
          perfCameraSnap = false;
        } else {
          camPos.x = damp(camPos.x, tmpV.x, 3.2, dt);
          camPos.y = damp(camPos.y, tmpV.y, 3.2, dt);
          camPos.z = damp(camPos.z, tmpV.z, 3.2, dt);
        }
        camera.position.copy(camPos);
        if (pr.performing) camera.lookAt(0, 1.0, -8.4);
        else camera.lookAt(player.root.position.x * 0.96, 0.9, player.root.position.z - 1.6);

        // ---- 건물 가림 반투명화: 카메라와 캐릭터 사이에 낀 건물만 부드럽게 페이드 ----
        {
          // 플레이어는 가장 진하게 비치고, 멤버/후보/NPC/관객도 판정한다.
          // 단, 화면에서 멀리 떨어진 캐릭터 때문에 빈 건물이 비치지 않도록
          // 화면 근처(NDC 여유 범위 안)에 있는 캐릭터만 대상으로 삼는다.
          camera.updateMatrixWorld();
          const targets: { x: number; y: number; z: number; opacity: number }[] = [
            { x: player.root.position.x, y: player.root.position.y + 1.05, z: player.root.position.z, opacity: 0.18 },
          ];
          const addTarget = (pos: THREE.Vector3) => {
            tmpV.set(pos.x, pos.y + 1.05, pos.z).project(camera);
            if (tmpV.z < 1 && Math.abs(tmpV.x) < 1.35 && Math.abs(tmpV.y) < 1.35) {
              targets.push({ x: pos.x, y: pos.y + 1.05, z: pos.z, opacity: 0.3 });
            }
          };
          for (const rig of memberRigs.values()) addTarget(rig.root.position);
          if (candidateRig) addTarget(candidateRig.root.position);
          for (const npc of npcs) if (npc.homeT <= 0.4 && npc.rig.root.visible) addTarget(npc.rig.root.position);
          for (const fan of fans) if (fan.root.visible) addTarget(fan.root.position);
          for (const occ of occluders) {
            let desired = 1;
            // 옆/뒤 모서리에서도 가려지는 케이스(홍대 동쪽 건물 등)를 잡도록
            // 박스를 조금 넓히고 캐릭터 발·몸·머리 세 지점을 모두 검사한다.
            const expanded: OccluderBox = {
              x1: occ.box.x1 - 0.55, z1: occ.box.z1 - 0.55,
              x2: occ.box.x2 + 0.55, z2: occ.box.z2 + 0.55,
              y1: occ.box.y1, y2: occ.box.y2 + 1.1,
            };
            for (const tg of targets) {
              if (tg.opacity >= desired) continue;
              // 캐릭터가 건물 footprint 안에 있으면(실내) 그 건물은 가림으로 보지 않는다
              if (tg.x > occ.box.x1 && tg.x < occ.box.x2 && tg.z > occ.box.z1 && tg.z < occ.box.z2) continue;
              // 선분 AABB와 박스가 겹치지 않으면 빠른 제외 (관객 포함 대상이 많아도 가볍게)
              if (expanded.x2 < Math.min(camPos.x, tg.x) || expanded.x1 > Math.max(camPos.x, tg.x)) continue;
              if (expanded.z2 < Math.min(camPos.z, tg.z) || expanded.z1 > Math.max(camPos.z, tg.z)) continue;
              const hit = segmentHitsBox(camPos.x, camPos.y, camPos.z, tg.x, tg.y - 0.7, tg.z, expanded)
                || segmentHitsBox(camPos.x, camPos.y, camPos.z, tg.x, tg.y, tg.z, expanded)
                || segmentHitsBox(camPos.x, camPos.y, camPos.z, tg.x, tg.y + 0.8, tg.z, expanded);
              if (hit) {
                desired = tg.opacity;
                if (desired <= 0.18) break;
              }
            }
            const next = damp(occ.opacity, desired, 14, dt);
            if (Math.abs(next - occ.opacity) > 0.001 || (desired === 1 && occ.opacity !== 1)) {
              occ.opacity = Math.abs(next - desired) < 0.01 ? desired : next;
              const writeDepth = occ.opacity > 0.96;
              for (const m of occ.mats) {
                m.opacity = occ.opacity;
                m.depthWrite = writeDepth;
              }
            }
          }
        }

        renderer.render(scene, camera);
      } catch (err) {
        console.error("World3D frame error", err);
      }
    };
    function blink(rig: Rig, t: number) {
      const cycle = (t + rig.phase * 1.7) % 3.4;
      const closed = cycle < 0.11;
      for (const eye of rig.eyes) eye.scale.y = closed ? 0.18 : 1.55;
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.dispose();
      container.removeChild(renderer.domElement);
    };
  }, []);

  if (failed) {
    return (
      <div className="flex h-full items-center justify-center bg-[#ffd9e6] p-6 text-center">
        <p className="font-display text-lg text-[#8a4a63]">이 기기에서는 3D 맵을 표시할 수 없어요.<br />상단 메뉴 버튼으로 경영을 계속할 수 있어요.</p>
      </div>
    );
  }
  return <div ref={containerRef} className="h-full w-full" role="application"
    aria-label="3D 맵: 조이스틱이나 WASD, 또는 바닥을 눌러 대표 캐릭터를 이동하세요" />;
}
