"use client";

import { motion, useReducedMotion } from "framer-motion";

interface ScoreRingProps {
  score: number;
  size?: number;
}

export function ScoreRing({ score, size = 54 }: ScoreRingProps) {
  const reduced = useReducedMotion();
  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, score));
  const offset = circumference - (clamped / 100) * circumference;

  // Monochrome intensity via stroke & opacity rather than hue
  const strokeColor =
    clamped >= 70
      ? "var(--text)"
      : clamped >= 45
        ? "var(--text-muted)"
        : "var(--text-subtle)";

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Match score ${score} out of 100`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="var(--border)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: reduced ? offset : circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={reduced ? { duration: 0 } : { duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <span
        className="absolute text-xs font-semibold tabular-nums tracking-tight"
        style={{ color: strokeColor }}
      >
        {score}
      </span>
    </div>
  );
}
