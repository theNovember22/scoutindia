"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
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

interface PersonDrawerProps {
  match: MatchItem | null;
  onClose: () => void;
  onDraftEmail: (match: MatchItem) => void;
}

export function PersonDrawer({ match, onClose, onDraftEmail }: PersonDrawerProps) {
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

  return (
    <AnimatePresence>
      {match && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            className="relative z-10 w-full max-w-xl h-full overflow-y-auto bg-[var(--surface)] border-l border-[var(--border)] p-6 sm:p-8 shadow-2xl"
            aria-label={`Profile of ${match.name}`}
          >
            <div className="flex items-start justify-between gap-4 pb-6 border-b border-[var(--border)]">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] mb-2">
                  <Sparkles className="w-3.5 h-3.5" />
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
                className="p-2 rounded-lg hover:bg-[var(--surface-muted)] text-[var(--text-muted)]"
                aria-label="Close profile drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loading ? (
              <div className="space-y-4 py-8 animate-pulse">
                <div className="h-4 bg-[var(--surface-muted)] rounded w-3/4" />
                <div className="h-4 bg-[var(--surface-muted)] rounded w-1/2" />
                <div className="h-24 bg-[var(--surface-muted)] rounded" />
              </div>
            ) : (
              <div className="space-y-6 py-6">
                {/* Bio */}
                {detail?.bio && (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                      Background
                    </h3>
                    <p className="text-sm leading-relaxed text-[var(--text)]">{detail.bio}</p>
                  </section>
                )}

                {/* Shared Facts Highlight */}
                {match.shared_facts.length > 0 && (
                  <section className="p-4 rounded-2xl bg-[var(--accent-soft)]/50 border border-[var(--accent)]/20">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)] mb-2 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      What You Have in Common
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {match.shared_facts.map((fact) => (
                        <span
                          key={fact}
                          className="text-xs px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--accent)]/30 text-[var(--text)] font-medium"
                        >
                          {fact}
                        </span>
                      ))}
                    </div>
                  </section>
                )}

                {/* Experience & Education Timeline */}
                <section className="space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Experience & Education Timeline
                  </h3>
                  <div className="relative pl-5 border-l border-[var(--border)] space-y-4">
                    <div className="relative">
                      <span className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-[var(--accent)]" />
                      <p className="text-sm font-medium">{match.role}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {match.company.name} · {match.company.stage} · {match.company.hq_city}
                      </p>
                    </div>

                    {(detail?.past_companies || []).map((pc) => {
                      const isShared = sharedLower.has(pc.toLowerCase());
                      return (
                        <div key={pc} className="relative">
                          <span className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-[var(--border)]" />
                          <p className="text-sm font-medium flex items-center gap-2">
                            <Building2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            {pc}
                            {isShared && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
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
                          <span className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-[var(--border)]" />
                          <p className="text-sm font-medium flex items-center gap-2">
                            <GraduationCap className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            {edu}
                            {isShared && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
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

                {/* Company Snapshot */}
                <section className="p-4 rounded-2xl bg-[var(--surface-muted)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{match.company.name}</span>
                    <span className="text-xs text-[var(--text-muted)] flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {match.company.hq_city}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {match.company.description}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--border)]">
                      {match.company.sector}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--border)]">
                      {match.company.stage}
                    </span>
                    {match.company.founded_year && (
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--border)]">
                        Est. {match.company.founded_year}
                      </span>
                    )}
                  </div>
                </section>

                {/* Email Hypothesis & Verification */}
                <section className="p-4 rounded-2xl border border-[var(--border)] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Founder Email Pattern
                    </span>
                    <span className="text-xs font-mono-code px-2 py-0.5 rounded-full bg-[var(--surface-muted)]">
                      {match.email_status} · {Math.round(match.email_confidence * 100)}%
                    </span>
                  </div>
                  <p className="text-sm font-mono-code">{match.email_guess || "Unavailable"}</p>
                  {detail?.mx_provider && (
                    <p className="text-xs text-[var(--text-muted)]">
                      MX Provider verified via DNS: {detail.mx_provider}
                    </p>
                  )}
                </section>

                {/* Verified Sources */}
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                    Verified Public Sources
                  </h3>
                  <ul className="space-y-1">
                    {(detail?.source_urls || match.company.source_urls).map((url) => (
                      <li key={url}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[var(--accent)] hover:underline break-all"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          {url}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>

                <div className="pt-2 sticky bottom-0 bg-[var(--surface)] pb-2">
                  <button
                    onClick={() => onDraftEmail(match)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-medium text-sm bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 transition cursor-pointer"
                  >
                    <Mail className="w-4 h-4" />
                    Draft Personalized Email
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
