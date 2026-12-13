// 사람 캐릭터 아바타 — 머리색/헤어스타일/의상 색으로 멤버를 구분하는 오리지널 SVG 일러스트
// 여자/남자 멤버 모두 지원: style 0~3의 의미가 성별마다 다르다.
//   여자: 0 긴머리 1 단발 2 포니테일 3 양갈래
//   남자: 0 댄디컷(앞머리 내림) 1 투블럭(짧은 옆머리) 2 리젠트(올백) 3 쉼표펌
export type Gender = "female" | "male";
export interface Look {
  hair: string;
  outfit: string;
  style: number; // 0~3, 성별별 헤어스타일 (위 주석 참조)
  skin: string;
  gender?: Gender; // 구 세이브에는 없음 → 여자 기본값 (마이그레이션에서 채움)
}
export const genderOf = (look: Look): Gender => look.gender ?? "female";
export const genderLabel = (look: Look) => (genderOf(look) === "male" ? "남자" : "여자");

export function PersonAvatar({ look, size = 84, mood = "smile" }: { look: Look; size?: number; mood?: "smile" | "talk" | "sad" }) {
  const { hair, outfit, style, skin } = look;
  const male = genderOf(look) === "male";
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img"
      aria-label={male ? "남자 아이돌 캐릭터" : "여자 아이돌 캐릭터"} className="shrink-0">
      {/* back hair (여자 긴머리/양갈래/포니테일) */}
      {!male && style === 0 && <path d="M28 108 L30 44 Q32 14 60 13 Q88 14 90 44 L92 108 Q76 100 74 78 L46 78 Q44 100 28 108Z" fill={hair} />}
      {!male && style === 3 && (
        <>
          <path d="M30 40 Q14 52 18 92 Q20 106 30 104 Q36 76 34 48Z" fill={hair} />
          <path d="M90 40 Q106 52 102 92 Q100 106 90 104 Q84 76 86 48Z" fill={hair} />
        </>
      )}
      {!male && style === 2 && <path d="M84 22 Q108 34 102 84 Q99 102 90 100 Q92 58 78 34Z" fill={hair} />}
      {/* body / outfit — 남자는 어깨가 넓은 재킷, 여자는 블라우스+리본 */}
      {male ? (
        <>
          <path d="M26 120 Q28 90 46 86 L74 86 Q92 90 94 120Z" fill={outfit} />
          <path d="M46 86 L60 106 L74 86 L66 84 L60 94 L54 84Z" fill="#ffffff" opacity="0.95" />
          <path d="M46 86 L54 84 L60 94 L52 120 L40 120 Q42 98 46 86Z" fill="#000000" opacity="0.16" />
          <path d="M74 86 L66 84 L60 94 L68 120 L80 120 Q78 98 74 86Z" fill="#000000" opacity="0.16" />
          <circle cx="60" cy="112" r="3" fill="#ffd166" />
        </>
      ) : (
        <>
          <path d="M34 120 Q36 92 60 90 Q84 92 86 120Z" fill={outfit} />
          <path d="M48 92 L60 104 L72 92 L66 90 L60 97 L54 90Z" fill="#ffffff" opacity="0.9" />
          <circle cx="60" cy="108" r="3.2" fill="#ffd166" />
        </>
      )}
      {/* neck + face — 남자는 턱선이 조금 각지고 목이 굵다 */}
      <rect x={male ? 52 : 54} y="76" width={male ? 16 : 12} height="16" rx="5" fill={skin} />
      {male
        ? <path d="M33 48 Q34 24 60 23 Q86 24 87 48 Q86 72 72 80 Q60 86 48 80 Q34 72 33 48Z" fill={skin} />
        : <ellipse cx="60" cy="54" rx="27" ry="29" fill={skin} />}
      {/* ears */}
      <circle cx="33" cy="56" r="5" fill={skin} />
      <circle cx="87" cy="56" r="5" fill={skin} />
      {/* front hair */}
      {male ? (
        <>
          {style === 0 && ( // 댄디컷: 앞머리를 가지런히 내림
            <path d="M31 54 Q30 20 60 18 Q90 20 89 54 Q84 38 72 40 Q60 34 48 40 Q36 38 31 54Z" fill={hair} />
          )}
          {style === 1 && ( // 투블럭: 옆은 짧게, 위는 볼륨
            <>
              <path d="M33 50 Q34 18 62 16 Q88 18 87 46 Q80 30 64 30 Q44 30 36 42 Q33 46 33 50Z" fill={hair} />
              <path d="M33 50 L36 42 L38 58 Q34 58 33 50Z" fill={hair} opacity="0.75" />
              <path d="M87 46 L84 38 L82 56 Q86 56 87 46Z" fill={hair} opacity="0.75" />
            </>
          )}
          {style === 2 && ( // 리젠트: 올백, 이마 노출
            <path d="M32 46 Q32 14 60 12 Q88 14 88 46 Q82 28 66 26 Q48 24 38 34 Q33 39 32 46Z" fill={hair} />
          )}
          {style === 3 && ( // 쉼표펌: 웨이브 앞머리가 한쪽으로 흐름
            <path d="M31 56 Q28 22 56 17 Q90 15 89 50 Q86 34 74 36 Q84 44 78 50 Q70 38 54 40 Q38 40 34 52 Q32 58 31 56Z" fill={hair} />
          )}
        </>
      ) : style === 1 ? (
        <path d="M31 62 Q28 22 60 20 Q92 22 89 62 L82 78 Q84 48 76 40 Q60 50 44 40 Q36 48 38 78Z" fill={hair} />
      ) : (
        <path d="M32 52 Q34 20 60 19 Q86 20 88 52 Q78 34 66 38 Q60 30 52 38 Q40 34 32 52Z" fill={hair} />
      )}
      {!male && style === 2 && <circle cx="82" cy="24" r="7" fill={hair} />}
      {!male && style === 3 && (
        <>
          <circle cx="33" cy="38" r="6" fill="#ff5a76" />
          <circle cx="87" cy="38" r="6" fill="#ff5a76" />
        </>
      )}
      {/* star hairpin (여자) / 귀걸이 포인트 (남자) */}
      {!male && <path d="M78 34 l2.2 4.6 5 .7 -3.6 3.5 .9 5 -4.5-2.4 -4.5 2.4 .9-5 -3.6-3.5 5-.7Z" fill="#ffd166" />}
      {male && <circle cx="33" cy="63" r="2.4" fill="#ffd166" />}
      {/* eyes — 남자는 눈썹이 굵고 눈이 조금 작다 */}
      <ellipse cx="49" cy="58" rx={male ? 3 : 3.4} ry={male ? 4.2 : 5} fill="#33222e" />
      <ellipse cx="71" cy="58" rx={male ? 3 : 3.4} ry={male ? 4.2 : 5} fill="#33222e" />
      <circle cx="50.2" cy="56" r="1.3" fill="#fff" />
      <circle cx="72.2" cy="56" r="1.3" fill="#fff" />
      <path d="M44 51 Q49 48.5 54 51" stroke="#33222e" strokeWidth={male ? 2.6 : 1.8} fill="none" strokeLinecap="round" />
      <path d="M66 51 Q71 48.5 76 51" stroke="#33222e" strokeWidth={male ? 2.6 : 1.8} fill="none" strokeLinecap="round" />
      {/* blush — 남자는 옅게 */}
      <ellipse cx="41" cy="67" rx="5.5" ry="3" fill="#ff9eb5" opacity={male ? 0.35 : 0.75} />
      <ellipse cx="79" cy="67" rx="5.5" ry="3" fill="#ff9eb5" opacity={male ? 0.35 : 0.75} />
      {/* mouth */}
      {mood === "talk" ? (
        <ellipse cx="60" cy="70" rx="4" ry="5" fill="#b83a5c" />
      ) : mood === "sad" ? (
        <path d="M55 73 Q60 69 65 73" stroke="#b83a5c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M54 68 Q60 74 66 68" stroke="#b83a5c" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}
