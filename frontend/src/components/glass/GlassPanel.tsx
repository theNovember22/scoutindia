"use client";

import { forwardRef, useState, type HTMLAttributes, type MouseEvent } from "react";
import { clsx } from "clsx";

export interface GlassPanelProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "glass" | "strong" | "solid" | "pill";
  sheen?: boolean;
}

export const GlassPanel = forwardRef<HTMLDivElement, GlassPanelProps>(
  function GlassPanel(
    { variant = "glass", sheen = false, className, children, onMouseMove, onMouseLeave, ...props },
    ref
  ) {
    const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

    const handleMove = (e: MouseEvent<HTMLDivElement>) => {
      if (sheen) {
        const rect = e.currentTarget.getBoundingClientRect();
        setPointer({
          x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100,
          y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100,
        });
      }
      onMouseMove?.(e);
    };

    const handleLeave = (e: MouseEvent<HTMLDivElement>) => {
      if (sheen) setPointer(null);
      onMouseLeave?.(e);
    };

    const surfaceClass =
      variant === "strong"
        ? "liquid-glass-strong rounded-3xl"
        : variant === "pill"
          ? "liquid-glass-pill rounded-full"
          : variant === "solid"
            ? "bg-[var(--surface-solid)] border border-[var(--border)] rounded-3xl shadow-sm"
            : "liquid-glass rounded-3xl";

    return (
      <div
        ref={ref}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        className={clsx("relative overflow-hidden", surfaceClass, className)}
        {...props}
      >
        {sheen && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: pointer ? 0.55 : 0.25,
              background: pointer
                ? `radial-gradient(420px circle at ${pointer.x}% ${pointer.y}%, rgba(255,255,255,0.22), transparent 60%)`
                : "linear-gradient(135deg, rgba(255,255,255,0.14) 0%, transparent 48%)",
            }}
          />
        )}
        <div className="relative z-10">{children}</div>
      </div>
    );
  }
);
