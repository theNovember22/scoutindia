"use client";

import {
  Bookmark,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileEdit,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { clsx } from "clsx";

export type MonochromeStatus =
  | "Shortlisted"
  | "Drafted"
  | "Sent"
  | "Opened/Replied"
  | "Replied"
  | "Meeting"
  | "Follow-up"
  | "Closed";

/**
 * Monochrome status badge distinguished by icon, fill level (outline, half, solid),
 * border style (solid vs dashed), and label — zero color reliance.
 */
export function MonochromeStatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const normalized = status as MonochromeStatus;

  const config: Record<
    string,
    { icon: typeof FileEdit; style: string }
  > = {
    Shortlisted: {
      icon: Bookmark,
      style: "border border-dashed border-[var(--border-strong)] bg-transparent text-[var(--text-muted)]",
    },
    Drafted: {
      icon: FileEdit,
      style: "border border-[var(--border)] bg-transparent text-[var(--text-muted)]",
    },
    Sent: {
      icon: Send,
      style: "border border-[var(--border-strong)] bg-[var(--accent-soft)] text-[var(--text)] font-medium",
    },
    "Follow-up": {
      icon: Clock,
      style: "border border-dashed border-[var(--border-strong)] bg-[var(--accent-soft)] text-[var(--text)] font-medium",
    },
    "Opened/Replied": {
      icon: CheckCircle2,
      style: "btn-mono-primary border border-transparent font-semibold",
    },
    Replied: {
      icon: CheckCircle2,
      style: "btn-mono-primary border border-transparent font-semibold",
    },
    Meeting: {
      icon: CalendarCheck,
      style: "btn-mono-primary border border-transparent font-semibold",
    },
    Closed: {
      icon: XCircle,
      style: "border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-subtle)]",
    },
  };

  const entry = config[normalized] || config.Drafted;
  const Icon = entry.icon;

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] leading-tight",
        entry.style,
        className
      )}
    >
      <Icon className="w-3 h-3 shrink-0" strokeWidth={1.6} />
      <span>{status}</span>
    </span>
  );
}

export function TestModePill({
  label = "Test mode · Self-only delivery",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "liquid-glass-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium text-[var(--text)] border border-dashed border-[var(--border-strong)]",
        className
      )}
    >
      <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
      <span>{label}</span>
    </span>
  );
}
