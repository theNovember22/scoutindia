"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { EmailDraft, MatchItem } from "@/lib/types";
import { useWorkspace } from "@/components/WorkspaceProvider";

interface EmailComposerModalProps {
  profileId: string;
  profileEmail: string | null;
  match: MatchItem | null;
  onClose: () => void;
  onSent: (message: string) => void;
}

export function EmailComposerModal({
  profileId,
  profileEmail,
  match,
  onClose,
  onSent,
}: EmailComposerModalProps) {
  const { profile, verifiedEmails } = useWorkspace();
  const confirmedList = verifiedEmails.filter((v) => v.confirmed).map((v) => v.email);

  const [tone, setTone] = useState<"warm" | "concise" | "technical">("warm");
  const [length, setLength] = useState<"short" | "medium">("short");
  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [toEmail, setToEmail] = useState(confirmedList[0] || profileEmail || "");

  const [showOptions, setShowOptions] = useState(false);
  const [showFacts, setShowFacts] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (confirmedList.length > 0 && !confirmedList.includes(toEmail)) {
      setToEmail(confirmedList[0]);
    } else if (!toEmail && profileEmail) {
      setToEmail(profileEmail);
    }
  }, [confirmedList, profileEmail, toEmail]);

  const generateDraft = async (
    targetMatch: MatchItem,
    nextTone = tone,
    nextLength = length
  ) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.draftEmail({
        profile_id: profileId,
        person_id: targetMatch.person_id,
        tone: nextTone,
        length: nextLength,
        profile: profile
          ? {
              name: profile.name,
              email: profile.email,
              headline: profile.headline,
              education: profile.education,
              past_companies: profile.past_companies,
              skills: profile.skills,
              interests: profile.interests,
              target_roles: profile.target_roles,
            }
          : undefined,
      });
      setDraft(res);
      setSubject(res.subject);
      setBody(res.body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to draft email");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (match) {
      setShowOptions(false);
      setShowFacts(false);
      generateDraft(match, tone, length);
    } else {
      setDraft(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSend = async () => {
    if (!match) return;
    setSending(true);
    setError(null);
    try {
      const res = await api.sendTestEmail({
        profile_id: profileId,
        person_id: match.person_id,
        to_email: toEmail,
        subject,
        body,
        profile_email: profileEmail,
      });
      onSent(res.message);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send email");
    } finally {
      setSending(false);
    }
  };

  const modal = (
    <AnimatePresence>
      {match && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-md"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="liquid-glass-strong relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
              <div className="min-w-0">
                <h2 className="text-base font-semibold truncate">
                  Compose to {match.name} · {match.role}, {match.company.name}
                </h2>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-[var(--surface-muted)] text-[var(--text-muted)] cursor-pointer"
                aria-label="Close composer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Subject */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
                />
              </div>

              {/* Body */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Body
                </label>
                <textarea
                  rows={8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm leading-relaxed outline-none resize-y"
                />
              </div>

              {/* Collapsed Secondary Row: Tone, Length, Regenerate */}
              <div className="border-t border-[var(--border)] pt-2">
                <button
                  type="button"
                  onClick={() => setShowOptions((s) => !s)}
                  className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <ChevronDown className={`w-3.5 h-3.5 transition ${showOptions ? "rotate-180" : ""}`} />
                  Tone, length &amp; regenerate
                </button>
                {showOptions && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {(["warm", "concise", "technical"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            setTone(t);
                            generateDraft(match, t, length);
                          }}
                          className={`px-3 py-1 rounded-full text-xs font-medium capitalize cursor-pointer transition-all ${
                            tone === t
                              ? "liquid-glass-pill font-semibold text-[var(--text)] border border-white/90 dark:border-white/25"
                              : "text-[var(--text-muted)] hover:bg-white/40 dark:hover:bg-white/10"
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(["short", "medium"] as const).map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => {
                            setLength(l);
                            generateDraft(match, tone, l);
                          }}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize cursor-pointer transition-all ${
                            length === l
                              ? "liquid-glass-pill font-semibold text-[var(--text)] border border-white/90 dark:border-white/25"
                              : "text-[var(--text-muted)] hover:bg-white/40 dark:hover:bg-white/10"
                          }`}
                        >
                          {l}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => generateDraft(match, tone, length)}
                        disabled={loading}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[var(--surface-muted)] cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                        Regenerate
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Locked Verified Recipient Chip */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Send to
                </label>
                {confirmedList.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono-code bg-[var(--accent-soft)] text-[var(--text)] border border-[var(--border-strong)] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      {toEmail || confirmedList[0]}
                    </span>
                    {confirmedList.length > 1 && (
                      <select
                        value={toEmail}
                        onChange={(e) => setToEmail(e.target.value)}
                        aria-label="Select verified recipient"
                        className="px-2.5 py-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                      >
                        {confirmedList.map((ce) => (
                          <option key={ce} value={ce}>{ce}</option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : (
                  <div className="p-3 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--accent-soft)] text-xs flex items-center justify-between gap-2">
                    <span className="text-[var(--text)] font-medium">
                      Verify your email to send test emails to yourself.
                    </span>
                    <Link
                      href="/profile"
                      onClick={onClose}
                      className="font-semibold text-[var(--text)] underline shrink-0"
                    >
                      Verify email →
                    </Link>
                  </div>
                )}
                <p className="mt-2 text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--text)] shrink-0" strokeWidth={1.5} />
                  Test mode: delivered only to your verified email.
                </p>
              </div>

              {/* Collapsible Why this draft */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() => setShowFacts((s) => !s)}
                  className="w-full flex items-center justify-between text-xs font-medium text-[var(--text-muted)] cursor-pointer"
                >
                  <span>Why this draft ({(draft?.shared_facts_used || match.shared_facts).length} facts)</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition ${showFacts ? "rotate-180" : ""}`} />
                </button>
                {showFacts && (
                  <ul className="mt-2.5 space-y-1.5">
                    {(draft?.shared_facts_used || match.shared_facts).map((fact) => (
                      <li
                        key={fact}
                        className="text-xs px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)]"
                      >
                        {fact}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {error && (
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text)] bg-[var(--accent-soft)] border border-dashed border-[var(--border-strong)] px-3.5 py-2.5 rounded-2xl">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={handleSend}
                    className="font-semibold underline shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy draft"}
                </button>
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={sending || confirmedList.length === 0 || !toEmail.trim()}
                  className="btn-action-blue inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  {sending ? "Sending..." : "Send email"}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;
  return createPortal(modal, document.body);
}
