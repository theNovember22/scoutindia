"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckSquare, Layers, Mail, Search, Sparkles, Square } from "lucide-react";
import { API_BASE, api } from "@/lib/api";
import type { MatchItem } from "@/lib/types";
import { AppShell } from "@/components/AppShell";
import { EmailComposerModal } from "@/components/EmailComposerModal";
import { PersonDrawer } from "@/components/PersonDrawer";
import { ScoreRing } from "@/components/ScoreRing";
import { useWorkspace } from "@/components/WorkspaceProvider";

const SECTORS = ["All Sectors", "AI/ML", "DevTools", "Fintech", "SaaS", "Consumer", "Climate", "DeepTech", "HealthTech", "Logistics/Commerce"];
const CITIES = ["All Cities", "Bengaluru", "Mumbai", "Delhi NCR", "Chennai", "Hyderabad", "Pune", "Kochi"];
const STAGES = ["All Stages", "Seed", "Series A", "Series B", "Series C", "Growth", "Bootstrapped", "Public/Unicorn"];
const COLLEGE_GROUPS = ["All Colleges", "IIT", "NIT", "IIIT", "BITS", "IIM"];
const SENIORITIES = ["All Roles", "Founder", "CEO", "CTO", "VP / Head", "Engineering"];

export default function PeoplePage() {
  const {
    profile,
    matches,
    matchesLoading,
    matchesError,
    refreshMatches,
    refreshOutreach,
    settings,
    notify,
    loadSampleProfile,
  } = useWorkspace();

  const [search, setSearch] = useState("");
  const [sector, setSector] = useState("All Sectors");
  const [city, setCity] = useState("All Cities");
  const [stage, setStage] = useState("All Stages");
  const [collegeGroup, setCollegeGroup] = useState("All Colleges");
  const [seniority, setSeniority] = useState("All Roles");
  const [sortBy, setSortBy] = useState<"score" | "name" | "company">("score");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchSize, setBatchSize] = useState<number>(settings?.daily_batch_size || 10);
  const [batchItems, setBatchItems] = useState<MatchItem[]>([]);
  const [showBatchPanel, setShowBatchPanel] = useState(false);

  const [drawerMatch, setDrawerMatch] = useState<MatchItem | null>(null);
  const [composerMatch, setComposerMatch] = useState<MatchItem | null>(null);

  const filtered = useMemo(() => {
    const list = matches.filter((m) => {
      if (sector !== "All Sectors" && m.company.sector !== sector) return false;
      if (city !== "All Cities" && m.company.hq_city !== city) return false;
      if (stage !== "All Stages" && m.company.stage !== stage) return false;
      if (collegeGroup !== "All Colleges") {
        const reasonStr = `${m.reasons.join(" ")} ${m.shared_facts.join(" ")}`.toLowerCase();
        if (!reasonStr.includes(collegeGroup.toLowerCase())) return false;
      }
      if (seniority !== "All Roles") {
        const r = m.role.toLowerCase();
        if (seniority === "VP / Head" && !r.includes("vp") && !r.includes("head")) return false;
        else if (seniority !== "VP / Head" && !r.includes(seniority.toLowerCase())) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${m.name} ${m.role} ${m.company.name} ${m.company.description} ${m.reasons.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "company") return a.company.name.localeCompare(b.company.name);
      return b.score - a.score;
    });
  }, [matches, sector, city, stage, collegeGroup, seniority, search, sortBy]);

  const toggleSelect = (pid: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  };

  const handleGenerateBatch = async (customIds?: string[]) => {
    if (!profile) return;
    try {
      const res = await api.generateBatch({
        profile_id: profile.id,
        size: batchSize,
        person_ids: customIds,
      });
      setBatchItems(res.items);
      setShowBatchPanel(true);
      notify(`Daily batch ready (${res.items.length} people)`);
    } catch {
      // Fallback locally if serverless container rotated
      const source = customIds?.length
        ? matches.filter((m) => customIds.includes(m.person_id))
        : filtered.slice(0, batchSize);
      setBatchItems(source);
      setShowBatchPanel(true);
      notify(`Daily batch ready (${source.length} people)`);
    }
  };

  if (!profile) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 text-center space-y-4">
          <h1 className="text-2xl font-semibold">Ranked People</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Load the sample profile or upload your CV to see ranked Indian startup founders.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => loadSampleProfile()}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
            >
              Load Sample Profile
            </button>
            <Link href="/" className="px-5 py-2.5 rounded-xl text-xs font-medium border border-[var(--border)]">
              Upload CV
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">People</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Showing {filtered.length} ranked contacts for {profile.name.replace(/[\s\-–—]+$/, "")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => handleGenerateBatch(Array.from(selectedIds))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--text)] text-[var(--surface)] cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                Add {selectedIds.size} to today&apos;s batch
              </button>
            )}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <span className="text-xs text-[var(--text-muted)]">Batch:</span>
              <input
                type="number"
                min={1}
                max={50}
                value={batchSize}
                onChange={(e) => setBatchSize(Math.max(1, Math.min(50, Number(e.target.value) || 10)))}
                className="w-12 text-xs bg-transparent outline-none font-semibold"
                aria-label="Daily batch size"
              />
              <button
                type="button"
                onClick={() => handleGenerateBatch()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Daily Batch
              </button>
            </div>
          </div>
        </div>

        {/* Daily Batch Panel */}
        {showBatchPanel && (
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--accent)]/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                Today&apos;s Outreach Batch ({batchItems.length} contacts)
              </h2>
              <button
                type="button"
                onClick={() => setShowBatchPanel(false)}
                className="text-xs text-[var(--text-muted)] hover:underline cursor-pointer"
              >
                Hide
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {batchItems.map((b) => (
                <div
                  key={b.person_id}
                  className="p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{b.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {b.company.name} · {b.score}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setComposerMatch(b)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--accent)] text-[var(--accent-contrast)] shrink-0 cursor-pointer"
                  >
                    Write
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3.5 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="people-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, startup, stack... (press /)"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
            />
          </div>
          {[
            { val: sector, set: setSector, opts: SECTORS, label: "Sector" },
            { val: city, set: setCity, opts: CITIES, label: "City" },
            { val: stage, set: setStage, opts: STAGES, label: "Stage" },
            { val: collegeGroup, set: setCollegeGroup, opts: COLLEGE_GROUPS, label: "College group" },
            { val: seniority, set: setSeniority, opts: SENIORITIES, label: "Seniority" },
          ].map(({ val, set, opts, label }) => (
            <select
              key={label}
              value={val}
              onChange={(e) => set(e.target.value)}
              aria-label={label}
              className="px-2.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
            >
              {opts.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ))}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "score" | "name" | "company")}
            aria-label="Sort by"
            className="px-2.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
          >
            <option value="score">Sort: Match Score</option>
            <option value="name">Sort: Name</option>
            <option value="company">Sort: Company</option>
          </select>
        </div>

        {/* List States */}
        {matchesLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-44 rounded-2xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
            ))}
          </div>
        ) : matchesError ? (
          <div className="p-10 text-center rounded-2xl border border-red-500/30 bg-red-500/5 space-y-3">
            <p className="text-sm font-semibold text-red-500">Failed to load matches: {matchesError}</p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => refreshMatches(profile)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
              >
                Retry
              </button>
              <a
                href={`${API_BASE}/api/health`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl text-xs border border-[var(--border)]"
              >
                Check /api/health
              </a>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)]">
            <p className="text-sm font-medium">No contacts match those filters</p>
            <button
              type="button"
              onClick={() => {
                setSector("All Sectors");
                setCity("All Cities");
                setStage("All Stages");
                setCollegeGroup("All Colleges");
                setSeniority("All Roles");
                setSearch("");
              }}
              className="mt-3 text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((m) => {
              const checked = selectedIds.has(m.person_id);
              return (
                <div
                  key={m.person_id}
                  className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 flex flex-col justify-between gap-3 hover:border-[var(--accent)]/50 transition"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <ScoreRing score={m.score} />
                        <div>
                          <button
                            type="button"
                            onClick={() => setDrawerMatch(m)}
                            className="font-semibold text-base hover:underline text-left cursor-pointer"
                          >
                            {m.name}
                          </button>
                          <p className="text-xs text-[var(--text-muted)]">
                            {m.role} · <span className="font-medium text-[var(--text)]">{m.company.name}</span> · {m.company.hq_city}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSelect(m.person_id)}
                        aria-label={`Select ${m.name}`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {checked ? <CheckSquare className="w-4 h-4 text-[var(--accent)]" /> : <Square className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {m.reasons.slice(0, 2).map((r) => (
                        <span
                          key={r}
                          className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
                    <Link
                      href={`/people/${m.person_id}`}
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] hover:underline"
                    >
                      Open full profile →
                    </Link>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDrawerMatch(m)}
                        className="px-3 py-1.5 rounded-xl text-xs border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                      >
                        Quick View
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerMatch(m)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Write email
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <PersonDrawer
        match={drawerMatch}
        onClose={() => setDrawerMatch(null)}
        onDraftEmail={(m) => {
          setDrawerMatch(null);
          setComposerMatch(m);
        }}
      />

      <EmailComposerModal
        profileId={profile.id}
        profileEmail={profile.email}
        match={composerMatch}
        onClose={() => setComposerMatch(null)}
        onSent={async (msg) => {
          notify(msg);
          await refreshOutreach(profile);
        }}
      />
    </AppShell>
  );
}
