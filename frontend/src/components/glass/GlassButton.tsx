"use client";

import { forwardRef, useState, type ButtonHTMLAttributes, type MouseEvent } from "react";
import { Loader2 } from "lucide-react";
import { clsx } from "clsx";

export interface GlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  magnetic?: boolean;
}

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(
  function GlassButton(
    {
      variant = "primary",
      size = "md",
      loading = false,
      magnetic = false,
      disabled,
      className,
      children,
      onMouseMove,
      onMouseLeave,
      ...props
    },
    ref
  ) {
    const [offset, setOffset] = useState({ x: 0, y: 0 });

    const handleMove = (e: MouseEvent<HTMLButtonElement>) => {
      if (magnetic && !disabled && !loading) {
        const rect = e.currentTarget.getBoundingClientRect();
        const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 6;
        const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 4;
        setOffset({ x: dx, y: dy });
      }
      onMouseMove?.(e);
    };

    const handleLeave = (e: MouseEvent<HTMLButtonElement>) => {
      if (magnetic) setOffset({ x: 0, y: 0 });
      onMouseLeave?.(e);
    };

    const sizeClass =
      size === "sm"
        ? "px-3 py-1.5 text-xs rounded-xl gap-1.5"
        : size === "lg"
          ? "px-6 py-3 text-sm rounded-2xl gap-2"
          : "px-4 py-2 text-xs sm:text-sm rounded-2xl gap-2";

    const variantClass =
      variant === "primary"
        ? "btn-mono-primary font-semibold border border-transparent"
        : variant === "secondary"
          ? "liquid-glass-pill font-medium text-[var(--text)] hover:border-[var(--border-strong)] active:scale-[0.97] transition-all"
          : "font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent-soft)] active:scale-[0.97] transition-all";

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        style={
          magnetic && (offset.x !== 0 || offset.y !== 0)
            ? { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }
            : undefined
        }
        className={clsx(
          "relative inline-flex items-center justify-center whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
          sizeClass,
          variantClass,
          className
        )}
        {...props}
      >
        <span className={clsx("inline-flex items-center gap-inherit", loading && "opacity-0")}>
          {children}
        </span>
        {loading && (
          <span className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="w-4 h-4 animate-spin" />
          </span>
        )}
      </button>
    );
  }
);
