import { monsterById } from "@/lib/monsters";

/**
 * 책 몬스터 그림 (SVG, 직접 디자인). silhouette 이면 아직 못 만난 친구(그림자).
 * evolved 이면 진화한 모습(왕관·반짝이·조금 더 큰 몸).
 */
export function Monster({
  id,
  evolved = false,
  silhouette = false,
  size = 96,
  className = "",
}: {
  id: string;
  evolved?: boolean;
  silhouette?: boolean;
  size?: number;
  className?: string;
}) {
  const m = monsterById(id);
  if (!m) return null;
  const body = silhouette ? "#9aa9b8" : m.color;
  const accent = silhouette ? "#9aa9b8" : m.accent;
  const ink = silhouette ? "#9aa9b8" : "#2b2b3a";
  const outline = silhouette ? "none" : "#2b2b3a";
  const sw = 2.5;

  const face = (cx: number, cy: number, spread = 13) =>
    silhouette ? null : (
      <g>
        <ellipse cx={cx - spread} cy={cy} rx="3.6" ry="4.6" fill={ink} />
        <ellipse cx={cx + spread} cy={cy} rx="3.6" ry="4.6" fill={ink} />
        <circle cx={cx - spread + 1.2} cy={cy - 1.6} r="1.3" fill="#fff" />
        <circle cx={cx + spread + 1.2} cy={cy - 1.6} r="1.3" fill="#fff" />
        <path d={`M${cx - 4} ${cy + 7} Q${cx} ${cy + 11} ${cx + 4} ${cy + 7}`} fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx={cx - spread - 7} cy={cy + 7} rx="5" ry="3" fill={accent} opacity="0.7" />
        <ellipse cx={cx + spread + 7} cy={cy + 7} rx="5" ry="3" fill={accent} opacity="0.7" />
      </g>
    );

  const feet = (y = 88) => (
    <g fill={body} stroke={outline} strokeWidth={sw}>
      <ellipse cx="38" cy={y} rx="8" ry="5" />
      <ellipse cx="62" cy={y} rx="8" ry="5" />
    </g>
  );

  let art: React.ReactNode;
  switch (id) {
    case "cloud":
      art = (
        <g>
          {feet()}
          <path d="M22 76 Q8 74 12 60 Q8 44 26 44 Q28 26 48 30 Q60 18 72 34 Q90 32 88 50 Q98 62 84 74 Q80 82 62 80 L36 80 Q26 82 22 76Z" fill={body} stroke={outline} strokeWidth={sw} />
          {face(50, 58)}
        </g>
      );
      break;
    case "page":
      art = (
        <g>
          {feet()}
          <path d="M50 30 Q32 22 16 28 L16 80 Q32 74 50 82 Q68 74 84 80 L84 28 Q68 22 50 30Z" fill={body} stroke={outline} strokeWidth={sw} />
          <path d="M50 30 L50 82" stroke={outline} strokeWidth={sw} />
          {!silhouette && <path d="M22 38 Q34 34 44 38 M56 38 Q66 34 78 38" stroke={accent} strokeWidth="3" fill="none" strokeLinecap="round" />}
          {face(50, 58, 15)}
        </g>
      );
      break;
    case "star":
      art = (
        <g>
          <path d="M50 12 L61 38 L90 40 L68 58 L76 86 L50 70 L24 86 L32 58 L10 40 L39 38Z" fill={body} stroke={outline} strokeWidth={sw} strokeLinejoin="round" />
          {face(50, 52, 10)}
        </g>
      );
      break;
    case "drop":
      art = (
        <g>
          {feet()}
          <path d="M50 14 Q74 46 76 62 Q78 84 50 86 Q22 84 24 62 Q26 46 50 14Z" fill={body} stroke={outline} strokeWidth={sw} />
          {!silhouette && <ellipse cx="38" cy="50" rx="4" ry="8" fill="#fff" opacity="0.7" transform="rotate(20 38 50)" />}
          {face(50, 64, 11)}
        </g>
      );
      break;
    case "sprout":
      art = (
        <g>
          {feet()}
          <path d="M50 34 Q50 22 50 18" stroke={silhouette ? body : "#4caf50"} strokeWidth="3" />
          <path d="M50 22 Q36 8 28 20 Q40 26 50 22Z M50 22 Q64 8 72 20 Q60 26 50 22Z" fill={accent} stroke={outline} strokeWidth="2" />
          <ellipse cx="50" cy="60" rx="32" ry="27" fill={body} stroke={outline} strokeWidth={sw} />
          {face(50, 60)}
        </g>
      );
      break;
    case "moon":
      art = (
        <g>
          {feet()}
          <circle cx="50" cy="56" r="30" fill={body} stroke={outline} strokeWidth={sw} />
          {!silhouette && <path d="M64 30 Q52 36 54 48 Q56 58 68 60 Q58 66 48 60 Q40 50 46 38 Q52 30 64 30Z" fill={accent} opacity="0.9" />}
          <path d="M30 32 L24 18 L38 28 M70 32 L76 18 L62 28" fill={body} stroke={outline} strokeWidth="2" strokeLinejoin="round" />
          {face(50, 64, 12)}
        </g>
      );
      break;
    case "pencil":
      art = (
        <g>
          {feet(90)}
          <path d="M32 30 L68 30 L68 84 L32 84Z" fill={body} stroke={outline} strokeWidth={sw} />
          <path d="M32 30 L50 8 L68 30Z" fill={silhouette ? body : "#f3d2a2"} stroke={outline} strokeWidth={sw} strokeLinejoin="round" />
          <path d="M45 14 L50 8 L55 14Z" fill={ink} />
          <rect x="32" y="76" width="36" height="8" fill={accent} stroke={outline} strokeWidth={sw} />
          {face(50, 52, 9)}
        </g>
      );
      break;
    case "sunset":
      art = (
        <g>
          {feet()}
          {!silhouette && (
            <g stroke={accent} strokeWidth="4" strokeLinecap="round">
              <path d="M50 14 L50 22 M22 28 L28 34 M78 28 L72 34 M12 54 L20 54 M88 54 L80 54" />
            </g>
          )}
          <path d="M18 70 Q18 34 50 32 Q82 34 82 70 Q82 82 50 82 Q18 82 18 70Z" fill={body} stroke={outline} strokeWidth={sw} />
          {face(50, 58)}
        </g>
      );
      break;
    case "cotton":
      art = (
        <g>
          {feet()}
          <path d="M50 26 Q60 20 66 30 Q78 28 78 40 Q90 46 84 58 Q90 72 76 76 Q72 86 58 82 Q50 90 42 82 Q28 86 24 76 Q10 72 16 58 Q10 46 22 40 Q22 28 34 30 Q40 20 50 26Z" fill={body} stroke={outline} strokeWidth={sw} />
          {face(50, 56)}
        </g>
      );
      break;
    case "acorn":
      art = (
        <g>
          {feet()}
          <path d="M24 46 Q24 86 50 86 Q76 86 76 46Z" fill={body} stroke={outline} strokeWidth={sw} />
          <path d="M18 46 Q18 24 50 22 Q82 24 82 46 Q50 52 18 46Z" fill={accent} stroke={outline} strokeWidth={sw} />
          <path d="M50 22 Q52 14 58 12" stroke={outline} strokeWidth="3" fill="none" strokeLinecap="round" />
          {face(50, 62, 11)}
        </g>
      );
      break;
    case "snow":
      art = (
        <g>
          {feet()}
          <circle cx="50" cy="56" r="30" fill={body} stroke={outline} strokeWidth={sw} />
          {!silhouette && (
            <g stroke={accent} strokeWidth="2.5" strokeLinecap="round">
              <path d="M50 14 L50 30 M43 18 L50 24 L57 18 M36 22 L64 22" />
            </g>
          )}
          {face(50, 58)}
        </g>
      );
      break;
    case "rainbow":
      art = (
        <g>
          {feet()}
          <ellipse cx="50" cy="58" rx="32" ry="28" fill={body} stroke={outline} strokeWidth={sw} />
          {!silhouette && (
            <g fill="none" strokeWidth="4" strokeLinecap="round">
              <path d="M26 42 Q50 16 74 42" stroke="#ff7b7b" />
              <path d="M30 44 Q50 24 70 44" stroke="#ffd166" />
              <path d="M34 46 Q50 32 66 46" stroke="#6cc6ff" />
            </g>
          )}
          {face(50, 62)}
        </g>
      );
      break;
  }

  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} role="img" aria-label={silhouette ? "아직 못 만난 친구" : evolved ? m.evolvedName : m.name}>
      {evolved && !silhouette && (
        <g>
          <circle cx="50" cy="56" r="46" fill={m.accent} opacity="0.18" />
          <path d="M14 22 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z M86 28 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5z" fill="#ffd84d" />
        </g>
      )}
      <g transform={evolved && !silhouette ? "translate(50 56) scale(1.06) translate(-50 -56)" : undefined}>{art}</g>
      {evolved && !silhouette && (
        <path d="M38 12 L42 4 L50 10 L58 4 L62 12 L60 18 L40 18Z" fill="#ffd84d" stroke="#2b2b3a" strokeWidth="2" strokeLinejoin="round" />
      )}
    </svg>
  );
}

/** 알 (금이 간 정도 = 지금까지 읽은 권수) */
export function Egg({ done, total, size = 120 }: { done: number; total: number; size?: number }) {
  const cracks = ["M38 44 L46 52 L40 58", "M62 40 L56 50 L64 56", "M44 70 L52 64 L58 72", "M30 60 L38 66", "M66 64 L72 58"];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`알: ${total}권 중 ${done}권`}>
      <ellipse cx="50" cy="92" rx="26" ry="4" fill="#12324a" opacity="0.12" />
      <path d="M50 8 Q78 10 80 56 Q80 90 50 90 Q20 90 20 56 Q22 10 50 8Z" fill="#fff8e1" stroke="#2b2b3a" strokeWidth="2.5" />
      <g fill="#9fd3ff">
        <circle cx="38" cy="30" r="5" />
        <circle cx="64" cy="26" r="4" />
        <circle cx="66" cy="72" r="6" />
        <circle cx="34" cy="76" r="4" />
      </g>
      <g fill="none" stroke="#2b2b3a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {cracks.slice(0, Math.min(done, cracks.length)).map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}
