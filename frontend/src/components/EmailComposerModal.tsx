"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { EmailDraft, MatchItem } from "@/lib/types";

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
  const [tone, setTone] = useState<"warm" | "concise" | "technical">("warm");
  const [length, setLength] = useState<"short" | "medium">("short");
  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [toEmail, setToEmail] = useState(profileEmail || "");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profileEmail) setToEmail(profileEmail);
  }, [profileEmail]);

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

  const handleSendTest = async () => {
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
      });
      onSent(res.message);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send test email");
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      {match && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
              <div>
                <h2 className="text-lg font-semibold">
                  Compose Outreach to {match.name}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {match.role} · {match.company.name}
                </p>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-[var(--surface-muted)] text-[var(--text-muted)]"
                aria-label="Close composer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Test Mode Safeguard Banner */}
            <div className="mx-6 mt-4 space-y-2">
              <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2.5 text-xs text-amber-700 dark:text-amber-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Test Mode Enforced:</strong> Emails are never sent to real founders.
                  The server hard-blocks all recipients except your own email address.
                </span>
              </div>
              {(draft?.is_synthetic || match.is_synthetic) && (
                <div className="px-4 py-2 rounded-xl bg-purple-500/10 border border-purple-500/30 text-xs text-purple-700 dark:text-purple-300">
                  <strong>Demo Contact:</strong> {draft?.demo_notice || "Synthetic profile for testing only."}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 p-6">
              {/* Left: Editor */}
              <div className="lg:col-span-2 space-y-4">
                {/* Tone & Length Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(["warm", "concise", "technical"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setTone(t);
                          generateDraft(match, t, length);
                        }}
                        className={`px-3 py-1 rounded-full text-xs font-medium capitalize transition cursor-pointer ${
                          tone === t
                            ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                            : "bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]"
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
                        className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize transition cursor-pointer ${
                          length === l
                            ? "bg-[var(--text)] text-[var(--surface)]"
                            : "bg-[var(--surface-muted)] text-[var(--text-muted)]"
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => generateDraft(match, tone, length)}
                      disabled={loading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[var(--surface-muted)] hover:opacity-80 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                      Regenerate
                    </button>
                  </div>
                </div>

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

                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Email Body
                  </label>
                  <textarea
                    rows={9}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm leading-relaxed outline-none resize-y"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Test Recipient (Your Own Email Only)
                  </label>
                  <input
                    type="email"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-mono-code outline-none"
                  />
                </div>

                {error && (
                  <p className="text-xs text-red-500 bg-red-500/10 px-3 py-2 rounded-lg">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy Draft"}
                  </button>
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={sending || !toEmail.trim()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {sending ? "Sending Test..." : "Send Test to Me"}
                  </button>
                </div>
              </div>

              {/* Right: Grounded Facts Used */}
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Facts Used in Draft
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    Every personalized claim in this draft traces directly to verified records below — zero hallucinated claims.
                  </p>
                  <ul className="space-y-2">
                    {(draft?.shared_facts_used || match.shared_facts).map((fact) => (
                      <li
                        key={fact}
                        className="text-xs px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] font-medium"
                      >
                        {fact}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-2xl border border-[var(--border)] space-y-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Founder Email (Reference)
                  </span>
                  <p className="text-xs font-mono-code break-all">
                    {match.email_guess || "Unknown"}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Status: {match.email_status} ({Math.round(match.email_confidence * 100)}% confidence)
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
