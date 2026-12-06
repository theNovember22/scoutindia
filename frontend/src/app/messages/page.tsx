"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Calendar, RefreshCw, Send, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { EmailDraft, MatchItem } from "@/lib/types";
import { AppShell } from "@/components/AppShell";
import { useWorkspace } from "@/components/WorkspaceProvider";

function MessagesInner() {
  const searchParams = useSearchParams();
  const initialPersonId = searchParams.get("person");

  const { profile, matches, outreach, settings, refreshOutreach, notify } = useWorkspace();
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(initialPersonId);

  const [tone, setTone] = useState<"warm" | "concise" | "technical">(settings?.default_tone || "warm");
  const [length, setLength] = useState<"short" | "medium">("short");
  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [toEmail, setToEmail] = useState(settings?.test_email || profile?.email || "");
  const [followupDate, setFollowupDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  const contactList: MatchItem[] = (() => {
    const map = new Map<string, MatchItem>();
    for (const o of outreach) {
      const m = matches.find((x) => x.person_id === o.person_id);
      if (m) map.set(o.person_id, m);
    }
    for (const m of matches.slice(0, 20)) {
      if (!map.has(m.person_id)) map.set(m.person_id, m);
    }
    return Array.from(map.values());
  })();

  const activeContact =
    contactList.find((c) => c.person_id === selectedPersonId) || contactList[0] || null;

  useEffect(() => {
    if (profile?.email && !toEmail) setToEmail(profile.email);
  }, [profile, toEmail]);

  const loadDraft = async (personId: string, t = tone, l = length) => {
    if (!profile) return;
    setLoading(true);
    try {
      const existing = outreach.find((o) => o.person_id === personId);
      const res = await api.draftEmail({
        profile_id: profile.id,
        person_id: personId,
        tone: t,
        length: l,
      });
      setDraft(res);
      setSubject(existing?.subject || res.subject);
      setBody(existing?.body || res.body);
      setFollowupDate(existing?.followup_date || "");
    } catch {
      notify("Could not generate draft");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeContact && profile) {
      loadDraft(activeContact.person_id, tone, length);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeContact?.person_id, profile?.id]);

  const handleSendTest = async () => {
    if (!profile || !activeContact) return;
    setSending(true);
    try {
      const res = await api.sendTestEmail({
        profile_id: profile.id,
        person_id: activeContact.person_id,
        to_email: toEmail,
        subject,
        body,
        profile_email: profile.email,
      });
      await refreshOutreach(profile);
      notify(res.message);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Send failed");
    } finally {
      setSending(false);
    }
  };

  const handleScheduleFollowup = async () => {
    if (!profile || !activeContact || !followupDate) return;
    const existing = outreach.find((o) => o.person_id === activeContact.person_id);
    try {
      if (existing) {
        await api.updateOutreach(existing.id, { followup_date: followupDate, status: "Follow-up" });
      } else {
        await api.createOutreach({
          profile_id: profile.id,
          person_id: activeContact.person_id,
          status: "Drafted",
          subject,
          body,
          notes: `Follow-up scheduled for ${followupDate}`,
        });
      }
      await refreshOutreach(profile);
      notify(`Follow-up scheduled for ${followupDate}`);
    } catch {
      notify("Failed to schedule follow-up");
    }
  };

  if (!profile) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-3">
        <h1 className="text-2xl font-semibold">Messages</h1>
        <p className="text-sm text-[var(--text-muted)]">Load a profile first to compose grounded emails.</p>
        <Link href="/" className="btn-action-blue inline-block px-5 py-2.5 rounded-2xl text-xs font-semibold">
          Get Started
        </Link>
      </div>
    );
  }

  const threadStatus = outreach.find((o) => o.person_id === activeContact?.person_id)?.status || "Drafted";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Grounded outreach threads — every claim maps to verified shared facts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Contact List */}
        <div className="lg:col-span-4 rounded-2xl liquid-glass overflow-hidden max-h-[72vh] overflow-y-auto divide-y divide-[var(--border)]">
          {contactList.map((c) => {
            const active = activeContact?.person_id === c.person_id;
            const st = outreach.find((o) => o.person_id === c.person_id)?.status;
            return (
              <button
                key={c.person_id}
                type="button"
                onClick={() => setSelectedPersonId(c.person_id)}
                className={`w-full text-left p-3.5 transition cursor-pointer ${
                  active ? "bg-[var(--accent-soft)]/50" : "hover:bg-[var(--surface-muted)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">{c.name}</span>
                  {st && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)]">
                      {st}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                  {c.role} · {c.company.name}
                </p>
              </button>
            );
          })}
        </div>

        {/* Right Thread + Editor */}
        {activeContact && (
          <div className="lg:col-span-8 rounded-2xl liquid-glass p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div>
                <h2 className="text-sm font-semibold">{activeContact.name}</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {activeContact.role} · {activeContact.company.name} · Status: <strong>{threadStatus}</strong>
                </p>
              </div>
              <div className="liquid-glass-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium text-[var(--text)] border border-dashed border-[var(--border-strong)]">
                <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.5} /> Test mode only
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <div className="xl:col-span-2 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1">
                    {(["warm", "concise", "technical"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setTone(t);
                          loadDraft(activeContact.person_id, t, length);
                        }}
                        className={`px-3 py-1 rounded-full text-[11px] font-medium capitalize cursor-pointer transition-all ${
                          tone === t
                            ? "liquid-glass-pill font-semibold text-[var(--text)] border border-white/90 dark:border-white/25"
                            : "text-[var(--text-muted)] hover:bg-white/40 dark:hover:bg-white/10"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1">
                    {(["short", "medium"] as const).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => {
                          setLength(l);
                          loadDraft(activeContact.person_id, tone, l);
                        }}
                        className={`px-3 py-1 rounded-full text-[11px] font-medium capitalize cursor-pointer transition-all ${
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
                      onClick={() => loadDraft(activeContact.person_id, tone, length)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-[var(--surface-muted)] cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium outline-none"
                />
                <textarea
                  rows={8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs leading-relaxed outline-none"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="email"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    placeholder="Your test email"
                    className="px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-mono-code outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={sending || !toEmail.trim()}
                    className="btn-action-blue inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sending ? "Sending..." : "Send test to me"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]">
                  <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <span className="text-xs text-[var(--text-muted)]">Follow-up reminder:</span>
                  <input
                    type="date"
                    value={followupDate}
                    onChange={(e) => setFollowupDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleScheduleFollowup}
                    className="px-3 py-1 rounded-lg text-xs border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                  >
                    Schedule
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[var(--surface-muted)]/60 border border-[var(--border)] space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Facts Used
                </h3>
                <ul className="space-y-1.5">
                  {(draft?.shared_facts_used || activeContact.shared_facts).map((f) => (
                    <li key={f} className="text-[11px] px-2.5 py-1.5 rounded-lg liquid-glass">
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="h-64 rounded-2xl bg-[var(--surface)] animate-pulse" />}>
        <MessagesInner />
      </Suspense>
    </AppShell>
  );
}
