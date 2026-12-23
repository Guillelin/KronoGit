export type Mood = "idle" | "working" | "happy" | "sad";

const mouths: Record<Mood, string> = {
  idle: "M53 75q7 5 14 0",
  working: "",
  happy: "M50 72q10 13 20 0z",
  sad: "M53 78q7-6 14 0",
};

/** Krono, la mascota: un reloj con antenas de rama. Decorativa; el estado siempre se dice también con texto. */
export function Mascot({ mood = "idle", size = 32 }: { mood?: Mood; size?: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={`mascot mascot-${mood} shrink-0`} aria-hidden>
      <ellipse className="mascot-shadow" cx="60" cy="113" rx="26" ry="4" fill="#000" opacity=".35" />
      <g className="mascot-body">
        <g className="mascot-antenna" fill="none" strokeWidth="5" strokeLinecap="round">
          <path d="M60 34V12" stroke="var(--color-accent)" />
          <path d="M60 28q0-9 17-11" stroke="var(--color-ok)" />
          <circle cx="60" cy="11" r="6" fill="var(--color-accent)" />
          <circle cx="80" cy="16" r="6" fill="var(--color-ok)" />
        </g>
        <g fill="none" stroke="var(--color-accent)" strokeWidth="7" strokeLinecap="round">
          <path className="mascot-arm-left" d="M24 72q-10 3-11 13" />
          <path className="mascot-arm-right" d="M96 72q10 3 11 13" />
          <path d="M47 100v9M73 100v9" />
        </g>
        <circle cx="60" cy="67" r="38" fill="var(--color-accent)" />
        <circle cx="60" cy="67" r="29" fill="#12151b" />
        <path d="M60 41v4M60 89v4M34 67h4M82 67h4" stroke="#8d96a3" strokeWidth="3" strokeLinecap="round" />
        {mood === "working" ? (
          <g stroke="#e3e6eb" strokeWidth="5" strokeLinecap="round">
            <path className="mascot-minute" d="M60 67V49" />
            <path className="mascot-hour" d="M60 67h12" stroke="var(--color-ok)" />
            <circle cx="60" cy="67" r="2" fill="#e3e6eb" />
          </g>
        ) : (
          <>
            {mood === "happy" ? (
              <path d="M44 64q5-8 10 0M66 64q5-8 10 0" fill="none" stroke="#e3e6eb" strokeWidth="4" strokeLinecap="round" />
            ) : (
              <g className="mascot-eyes" fill="#e3e6eb">
                <ellipse cx="49" cy="62" rx="4.5" ry="6" />
                <ellipse cx="71" cy="62" rx="4.5" ry="6" />
              </g>
            )}
            <path d={mouths[mood]} fill={mood === "happy" ? "#f2647a" : "none"} stroke="#e3e6eb" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            <g fill="#f2647a" opacity=".55">
              <circle cx="41" cy="73" r="3.5" />
              <circle cx="79" cy="73" r="3.5" />
            </g>
          </>
        )}
      </g>
      {mood === "happy" && (
        <g className="mascot-confetti">
          <circle cx="16" cy="34" r="4" fill="var(--color-warn)" />
          <circle cx="104" cy="38" r="4" fill="var(--color-ok)" />
          <circle cx="32" cy="14" r="3" fill="#f2647a" />
          <circle cx="100" cy="12" r="3" fill="var(--color-warn)" />
        </g>
      )}
    </svg>
  );
}
