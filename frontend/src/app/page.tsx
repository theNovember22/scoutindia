"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  FileUp,
  Layers,
  Mail,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  Users,
} from "lucide-react";
import { API_BASE, api } from "@/lib/api";
import type {
  EducationInfo,
  HealthStatus,
  MatchItem,
  OutreachItem,
  Profile,
} from "@/lib/types";
import { AuthHeaderControls } from "@/components/AuthHeaderControls";
import { ChipEditor } from "@/components/ChipEditor";
import { ClerkAuthBridge, type ClerkUserState } from "@/components/ClerkAuthBridge";
import { EducationSection, hasEducationErrors } from "@/components/EducationSection";
import { EmailComposerModal } from "@/components/EmailComposerModal";
import { OutreachTracker } from "@/components/OutreachTracker";
import { PersonDrawer } from "@/components/PersonDrawer";
import { ScoreRing } from "@/components/ScoreRing";

type Tab = "discover" | "profile" | "outreach";

const SECTORS = [
  "All",
  "AI/ML",
  "DevTools",
  "Fintech",
  "SaaS",
  "Consumer",
  "Climate",
  "DeepTech",
  "HealthTech",
  "Logistics/Commerce",
];

const CITIES = ["All", "Bengaluru", "Mumbai", "Delhi NCR", "Chennai", "Hyderabad", "Pune", "Kochi"];
const STAGES = ["All", "Seed", "Series A", "Series B", "Series C", "Growth", "Bootstrapped", "Public/Unicorn"];

export default function HomePage() {
  const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const [authState, setAuthState] = useState<ClerkUserState>({
    isLoaded: !clerkEnabled,
    isSignedIn: !clerkEnabled,
    email: null,
    fullName: null,
    openSignIn: () => {},
  });

  const [dark, setDark] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [warmingUp, setWarmingUp] = useState(true);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [reviewingProfile, setReviewingProfile] = useState(false);
  const [tab, setTab] = useState<Tab>("discover");

  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [outreach, setOutreach] = useState<OutreachItem[]>([]);

  // Filters & Shortlist
  const [searchQuery, setSearchQuery] = useState("");
  const [sectorFilter, setSectorFilter] = useState("All");
  const [cityFilter, setCityFilter] = useState("All");
  const [stageFilter, setStageFilter] = useState("All");
  const [tierFilter, setTierFilter] = useState<"all" | "real" | "demo">("all");
  const [shortlistOnly, setShortlistOnly] = useState(false);
  const [shortlistedIds, setShortlistedIds] = useState<Set<string>>(new Set());

  // Modals / Drawers
  const [activePerson, setActivePerson] = useState<MatchItem | null>(null);
  const [composerMatch, setComposerMatch] = useState<MatchItem | null>(null);

  // Onboarding Form State
  const [onboardingMode, setOnboardingMode] = useState<"upload" | "manual">("upload");
  const [manualName, setManualName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualEdu, setManualEdu] = useState<EducationInfo>({
    ug: null,
    has_pg: false,
    pg: null,
  });
  const [wasUploadedFromCv, setWasUploadedFromCv] = useState(false);
  const [manualPast, setManualPast] = useState<string[]>([]);
  const [manualSkills, setManualSkills] = useState<string[]>([]);
  const [manualInterests, setManualInterests] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleAuthChange = useCallback((next: ClerkUserState) => {
    setAuthState(next);
  }, []);

  // Pre-fill manual form when user signs in via Clerk
  useEffect(() => {
    if (authState.isSignedIn) {
      if (authState.fullName && !manualName) setManualName(authState.fullName);
      if (authState.email && !manualEmail) setManualEmail(authState.email);
    }
  }, [authState.isSignedIn, authState.fullName, authState.email, manualName, manualEmail]);

  // Theme sync
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  // Warm-up ping on mount (handles Render free-tier sleep gracefully)
  useEffect(() => {
    let active = true;
    api
      .health()
      .then((h) => {
        if (active) setHealth(h);
      })
      .catch(() => {
        // Retry once after 3s if backend was waking up
        setTimeout(() => {
          api.health().then((h) => active && setHealth(h)).catch(() => {});
        }, 3000);
      })
      .finally(() => {
        if (active) setWarmingUp(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadWorkspaceData = async (prof: Profile) => {
    setLoadingMatches(true);
    setMatchesError(null);
    try {
      const m = await api.getMatchesStateless(prof, {
        include_synthetic: true,
        limit: 200,
      });
      setMatches(m);
      try {
        const o = await api.listOutreach(prof.id);
        setOutreach(o);
      } catch {
        setOutreach([]);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not load matches";
      setMatchesError(msg);
      notify(msg);
    } finally {
      setLoadingMatches(false);
    }
  };

  const handleSampleDemo = async () => {
    setSubmitting(true);
    try {
      const prof = await api.createSampleProfile();
      setProfile(prof);
      setReviewingProfile(false);
      setTab("discover");
      await loadWorkspaceData(prof);
      notify("Loaded Aarav Sharma sample CV (IIT Madras · Razorpay)");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Demo load failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    if (clerkEnabled && !authState.isSignedIn) {
      notify("Please sign in or register your email first to upload your CV.");
      authState.openSignIn();
      return;
    }
    setSubmitting(true);
    try {
      const prof = await api.uploadCv(file);
      setProfile(prof);
      setWasUploadedFromCv(true);
      setReviewingProfile(true);
      setTab("profile");
      notify("CV parsed! Review & edit your extracted facts.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Upload failed";
      setUploadError(msg);
      notify(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clerkEnabled && !authState.isSignedIn) {
      notify("Please sign in or register your email first to continue.");
      authState.openSignIn();
      return;
    }
    if (!manualName.trim()) {
      notify("Please enter your name");
      return;
    }
    setSubmitting(true);
    try {
      const prof = await api.createManualProfile({
        name: manualName.trim(),
        email: manualEmail.trim() || undefined,
        education: manualEdu,
        past_companies: manualPast,
        skills: manualSkills,
        interests: manualInterests,
      });
      setProfile(prof);
      setReviewingProfile(false);
      setTab("discover");
      await loadWorkspaceData(prof);
      notify("Profile created! Showing ranked Indian startup founders.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not create profile");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfileEdits = async () => {
    if (!profile) return;
    setSubmitting(true);
    try {
      let updated: Profile;
      try {
        updated = await api.updateProfile(profile.id, {
          name: profile.name,
          email: profile.email,
          headline: profile.headline,
          education: profile.education,
          past_companies: profile.past_companies,
          skills: profile.skills,
          interests: profile.interests,
        });
      } catch {
        // Recover seamlessly if serverless /tmp state rotated between requests
        updated = await api.createManualProfile({
          name: profile.name,
          email: profile.email || undefined,
          headline: profile.headline || undefined,
          education: profile.education,
          past_companies: profile.past_companies,
          skills: profile.skills,
          interests: profile.interests,
        });
      }
      setProfile(updated);
      setReviewingProfile(false);
      setTab("discover");
      await loadWorkspaceData(updated);
      notify("Profile updated & matches refreshed");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failed to save profile");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleShortlist = (personId: string) => {
    setShortlistedIds((prev) => {
      const next = new Set(prev);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });
  };

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (tierFilter === "real" && m.is_synthetic) return false;
      if (tierFilter === "demo" && !m.is_synthetic) return false;
      if (sectorFilter !== "All" && m.company.sector !== sectorFilter) return false;
      if (cityFilter !== "All" && m.company.hq_city !== cityFilter) return false;
      if (stageFilter !== "All" && m.company.stage !== stageFilter) return false;
      if (shortlistOnly && !shortlistedIds.has(m.person_id)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${m.name} ${m.role} ${m.company.name} ${m.company.description} ${m.reasons.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matches, tierFilter, sectorFilter, cityFilter, stageFilter, shortlistOnly, shortlistedIds, searchQuery]);

  return (
    <div className="min-h-screen flex flex-col">
      {clerkEnabled && <ClerkAuthBridge onChange={handleAuthChange} />}
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 glass-panel border-b border-[var(--border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setProfile(null);
                setMatches([]);
                setOutreach([]);
              }}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="w-8 h-8 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center font-bold text-sm">
                S
              </div>
              <div>
                <span className="font-semibold tracking-tight text-sm sm:text-base block leading-none">
                  ScoutIndia
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Startup Founder Outreach
                </span>
              </div>
            </button>

            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
              <ShieldCheck className="w-3.5 h-3.5" />
              Test Mode Safeguard Active
            </span>
          </div>

          {profile && (
            <nav className="flex items-center gap-1 bg-[var(--surface-muted)] p-1 rounded-xl border border-[var(--border)]">
              {(
                [
                  { id: "discover", label: "Matches", icon: Users },
                  { id: "profile", label: "My Background", icon: UserCheck },
                  { id: "outreach", label: `Outreach (${outreach.length})`, icon: Layers },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    tab === id
                      ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-2.5">
            <span className="hidden lg:inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <span
                className={`w-2 h-2 rounded-full ${
                  health ? "bg-emerald-500" : warmingUp ? "bg-amber-400 animate-pulse" : "bg-rose-500"
                }`}
              />
              {health
                ? `${health.real_companies_count ?? health.companies_count} Real · ${health.demo_people_count ?? 0} Demo`
                : warmingUp
                ? "Waking API..."
                : "API Offline"}
            </span>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="p-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] cursor-pointer"
              aria-label="Toggle color theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <AuthHeaderControls
              clerkEnabled={Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {!profile ? (
          /* Landing + Onboarding */
          <div className="max-w-4xl mx-auto space-y-10 py-4">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center space-y-5"
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
                <Sparkles className="w-3.5 h-3.5" />
                Modeled on Mapped · Built for Indian Startups · Zero API Keys
              </div>
              <h1 className="font-serif-display text-4xl sm:text-6xl tracking-tight leading-[1.08]">
                Find the right Indian startup founders — and write emails grounded in{" "}
                <span className="italic text-[var(--accent)]">real</span> shared facts.
              </h1>
              <p className="text-base sm:text-lg text-[var(--text-muted)] max-w-2xl mx-auto leading-relaxed">
                Upload your CV, inspect why each founder matches your background across{" "}
                {health?.companies_count || 144} verified startups, and send test-mode outreach
                without a single hallucinated claim.
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleSampleDemo}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 transition shadow-lg shadow-[var(--accent)]/20 cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  {submitting ? "Loading Demo..." : "Try with Sample CV (30s Demo)"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>

            {/* Step 1 Card: Upload CV or Fill Manually */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-6 sm:p-8 shadow-sm space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                    Step 1 of 3 · Add Your Background
                  </span>
                  <h2 className="text-xl font-semibold mt-0.5">
                    Upload your resume or enter details
                  </h2>
                </div>
                <div className="inline-flex rounded-xl bg-[var(--surface-muted)] p-1 border border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setOnboardingMode("upload")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      onboardingMode === "upload"
                        ? "bg-[var(--surface)] shadow-xs text-[var(--text)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    Upload CV (PDF/DOCX)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnboardingMode("manual")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      onboardingMode === "manual"
                        ? "bg-[var(--surface)] shadow-xs text-[var(--text)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    Manual Form
                  </button>
                </div>
              </div>

              {onboardingMode === "upload" ? (
                <div className="space-y-3">
                  <label
                    onClick={(e) => {
                      if (clerkEnabled && !authState.isSignedIn) {
                        e.preventDefault();
                        notify("Please sign in or register your email first to upload your CV.");
                        authState.openSignIn();
                      }
                    }}
                    className={`flex flex-col items-center justify-center gap-3 p-10 rounded-2xl border-2 border-dashed border-[var(--border)] hover:border-[var(--accent)] bg-[var(--bg)]/60 transition cursor-pointer text-center ${
                      submitting ? "opacity-70 pointer-events-none" : ""
                    }`}
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                      <FileUp className={`w-6 h-6 ${submitting ? "animate-bounce" : ""}`} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">
                        {submitting
                          ? "Parsing your CV and extracting background..."
                          : "Click to upload your CV (PDF, DOCX, or TXT)"}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        Parsed locally with pdfplumber + skills taxonomy · Max 5 MB
                      </p>
                    </div>
                    <input
                      type="file"
                      accept=".pdf,.docx,.txt"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) handleFileUpload(f);
                      }}
                    />
                  </label>
                  {uploadError && (
                    <p className="text-xs text-red-500 bg-red-500/10 border border-red-500/20 px-3.5 py-2.5 rounded-xl">
                      {uploadError}
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={handleManualSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder="e.g. Priya Nair"
                        className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                        Your Email (for Test Mode sends)
                      </label>
                      <input
                        type="email"
                        value={manualEmail}
                        onChange={(e) => setManualEmail(e.target.value)}
                        placeholder="priya@example.com"
                        className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
                      />
                    </div>
                  </div>
                  <EducationSection
                    value={manualEdu}
                    onChange={setManualEdu}
                  />
                  <ChipEditor
                    label="Past Companies"
                    items={manualPast}
                    onChange={setManualPast}
                    placeholder="e.g. Razorpay, Flipkart, Microsoft"
                  />
                  <ChipEditor
                    label="Skills"
                    items={manualSkills}
                    onChange={setManualSkills}
                    placeholder="e.g. Python, TypeScript, Next.js, FastAPI"
                  />
                  <ChipEditor
                    label="Startup Interests"
                    items={manualInterests}
                    onChange={setManualInterests}
                    placeholder="e.g. AI Agents, DevTools, Fintech"
                  />
                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 cursor-pointer"
                    >
                      Find Matching Founders
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        ) : tab === "profile" || reviewingProfile ? (
          /* Step 2: Review & Edit Extracted Facts */
          <div className="max-w-3xl mx-auto rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Step 2 · Review Extracted Facts
                </span>
                <h2 className="text-xl font-semibold mt-0.5">
                  Verify your background before matching
                </h2>
              </div>
              <CheckCircle2 className="w-6 h-6 text-[var(--accent)]" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Your Email (Test Mode Recipient)
                </label>
                <input
                  type="email"
                  value={profile.email || ""}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
                />
              </div>
            </div>

            <EducationSection
              value={profile.education}
              prefilledFromCv={wasUploadedFromCv}
              onChange={(education) => setProfile({ ...profile, education })}
            />
            <ChipEditor
              label="Past Companies"
              items={profile.past_companies}
              onChange={(past_companies) => setProfile({ ...profile, past_companies })}
            />
            <ChipEditor
              label="Skills"
              items={profile.skills}
              onChange={(skills) => setProfile({ ...profile, skills })}
            />
            <ChipEditor
              label="Interests"
              items={profile.interests}
              onChange={(interests) => setProfile({ ...profile, interests })}
            />

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleSaveProfileEdits}
                disabled={submitting || hasEducationErrors(profile.education)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                Save & Rank Matches
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : tab === "outreach" ? (
          <OutreachTracker
            items={outreach}
            onUpdated={(updated) =>
              setOutreach((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
            }
            onNotify={notify}
          />
        ) : (
          /* Step 3: Matches Explorer */
          <div className="space-y-6">
            {/* Filters Bar */}
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search founder, startup, stack, or reason..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
                />
              </div>
              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium outline-none"
                aria-label="Filter by sector"
              >
                {SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s === "All" ? "All Sectors" : s}
                  </option>
                ))}
              </select>
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium outline-none"
                aria-label="Filter by city"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c === "All" ? "All Cities" : c}
                  </option>
                ))}
              </select>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium outline-none"
                aria-label="Filter by stage"
              >
                {STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st === "All" ? "All Stages" : st}
                  </option>
                ))}
              </select>
              <div
                role="group"
                aria-label="Dataset tier filter"
                className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1"
              >
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "real", label: "Real" },
                    { id: "demo", label: "Demo" },
                  ] as const
                ).map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTierFilter(id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                      tierFilter === id
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShortlistOnly((s) => !s)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                  shortlistOnly
                    ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
                    : "border-[var(--border)] text-[var(--text-muted)]"
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                Shortlist ({shortlistedIds.size})
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Showing <strong>{filteredMatches.length}</strong> ranked founders for{" "}
                <strong>{profile.name.replace(/[\s\-–—]+$/, "")}</strong>
              </span>
              <button
                type="button"
                onClick={() => setTab("profile")}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                Edit extracted background
              </button>
            </div>

            {/* Matches Grid (Loading | API Error | Filtered Empty | Results) */}
            {loadingMatches ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-48 rounded-2xl bg-[var(--surface)] border border-[var(--border)] animate-pulse"
                  />
                ))}
              </div>
            ) : matchesError ? (
              <div className="p-10 text-center rounded-2xl border border-red-500/30 bg-red-500/5 space-y-3">
                <p className="text-sm font-semibold text-red-500">
                  Failed to load matches: {matchesError}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => loadWorkspaceData(profile)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
                  >
                    Retry
                  </button>
                  <a
                    href={`${API_BASE}/api/health`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-xl text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)]"
                  >
                    Check /api/health
                  </a>
                </div>
              </div>
            ) : filteredMatches.length === 0 ? (
              <div className="p-12 text-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)]">
                <p className="text-sm font-medium">No founders match those filters</p>
                <button
                  type="button"
                  onClick={() => {
                    setSectorFilter("All");
                    setCityFilter("All");
                    setStageFilter("All");
                    setTierFilter("all");
                    setShortlistOnly(false);
                    setSearchQuery("");
                  }}
                  className="mt-3 text-xs text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Reset all filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredMatches.map((m, idx) => {
                  const isShortlisted = shortlistedIds.has(m.person_id);
                  return (
                    <motion.div
                      key={m.person_id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(idx * 0.02, 0.25) }}
                      className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent)]/50 transition shadow-xs"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3.5">
                            <ScoreRing score={m.score} />
                            <div>
                              <h3 className="font-semibold text-base leading-tight flex flex-wrap items-center gap-2">
                                {m.name}
                                {m.is_synthetic && (
                                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/20">
                                    Demo data
                                  </span>
                                )}
                                {m.match_tier === "weak" && (
                                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-500/15 text-[var(--text-muted)]">
                                    Weak match
                                  </span>
                                )}
                              </h3>
                              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                                {m.role} ·{" "}
                                <span className="font-medium text-[var(--text)]">
                                  {m.company.name}
                                </span>
                              </p>
                              <div className="flex flex-wrap gap-1.5 mt-1.5">
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--surface-muted)]">
                                  {m.company.sector}
                                </span>
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--surface-muted)]">
                                  {m.company.stage}
                                </span>
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--surface-muted)]">
                                  {m.company.hq_city}
                                </span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleShortlist(m.person_id)}
                            className={`p-2 rounded-xl border transition cursor-pointer ${
                              isShortlisted
                                ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
                                : "border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                            }`}
                            aria-label={`Shortlist ${m.name}`}
                          >
                            <Bookmark className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Why Relevant */}
                        <ul className="space-y-1 text-xs text-[var(--text-muted)]">
                          {m.reasons.slice(0, 3).map((r) => (
                            <li key={r} className="flex items-start gap-1.5">
                              <span className="text-[var(--accent)] mt-0.5">•</span>
                              <span>{r}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
                        <span className="text-[11px] font-mono-code text-[var(--text-muted)] truncate">
                          {m.email_guess || "no-email"} ({m.email_status})
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActivePerson(m)}
                            className="px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                          >
                            Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => setComposerMatch(m)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            Draft Email
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Drawers & Modals */}
      <PersonDrawer
        match={activePerson}
        onClose={() => setActivePerson(null)}
        onDraftEmail={(m) => {
          setActivePerson(null);
          setComposerMatch(m);
        }}
      />

      {profile && (
        <EmailComposerModal
          profileId={profile.id}
          profileEmail={profile.email}
          match={composerMatch}
          onClose={() => setComposerMatch(null)}
          onSent={async (msg) => {
            notify(msg);
            const updatedOutreach = await api.listOutreach(profile.id);
            setOutreach(updatedOutreach);
          }}
        />
      )}

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl bg-[var(--text)] text-[var(--surface)] text-xs font-medium shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
