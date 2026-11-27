import { useId } from "react";
import "./MilestoneVisual.css";

// Each theme has a base color (an HSL hue from 0 to 360).
const THEME_HUE = {
  speaking: 265,
  fitness: 12,
  writing: 200,
  programming: 150,
  generic: 130,
};
const FIGURE_THEMES = ["speaking", "fitness", "writing", "programming"];

const SKIN = "#f2c9a5";
const SPARKLE_SPOTS = [[22, 30], [98, 34], [18, 80], [102, 82]];

const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;

function Sparkle({ x, y, size = 5 }) {
  const s = size;
  const k = s * 0.3;
  return (
    <path
      d={`M${x} ${y - s} L${x + k} ${y - k} L${x + s} ${y} L${x + k} ${y + k} L${x} ${y + s} L${x - k} ${y + k} L${x - s} ${y} L${x - k} ${y - k} Z`}
      fill="#f5b83d"
    />
  );
}

function Dumbbell({ x, y, scale }) {
  const w = 9 * scale;
  const h = 7 * scale;
  return (
    <g>
      <line x1={x - w} y1={y} x2={x + w} y2={y} stroke="#4b5563" strokeWidth="2.5" strokeLinecap="round" />
      <rect x={x - w - 3 * scale} y={y - h / 2} width={3 * scale} height={h} rx="1" fill="#374151" />
      <rect x={x + w} y={y - h / 2} width={3 * scale} height={h} rx="1" fill="#374151" />
    </g>
  );
}

function Microphone({ x, y, scale }) {
  return (
    <g>
      <rect x={x - 1.5 * scale} y={y - 3 * scale} width={3 * scale} height={11 * scale} rx="1.2" fill="#374151" />
      <circle cx={x} cy={y - 6 * scale} r={4.2 * scale} fill="#6b7280" />
    </g>
  );
}

// The character. Every number below is a function of t (0 = first stage, 1 = last).
function Person({ t, hue, theme }) {
  const droop = 1 - t; // 1 = hunched and shy, 0 = upright and confident
  const lean = droop * 9; // degrees the whole body leans forward
  const headX = 60 - droop * 5;
  const headY = 44 + droop * 6;
  const smile = t * 7; // 0 = flat mouth, 7 = big smile
  const bodyColor = hsl(hue, 30 + t * 50, 74 - t * 24);
  const armWidth = theme === "fitness" ? 5 + t * 5 : 5; // arms get stronger
  const propScale = 0.7 + t * 0.6;

  // Where the hands are for each theme.
  let right = [80 + t * 12, 100 - t * 40];
  let left = [38, 100 - t * 8];
  if (theme === "fitness") left = [120 - right[0], right[1]];
  if (theme === "programming") {
    right = [72, 103];
    left = [48, 103];
  }

  const waves = theme === "speaking" && t > 0.3 ? Math.ceil(t * 3) : 0;
  const pages = 1 + Math.floor(t * 3);
  const codeLines = 1 + Math.floor(t * 4);

  return (
    <g>
      {/* Writing: a stack of finished pages that grows */}
      {theme === "writing" &&
        Array.from({ length: pages }, (_, i) => (
          <rect key={i} x="14" y={102 - i * 5} width="26" height="4" rx="1" fill="#fff" stroke="#c4c9d4" />
        ))}

      {/* Speaking: a hesitant "..." bubble early on */}
      {theme === "speaking" && t < 0.4 && (
        <g>
          <ellipse cx="88" cy="30" rx="13" ry="8" fill="#fff" stroke="#c4c9d4" />
          <circle cx="82" cy="30" r="1.6" fill="#9ca3af" />
          <circle cx="88" cy="30" r="1.6" fill="#9ca3af" />
          <circle cx="94" cy="30" r="1.6" fill="#9ca3af" />
        </g>
      )}

      <g transform={`rotate(${-lean} 60 112)`}>
        {/* Arms are drawn first so the body overlaps their tops */}
        <line x1="46" y1="76" x2={left[0]} y2={left[1]} stroke={bodyColor} strokeWidth={armWidth} strokeLinecap="round" />
        <line x1="74" y1="76" x2={right[0]} y2={right[1]} stroke={bodyColor} strokeWidth={armWidth} strokeLinecap="round" />

        {/* Body */}
        <path d="M36 118 Q36 66 60 66 Q84 66 84 118 Z" fill={bodyColor} />

        {/* Head */}
        <circle cx={headX} cy={headY} r="15" fill={SKIN} />
        <circle cx={headX - 5.5} cy={headY - 2} r="2" fill="#374151" />
        <circle cx={headX + 5.5} cy={headY - 2} r="2" fill="#374151" />
        <path
          d={`M${headX - 6} ${headY + 7} Q${headX} ${headY + 7 + smile} ${headX + 6} ${headY + 7}`}
          fill="none"
          stroke="#374151"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      {/* Props that depend on the theme */}
      {theme === "speaking" && (
        <g>
          <Microphone x={right[0]} y={right[1]} scale={propScale} />
          {Array.from({ length: waves }, (_, i) => (
            <path
              key={i}
              d={`M${right[0] + 7 + i * 5} ${right[1] - 6 - (i + 1) * 3} Q${right[0] + 11 + i * 5} ${right[1] - 6} ${right[0] + 7 + i * 5} ${right[1] - 6 + (i + 1) * 3}`}
              fill="none"
              stroke={hsl(hue, 70, 55)}
              strokeWidth="2"
              strokeLinecap="round"
            />
          ))}
        </g>
      )}

      {theme === "fitness" && (
        <g>
          <Dumbbell x={right[0]} y={right[1]} scale={propScale} />
          <Dumbbell x={left[0]} y={left[1]} scale={propScale} />
        </g>
      )}

      {theme === "writing" && (
        <line
          x1={right[0]} y1={right[1]}
          x2={right[0] + 6} y2={right[1] - 15}
          stroke={hsl(hue, 70, 45)} strokeWidth="3" strokeLinecap="round"
        />
      )}

      {theme === "programming" && (
        <g>
          <rect x="38" y="82" width="44" height="24" rx="3" fill="#1f2937" />
          {Array.from({ length: codeLines }, (_, i) => (
            <rect
              key={i}
              x="43"
              y={87 + i * 4.5}
              width={14 + ((i * 11) % 22)}
              height="2.2"
              rx="1"
              fill={hsl(hue, 60, 60)}
            />
          ))}
          <rect x="32" y="106" width="56" height="4" rx="2" fill="#9ca3af" />
        </g>
      )}
    </g>
  );
}

// The "generic" theme: a sprout that grows into a flower.
function Plant({ t, hue }) {
  const height = 12 + t * 52;
  const topY = 100 - height;
  const pairs = 1 + Math.floor(t * 4);
  const leaf = hsl(hue, 45 + t * 20, 48 - t * 6);

  return (
    <g>
      <path d="M44 100 L76 100 L72 114 L48 114 Z" fill="#c98b5b" />
      <path
        d={`M60 100 Q57 ${100 - height / 2} 60 ${topY}`}
        fill="none"
        stroke={leaf}
        strokeWidth={3 + t * 2}
        strokeLinecap="round"
      />
      {Array.from({ length: pairs }, (_, i) => {
        const y = 100 - ((i + 1) * height) / (pairs + 1);
        const size = 6 + t * 4;
        return (
          <g key={i}>
            <ellipse cx={60 - size} cy={y} rx={size} ry={size / 2} transform={`rotate(-25 ${60 - size} ${y})`} fill={leaf} />
            <ellipse cx={60 + size} cy={y} rx={size} ry={size / 2} transform={`rotate(25 ${60 + size} ${y})`} fill={leaf} />
          </g>
        );
      })}
      {t >= 1 ? (
        <g>
          {[0, 72, 144, 216, 288].map((angle) => (
            <circle
              key={angle}
              cx={60 + 8 * Math.cos((angle * Math.PI) / 180)}
              cy={topY + 8 * Math.sin((angle * Math.PI) / 180)}
              r="6"
              fill="#f47fa4"
            />
          ))}
          <circle cx="60" cy={topY} r="5" fill="#f5b83d" />
        </g>
      ) : (
        <ellipse cx="60" cy={topY - 2} rx="4" ry="6" fill={leaf} />
      )}
    </g>
  );
}

function MilestoneVisual({
  theme = "generic",
  stageIndex = 0,
  stageCount = 1,
  title = "",
  fallbackIcon = "🌱",
  size = 96,
  locked = false,
}) {
  // useId runs on EVERY render, before any early return (rules of hooks).
  // Colons are not safe inside url(#...), so we strip them.
  const clipId = `mv-${useId().replace(/:/g, "")}`;

  // No stages to draw? Show the project's emoji instead of breaking.
  if (!stageCount) {
    return (
      <span className="mv-fallback" style={{ fontSize: size * 0.6 }} aria-hidden="true">
        {fallbackIcon}
      </span>
    );
  }

  // t: 0 at the first stage, 1 at the last.
  const t = stageCount > 1 ? Math.min(1, Math.max(0, stageIndex / (stageCount - 1))) : 0;
  const hue = THEME_HUE[theme] ?? THEME_HUE.generic;
  const isFigure = FIGURE_THEMES.includes(theme);
  const sparkleCount = Math.round(t * SPARKLE_SPOTS.length);

  return (
    // The key makes React replace this element when the stage changes,
    // which replays the small "pop" animation.
    <span key={stageIndex} className={`mv ${locked ? "locked" : ""}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={title || "Progress illustration"}>
        <defs>
          <clipPath id={clipId}>
            <circle cx="60" cy="60" r="56" />
          </clipPath>
        </defs>
        <circle cx="60" cy="60" r="56" fill={hsl(hue, 80, 94)} />
        <g clipPath={`url(#${clipId})`}>
          {isFigure ? <Person t={t} hue={hue} theme={theme} /> : <Plant t={t} hue={hue} />}
        </g>
        {SPARKLE_SPOTS.slice(0, sparkleCount).map(([x, y]) => (
          <Sparkle key={`${x}-${y}`} x={x} y={y} />
        ))}
        {/* A gold ring marks the final stage */}
        {t >= 1 && <circle cx="60" cy="60" r="56" fill="none" stroke="#f5b83d" strokeWidth="4" />}
      </svg>
    </span>
  );
}

export default MilestoneVisual;