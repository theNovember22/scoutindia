"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FileUp } from "lucide-react";
import { api } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { ChipEditor } from "@/components/ChipEditor";
import { EducationSection, hasEducationErrors } from "@/components/EducationSection";
import { useWorkspace } from "@/components/WorkspaceProvider";

export default function ProfilePage() {
  const router = useRouter();
  const { profile, setProfile, refreshMatches, notify } = useWorkspace();
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!profile) return;
    setSaving(true);
    try {
      let updated;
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
      await refreshMatches(updated);
      notify("Profile saved & matches updated");
      router.push("/people");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const handleReupload = async (file: File) => {
    setSaving(true);
    try {
      const parsed = await api.uploadCv(file);
      setProfile(parsed);
      notify("CV re-parsed! Please verify your background.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failed to parse CV");
    } finally {
      setSaving(false);
    }
  };

  if (!profile) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 text-center space-y-3">
          <h1 className="text-2xl font-semibold">Profile</h1>
          <p className="text-sm text-[var(--text-muted)]">Upload a CV or load the sample profile first.</p>
          <Link href="/" className="inline-block px-5 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)]">
            Get Started
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">My Profile</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Edit your structured UG/PG education, past companies, skills, and interests.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] cursor-pointer">
            <FileUp className="w-3.5 h-3.5 text-[var(--accent)]" />
            Re-upload CV
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) handleReupload(f);
              }}
            />
          </label>
        </div>

        <div className="rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Name</label>
              <input
                type="text"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Test Mode Email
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
            prefilledFromCv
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

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || hasEducationErrors(profile.education)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : "Save & Rank Matches"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
