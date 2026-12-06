"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Calendar, Mail, MessageSquare, Sparkles, TrendingUp, Users } from "lucide-react";
import { api } from "@/lib/api";
import type { DashboardStats } from "@/lib/types";
import { AppShell } from "@/components/AppShell";
import { ScoreRing } from "@/components/ScoreRing";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { GlassButton, GlassPanel, LIQUID_SPRING, staggerDelay } from "@/components/glass";

function AnimatedNumber({ value, suffix = "" }: { value: number; suffix?: string }) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 520;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);

  return (
    <span className="tabular-nums tracking-tight">
      {display}
      {suffix}
    </span>
  );
}

export default function DashboardPage() {
  const reduced = useReducedMotion();
  const { profile, matches, outreach, meetings, settings, loadSampleProfile } = useWorkspace();
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    if (!profile) return;
    api.getDashboardStats(profile.id).then(setStats).catch(() => {});
  }, [profile, outreach.length, meetings.length]);

  if (!profile) {
    return (
      <AppShell>
        <GlassPanel className="max-w-xl mx-auto my-12 p-10 text-center space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight">Welcome to ScoutIndia</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Upload your CV or load the sample profile to unlock your dashboard, ranked matches, and outreach pipeline.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <GlassButton variant="primary" onClick={() => loadSampleProfile()}>
              Load sample profile
            </GlassButton>
            <Link href="/">
              <GlassButton variant="secondary">Upload CV</GlassButton>
            </Link>
          </div>
        </GlassPanel>
      </AppShell>
    );
  }

  const reached =
    stats?.contacts_reached ??
    outreach.filter((o) => o.status !== "Shortlisted" && o.status !== "Drafted").length;
  const replies =
    stats?.replies ??
    outreach.filter((o) => ["Replied", "Opened/Replied", "Meeting"].includes(o.status)).length;
  const responseRate =
    stats?.response_rate ?? (reached > 0 ? Math.round((replies / reached) * 100) : 0);
  const meetingsBooked = stats?.meetings_booked ?? meetings.length;
  const batchTarget = stats?.batch_target ?? settings?.daily_batch_size ?? 10;
  const batchCompleted = stats?.batch_completed ?? 0;
  const topFive = stats?.top_suggested?.length ? stats.top_suggested : matches.slice(0, 5);
  const weekly = stats?.weekly_activity ?? [
    { day: "Mon", sent: 0, replied: 0 },
    { day: "Tue", sent: 0, replied: 0 },
    { day: "Wed", sent: 0, replied: 0 },
    { day: "Thu", sent: 0, replied: 0 },
    { day: "Fri", sent: 0, replied: 0 },
    { day: "Sat", sent: 0, replied: 0 },
    { day: "Sun", sent: reached, replied: replies },
  ];
  const maxWeekly = Math.max(1, ...weekly.map((w) => w.sent));

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Outreach overview for {profile.name.replace(/[\s\-–—]+$/, "")}
            </p>
          </div>
          <Link
            href="/people"
            className="btn-action-blue inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold"
          >
            Open people <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </Link>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Contacts reached", value: reached, suffix: "", icon: Users },
            { label: "Replies", value: replies, suffix: "", icon: MessageSquare },
            { label: "Response rate", value: responseRate, suffix: "%", icon: TrendingUp },
            { label: "Meetings booked", value: meetingsBooked, suffix: "", icon: Calendar },
          ].map(({ label, value, suffix, icon: Icon }, idx) => (
            <motion.div
              key={label}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...LIQUID_SPRING, delay: staggerDelay(idx) }}
            >
              <GlassPanel sheen className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">{label}</p>
                  <p className="text-2xl font-semibold mt-1">
                    <AnimatedNumber value={value} suffix={suffix} />
                  </p>
                </div>
                <div className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] border border-[var(--border)] text-[var(--text)] flex items-center justify-center">
                  <Icon className="w-4 h-4" strokeWidth={1.5} />
                </div>
              </GlassPanel>
            </motion.div>
          ))}
        </div>

        {/* Weekly Activity + Daily Batch Progress */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <GlassPanel sheen className="lg:col-span-2 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight">Weekly outreach activity</h2>
              <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm inline-block"
                    style={{ background: "linear-gradient(180deg, #fb923c 0%, #ea580c 100%)" }}
                  />{" "}
                  Sent
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm border border-[#ea580c]/60 inline-block"
                    style={{
                      backgroundImage:
                        "repeating-linear-gradient(45deg, #ea580c 0, #ea580c 1px, transparent 1px, transparent 4px)",
                    }}
                  />
                  Replied
                </span>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-3 items-end h-36 pt-4">
              {weekly.map((w) => {
                const sentH = Math.max(8, Math.round((w.sent / maxWeekly) * 100));
                const repH = w.replied > 0 ? Math.max(8, Math.round((w.replied / maxWeekly) * 100)) : 0;
                return (
                  <div key={w.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <div
                      className="w-full max-w-[36px] bg-[var(--surface-muted)] rounded-xl h-full flex items-end justify-center gap-1 p-1 overflow-hidden"
                      title={`${w.sent} sent, ${w.replied} replied`}
                    >
                      <div
                        className="w-1/2 rounded-t-md transition-all"
                        style={{
                          height: `${sentH}%`,
                          background: "linear-gradient(180deg, #fb923c 0%, #ea580c 100%)",
                        }}
                      />
                      {repH > 0 && (
                        <div
                          className="w-1/2 rounded-t-md border border-[#ea580c]/60 transition-all"
                          style={{
                            height: `${repH}%`,
                            backgroundImage:
                              "repeating-linear-gradient(45deg, #ea580c 0, #ea580c 1px, transparent 1px, transparent 4px)",
                          }}
                        />
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">{w.day}</span>
                  </div>
                );
              })}
            </div>
          </GlassPanel>

          <GlassPanel sheen className="p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Today&apos;s outreach batch
              </span>
              <p className="text-2xl font-semibold tabular-nums tracking-tight">
                {batchCompleted} / {batchTarget}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Review and send your daily batch in one focused sitting.
              </p>
              <div className="w-full h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((batchCompleted / Math.max(1, batchTarget)) * 100))}%`,
                    background: "linear-gradient(90deg, #fb923c 0%, #ea580c 100%)",
                  }}
                />
              </div>
            </div>
            <Link href="/people" className="w-full">
              <GlassButton variant="secondary" className="w-full">
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />
                Review daily batch
              </GlassButton>
            </Link>
          </GlassPanel>
        </div>

        {/* Top 5 Suggested People */}
        <GlassPanel variant="solid" className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Top 5 suggested people</h2>
            <Link href="/people" className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:underline">
              View all matches
            </Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {topFive.map((m) => (
              <div key={m.person_id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ScoreRing score={m.score} size={44} />
                  <div className="min-w-0">
                    <Link href={`/people/${m.person_id}`} className="text-sm font-semibold hover:underline truncate block">
                      {m.name}
                    </Link>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      {m.role} · {m.company.name} ({m.company.hq_city})
                    </p>
                    <p className="text-[11px] text-[var(--text-subtle)] truncate mt-0.5">
                      {m.reasons[0]}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link href={`/people/${m.person_id}`}>
                    <GlassButton variant="secondary" size="sm">
                      View
                    </GlassButton>
                  </Link>
                  <Link
                    href={`/messages?person=${m.person_id}`}
                    className="btn-action-green inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
                  >
                    <Mail className="w-3 h-3" strokeWidth={1.5} /> Email
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </GlassPanel>
      </div>
    </AppShell>
  );
}
