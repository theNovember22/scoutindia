"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Mail, MessageSquare, Sparkles, TrendingUp, Users } from "lucide-react";
import { api } from "@/lib/api";
import type { DashboardStats } from "@/lib/types";
import { AppShell } from "@/components/AppShell";
import { ScoreRing } from "@/components/ScoreRing";
import { useWorkspace } from "@/components/WorkspaceProvider";

export default function DashboardPage() {
  const { profile, matches, outreach, meetings, settings, loadSampleProfile } = useWorkspace();
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    if (!profile) return;
    api.getDashboardStats(profile.id).then(setStats).catch(() => {});
  }, [profile, outreach.length, meetings.length]);

  if (!profile) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 text-center space-y-4">
          <h1 className="text-2xl font-semibold">Welcome to ScoutIndia</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Upload your CV or load the sample profile to unlock your dashboard, ranked matches, and outreach pipeline.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => loadSampleProfile()}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
            >
              Load Sample Profile
            </button>
            <Link
              href="/"
              className="px-5 py-2.5 rounded-xl text-xs font-medium border border-[var(--border)] bg-[var(--surface)]"
            >
              Upload CV
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const reached = stats?.contacts_reached ?? outreach.filter((o) => o.status !== "Shortlisted" && o.status !== "Drafted").length;
  const replies = stats?.replies ?? outreach.filter((o) => ["Replied", "Opened/Replied", "Meeting"].includes(o.status)).length;
  const responseRate = stats?.response_rate ?? (reached > 0 ? Math.round((replies / reached) * 100) : 0);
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)]"
          >
            Open People <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Contacts Reached", value: reached, icon: Users },
            { label: "Replies", value: replies, icon: MessageSquare },
            { label: "Response Rate", value: `${responseRate}%`, icon: TrendingUp },
            { label: "Meetings Booked", value: meetingsBooked, icon: Calendar },
          ].map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-between"
            >
              <div>
                <p className="text-xs text-[var(--text-muted)]">{label}</p>
                <p className="text-2xl font-semibold mt-1 tabular-nums">{value}</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                <Icon className="w-4 h-4" />
              </div>
            </div>
          ))}
        </div>

        {/* Weekly Activity + Daily Batch Progress */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Weekly Outreach Activity</h2>
              <span className="text-xs text-[var(--text-muted)]">Last 7 days</span>
            </div>
            <div className="grid grid-cols-7 gap-3 items-end h-36 pt-4">
              {weekly.map((w) => (
                <div key={w.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <div className="w-full max-w-[32px] bg-[var(--surface-muted)] rounded-lg h-full flex flex-col justify-end overflow-hidden">
                    <div
                      className="w-full bg-[var(--accent)] rounded-t-md transition-all"
                      style={{ height: `${Math.max(8, Math.round((w.sent / maxWeekly) * 100))}%` }}
                      title={`${w.sent} sent, ${w.replied} replied`}
                    />
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">{w.day}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                Today&apos;s Outreach Batch
              </span>
              <p className="text-2xl font-semibold tabular-nums">
                {batchCompleted} / {batchTarget}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Review and send your daily batch in one focused sitting.
              </p>
              <div className="w-full h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all"
                  style={{ width: `${Math.min(100, Math.round((batchCompleted / Math.max(1, batchTarget)) * 100))}%` }}
                />
              </div>
            </div>
            <Link
              href="/people"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border)] hover:bg-[var(--surface-muted)]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              Review Daily Batch
            </Link>
          </div>
        </div>

        {/* Top 5 Suggested People */}
        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Top 5 Suggested People</h2>
            <Link href="/people" className="text-xs text-[var(--accent)] hover:underline">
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
                    <p className="text-[11px] text-[var(--accent)] truncate mt-0.5">
                      {m.reasons[0]}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/people/${m.person_id}`}
                    className="px-3 py-1.5 rounded-xl text-xs border border-[var(--border)] hover:bg-[var(--surface-muted)]"
                  >
                    View
                  </Link>
                  <Link
                    href={`/messages?person=${m.person_id}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)]"
                  >
                    <Mail className="w-3 h-3" /> Email
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
