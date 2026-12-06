"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Mail,
  MapPin,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { MatchItem, PersonDetail } from "@/lib/types";
import { GlassButton, GlassPanel, LIQUID_SPRING } from "@/components/glass";

interface PersonDrawerProps {
  match: MatchItem | null;
  onClose: () => void;
  onDraftEmail: (match: MatchItem) => void;
}

export function PersonDrawer({ match, onClose, onDraftEmail }: PersonDrawerProps) {
  const reduced = useReducedMotion();
  const [detail, setDetail] = useState<PersonDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!match) {
      setDetail(null);
      return;
    }
    setLoading(true);
    api
      .getPerson(match.person_id)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [match]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sharedLower = new Set(
    (match?.shared_facts || []).map((f) => f.split(": ").slice(1).join(": ").toLowerCase())
  );

  const drawer = (
    <AnimatePresence>
      {match && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-md"
          />
          <motion.aside
            initial={reduced ? { opacity: 0 } : { x: "100%" }}
            animate={reduced ? { opacity: 1 } : { x: 0 }}
            exit={reduced ? { opacity: 0 } : { x: "100%" }}
            transition={LIQUID_SPRING}
            className="liquid-glass-strong relative z-10 w-full max-w-xl h-full overflow-y-auto sm:rounded-l-3xl border-r-0 p-6 sm:p-8"
            aria-label={`Profile of ${match.name}`}
          >
            <div className="flex items-start justify-between gap-4 pb-6 border-b border-[var(--border)]">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-[var(--match-blue-soft)] border border-[var(--match-blue)]/30 text-[var(--match-blue)] mb-2">
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />
                  {match.score}% Match
                </div>
                <h2 className="text-2xl font-semibold tracking-tight">{match.name}</h2>
                <p className="text-sm text-[var(--text-muted)] mt-0.5">
                  {match.role} at{" "}
                  <span className="font-medium text-[var(--text)]">{match.company.name}</span>
                </p>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-xl hover:bg-[var(--accent-soft)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                aria-label="Close profile drawer"
              >
                <X className="w-5 h-5" strokeWidth={1.5} />
              </button>
            </div>

            {loading ? (
              <div className="space-y-4 py-8">
                <div className="h-4 skeleton-shimmer rounded-lg w-3/4" />
                <div className="h-4 skeleton-shimmer rounded-lg w-1/2" />
                <div className="h-24 skeleton-shimmer rounded-2xl" />
              </div>
            ) : (
              <div className="space-y-6 py-6">
                {detail?.bio && (
                  <section>
                    <h3 className="text-xs font-semibold text-[var(--text-muted)] mb-2">
                      Background
                    </h3>
                    <p className="text-sm leading-relaxed text-[var(--text)]">{detail.bio}</p>
                  </section>
                )}

                {match.shared_facts.length > 0 && (
                  <GlassPanel variant="solid" className="p-4">
                    <h3 className="text-xs font-semibold text-[var(--text)] mb-2.5 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      What you have in common
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {match.shared_facts.map((fact) => (
                        <span
                          key={fact}
                          className="text-xs px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--border)] text-[var(--text)] font-medium"
                        >
                          {fact}
                        </span>
                      ))}
                    </div>
                  </GlassPanel>
                )}

                <section className="space-y-4">
                  <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                    Experience &amp; education timeline
                  </h3>
                  <div className="relative pl-5 border-l border-[var(--border)] space-y-4">
                    <div className="relative">
                      <span className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-[var(--text)]" />
                      <p className="text-sm font-medium">{match.role}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {match.company.name} · {match.company.stage} · {match.company.hq_city}
                      </p>
                    </div>

                    {(detail?.past_companies || []).map((pc) => {
                      const isShared = sharedLower.has(pc.toLowerCase());
                      return (
                        <div key={pc} className="relative">
                          <span className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                          <p className="text-sm font-medium flex items-center gap-2">
                            <Building2 className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                            {pc}
                            {isShared && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--border)] text-[var(--text)] font-semibold">
                                Shared
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">Prior experience</p>
                        </div>
                      );
                    })}

                    {(detail?.education || []).map((edu) => {
                      const isShared = sharedLower.has(edu.toLowerCase());
                      return (
                        <div key={edu} className="relative">
                          <span className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                          <p className="text-sm font-medium flex items-center gap-2">
                            <GraduationCap className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
                            {edu}
                            {isShared && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--border)] text-[var(--text)] font-semibold">
                                Shared
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">Education</p>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <GlassPanel variant="solid" className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{match.company.name}</span>
                    <span className="text-xs text-[var(--text-muted)] flex items-center gap-1">
                      <MapPin className="w-3 h-3" strokeWidth={1.5} /> {match.company.hq_city}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {match.company.description}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--border)]">
                      {match.company.sector}
                    </span>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--border)]">
                      {match.company.stage}
                    </span>
                    {match.company.founded_year && (
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--border)]">
                        Est. {match.company.founded_year}
                      </span>
                    )}
                  </div>
                </GlassPanel>

                <GlassPanel variant="solid" className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      Founder email pattern
                    </span>
                    <span className="text-xs font-mono-code px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--border)]">
                      {match.email_status} · {Math.round(match.email_confidence * 100)}%
                    </span>
                  </div>
                  <p className="text-sm font-mono-code">{match.email_guess || "Unavailable"}</p>
                  {detail?.mx_provider && (
                    <p className="text-xs text-[var(--text-muted)]">
                      MX provider verified via DNS: {detail.mx_provider}
                    </p>
                  )}
                </GlassPanel>

                <section>
                  <h3 className="text-xs font-semibold text-[var(--text-muted)] mb-2">
                    Verified public sources
                  </h3>
                  <ul className="space-y-1">
                    {(detail?.source_urls || match.company.source_urls).map((url) => (
                      <li key={url}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[var(--text)] underline-offset-2 hover:underline break-all"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" strokeWidth={1.5} />
                          {url}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>

                <div className="pt-2 sticky bottom-0 pb-2">
                  <button
                    type="button"
                    onClick={() => onDraftEmail(match)}
                    className="btn-action-green w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-sm font-semibold cursor-pointer"
                  >
                    <Mail className="w-4 h-4" strokeWidth={1.5} />
                    Draft personalized email
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;
  return createPortal(drawer, document.body);
}
