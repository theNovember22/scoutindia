"use client";

import { motion } from "framer-motion";
import { clsx } from "clsx";
import { LIQUID_SPRING } from "./motion";

export interface GlassNavItem {
  id: string;
  label: string;
}

interface GlassNavProps {
  items: GlassNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  layoutId?: string;
  className?: string;
}

export function GlassNav({
  items,
  activeId,
  onSelect,
  layoutId = "glass-nav-pill",
  className,
}: GlassNavProps) {
  return (
    <div
      className={clsx(
        "liquid-glass-pill inline-flex items-center gap-1 p-1 rounded-2xl",
        className
      )}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={clsx(
              "relative px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer",
              active ? "text-[var(--primary-text)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={LIQUID_SPRING}
                className="btn-mono-primary absolute inset-0 rounded-xl"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
