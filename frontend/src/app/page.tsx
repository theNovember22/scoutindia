"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, FileUp, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { EducationInfo } from "@/lib/types";
import { AuthHeaderControls } from "@/components/AuthHeaderControls";
import { ChipEditor } from "@/components/ChipEditor";
import { EducationSection, hasEducationErrors } from "@/components/EducationSection";
import { useWorkspace } from "@/components/WorkspaceProvider";

export default function LandingPage() {
  const router = useRouter();
  const { clerkEnabled, authUser: authState, profile, setProfile, health, notify, loadSampleProfile } = useWorkspace();

  const [mode, setMode] = useState<"upload" | "manual">("upload");
  const [manualName, setManualName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualEdu, setManualEdu] = useState<EducationInfo>({ ug: null, has_pg: false, pg: null });
  const [manualPast, setManualPast] = useState<string[]>([]);
  const [manualSkills, setManualSkills] = useState<string[]>([]);
  const [manualInterests, setManualInterests] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (authState.isSignedIn) {
      if (authState.fullName && !manualName) setManualName(authState.fullName);
      if (authState.email && !manualEmail) setManualEmail(authState.email);
    }
  }, [authState, manualName, manualEmail]);

  const handleDemo = async () => {
    setSubmitting(true);
    try {
      await loadSampleProfile();
      router.push("/dashboard");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failed to load demo");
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
      notify("CV parsed! Verify your extracted background.");
      router.push("/profile");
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
      notify("Profile created!");
      router.push("/people");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to create profile");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center font-bold text-sm">
              S
            </div>
            <div>
              <span className="font-semibold text-sm block leading-none">ScoutIndia</span>
              <span className="text-[11px] text-[var(--text-muted)]">
                {(health?.people_count ?? 1158).toLocaleString()} contacts
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="liquid-glass-pill hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium text-[var(--text)] border border-dashed border-[var(--border-strong)]">
              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
              Test mode
            </span>
            {profile && (
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="btn-mono-primary px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Open workspace
              </button>
            )}
            <AuthHeaderControls clerkEnabled={clerkEnabled} />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 space-y-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-5"
        >
          <div className="liquid-glass-pill inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium text-[var(--text)]">
            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />
            Indian startup outreach workspace · Zero paid APIs
          </div>
          <h1 className="font-serif-display text-4xl sm:text-6xl font-semibold tracking-tight leading-[1.06]">
            Find the right Indian startup founders — and write emails grounded in{" "}
            <span className="underline decoration-2 underline-offset-4">real</span> shared facts.
          </h1>
          <p className="text-base text-[var(--text-muted)] max-w-2xl mx-auto">
            Upload your CV, review your ranked matches across{" "}
            {(health?.people_count ?? 1158).toLocaleString()} startup contacts, manage your
            daily outreach batch, and track every reply in one workspace.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleDemo}
              disabled={submitting}
              className="btn-mono-primary inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-semibold cursor-pointer disabled:opacity-40"
            >
              <Sparkles className="w-4 h-4" strokeWidth={1.5} />
              {submitting ? "Loading..." : "Try with sample CV (30s demo)"}
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </motion.div>

        {/* How test mode works */}
        <div className="liquid-glass rounded-3xl px-5 py-4 flex items-start gap-3 border border-dashed border-[var(--border-strong)]">
          <ShieldCheck className="w-5 h-5 text-[var(--text)] shrink-0 mt-0.5" strokeWidth={1.5} />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold text-[var(--text)]">How test mode works</p>
            <p className="text-[var(--text-muted)] mt-0.5">
              Draft a cold email to any founder, then send it to your own inbox to see how it reads. We never email real founders.
            </p>
          </div>
        </div>

        <div className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div>
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Get started
              </span>
              <h2 className="text-xl font-semibold tracking-tight mt-0.5">Upload your CV or fill manually</h2>
            </div>
            <div className="liquid-glass-pill inline-flex rounded-2xl p-1">
              <button
                type="button"
                onClick={() => setMode("upload")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                  mode === "upload" ? "btn-mono-primary font-semibold" : "text-[var(--text-muted)]"
                }`}
              >
                Upload CV (PDF/DOCX)
              </button>
              <button
                type="button"
                onClick={() => setMode("manual")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                  mode === "manual" ? "btn-mono-primary font-semibold" : "text-[var(--text-muted)]"
                }`}
              >
                Manual form
              </button>
            </div>
          </div>

          {mode === "upload" ? (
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
                <p className="text-xs font-semibold text-[var(--text)] bg-[var(--accent-soft)] border border-dashed border-[var(--border-strong)] px-3.5 py-2.5 rounded-2xl">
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
                    className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Your Email (Test Mode Recipient)
                  </label>
                  <input
                    type="email"
                    value={manualEmail}
                    onChange={(e) => setManualEmail(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
                  />
                </div>
              </div>
              <EducationSection value={manualEdu} onChange={setManualEdu} />
              <ChipEditor label="Past Companies" items={manualPast} onChange={setManualPast} />
              <ChipEditor label="Skills" items={manualSkills} onChange={setManualSkills} />
              <ChipEditor label="Interests" items={manualInterests} onChange={setManualInterests} />
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={submitting || hasEducationErrors(manualEdu)}
                  className="btn-mono-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Continue to People
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
