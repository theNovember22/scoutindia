"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { clsx } from "clsx";
import { LIQUID_SPRING } from "./motion";

interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
  align?: "center" | "right";
  ariaLabel?: string;
}

export function GlassModal({
  open,
  onClose,
  children,
  maxWidthClass = "max-w-lg",
  align = "center",
  ariaLabel,
}: GlassModalProps) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const modal = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          className={clsx(
            "fixed inset-0 z-50 flex bg-black/50 backdrop-blur-md",
            align === "right" ? "justify-end" : "items-center justify-center p-4"
          )}
          onClick={onClose}
        >
          <motion.div
            initial={
              reduced
                ? { opacity: 0 }
                : align === "right"
                  ? { x: "100%", opacity: 0.6 }
                  : { scale: 0.96, opacity: 0, y: 10 }
            }
            animate={
              reduced
                ? { opacity: 1 }
                : align === "right"
                  ? { x: 0, opacity: 1 }
                  : { scale: 1, opacity: 1, y: 0 }
            }
            exit={
              reduced
                ? { opacity: 0 }
                : align === "right"
                  ? { x: "100%", opacity: 0 }
                  : { scale: 0.96, opacity: 0, y: 8 }
            }
            transition={LIQUID_SPRING}
            onClick={(e) => e.stopPropagation()}
            className={clsx(
              "liquid-glass-strong w-full overflow-hidden",
              align === "right"
                ? `h-full ${maxWidthClass} rounded-none sm:rounded-l-3xl border-r-0`
                : `${maxWidthClass} rounded-3xl`
            )}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;
  return createPortal(modal, document.body);
}
