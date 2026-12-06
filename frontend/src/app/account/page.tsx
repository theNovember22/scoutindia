"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Compass, Download, LogOut, MailCheck, Play, Plus, Save, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { solvePow } from "@/lib/pow";
import type { TestAddress } from "@/lib/types";
import { startIntroduction, startWalkthrough } from "@/lib/tours";
import { AppShell } from "@/components/AppShell";
import { useWorkspace } from "@/components/WorkspaceProvider";

export default function AccountPage() {
  const router = useRouter();
  const { clerkEnabled, authUser, profile, setProfile, settings, setSettings, setOutreach, setMeetings, notify } = useWorkspace();

  const [displayName, setDisplayName] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const [schoolShort, setSchoolShort] = useState("");
  const [affiliations, setAffiliations] = useState(false);
  const [signature, setSignature] = useState("");
  const [batchSize, setBatchSize] = useState(10);
  const [defaultTone, setDefaultTone] = useState<"warm" | "concise" | "technical">("warm");
  const [followupDays, setFollowupDays] = useState(4);
  const [saving, setSaving] = useState(false);

  const [testAddresses, setTestAddresses] = useState<TestAddress[]>([]);
  const [newTestEmail, setNewTestEmail] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<string | null>(null);
  const [confirmCode, setConfirmCode] = useState("");

  useEffect(() => {
    if (!profile) return;
    api.listTestAddresses(profile.id).then(setTestAddresses).catch(() => {});
  }, [profile]);

  useEffect(() => {
    if (settings) {
      setDisplayName(settings.display_name || profile?.name || "");
      setTestEmail(settings.test_email || profile?.email || "");
      setSchoolShort(settings.school_short_name || "");
      setAffiliations(settings.affiliations_enabled);
      setSignature(settings.signature || "");
      setBatchSize(settings.daily_batch_size);
      setDefaultTone(settings.default_tone);
      setFollowupDays(settings.followup_days);
    } else if (profile) {
      setDisplayName(profile.name);
      setTestEmail(profile.email || "");
    }
  }, [settings, profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      const updated = await api.updateSettings(profile.id, {
        display_name: displayName || null,
        test_email: testEmail || null,
        school_short_name: schoolShort || null,
        affiliations_enabled: affiliations,
        signature,
        daily_batch_size: batchSize,
        default_tone: defaultTone,
        followup_days: followupDays,
      });
      setSettings(updated);
      notify("Account settings saved");
    } catch {
      notify("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    if (!profile) return;
    try {
      const data = await api.exportData(profile.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `scoutindia-export-${profile.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify("Data exported as JSON");
    } catch {
      notify("Export failed");
    }
  };

  const handleDelete = async () => {
    if (!profile) return;
    try {
      await api.deleteMe(profile.id);
    } catch {
      // ignore if rotated
    }
    setProfile(null);
    setSettings(null);
    setOutreach([]);
    setMeetings([]);
    notify("Profile and outreach history deleted");
    router.push("/");
  };

  if (!profile) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 text-center space-y-3">
          <h1 className="text-2xl font-semibold">Account</h1>
          <p className="text-sm text-[var(--text-muted)]">Load a profile first to manage account settings.</p>
          <Link href="/" className="inline-block px-5 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)]">
            Get Started
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Account</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Manage your outreach defaults, walkthrough guides, and data export.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Jump to sidebar */}
          <aside className="md:col-span-3 space-y-1 text-xs">
            <p className="px-3 py-1 font-semibold uppercase tracking-wider text-[10px] text-[var(--text-muted)]">
              Jump to
            </p>
            {[
              { href: "#general", label: "General" },
              { href: "#outreach", label: "Outreach" },
              { href: "#guides", label: "Guides" },
              { href: "#data", label: "Data and deletion" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="block px-3 py-2 rounded-xl hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                {item.label}
              </a>
            ))}
          </aside>

          {/* Main Settings Sections */}
          <form onSubmit={handleSave} className="md:col-span-9 space-y-6">
            <section id="general" className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <h2 className="text-sm font-semibold">General</h2>
                {clerkEnabled && authUser.isSignedIn ? (
                  <div className="flex items-center gap-2.5">
                    <span className="text-[11px] text-[var(--accent)] font-medium">
                      Signed in as {authUser.email || authUser.fullName}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await authUser.signOut();
                        notify("Signed out");
                        router.push("/");
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" /> Sign out
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)]">Local profile</span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">Display Name (signs emails)</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">Test-Mode Recipient Email</label>
                  <input
                    type="email"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    School Short Name (used in subjects, e.g. &ldquo;NIT Trichy&rdquo;)
                  </label>
                  <input
                    type="text"
                    value={schoolShort}
                    onChange={(e) => setSchoolShort(e.target.value)}
                    placeholder="e.g. NIT Goa"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-muted)]/60 cursor-pointer">
                <div>
                  <p className="text-xs font-medium">Match community &amp; alumni affiliations</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Off by default. Applies only to your own profile matching.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={affiliations}
                  onChange={(e) => setAffiliations(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
              </label>
            </section>

            <section id="outreach" className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4">
              <h2 className="text-sm font-semibold border-b border-[var(--border)] pb-3">Outreach</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">Daily Batch Size</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={batchSize}
                    onChange={(e) => setBatchSize(Number(e.target.value) || 10)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">Default Tone</label>
                  <select
                    value={defaultTone}
                    onChange={(e) => setDefaultTone(e.target.value as "warm" | "concise" | "technical")}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                  >
                    <option value="warm">Warm</option>
                    <option value="concise">Concise</option>
                    <option value="technical">Technical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">Follow-up Reminder (days)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={followupDays}
                    onChange={(e) => setFollowupDays(Number(e.target.value) || 4)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Email Signature</label>
                <textarea
                  rows={2}
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                  placeholder="e.g. github.com/bhargav | +91-..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save Settings"}
                </button>
              </div>

              {/* My Test Addresses */}
              <div className="pt-4 border-t border-[var(--border)] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-1.5">
                      <MailCheck className="w-3.5 h-3.5 text-[var(--accent)]" /> My verified emails
                    </h3>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Add another owned address and confirm via 6-digit OTP.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={newTestEmail}
                    onChange={(e) => setNewTestEmail(e.target.value)}
                    placeholder="other-inbox@gmail.com"
                    className="flex-1 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!profile || !newTestEmail.trim()) return;
                      try {
                        const { pow_ts, pow_nonce } = await solvePow(newTestEmail.trim());
                        const added = await api.verifyEmailStart({
                          profile_id: profile.id,
                          email: newTestEmail.trim(),
                          website_url: "",
                          pow_ts,
                          pow_nonce,
                        });
                        setTestAddresses((prev) => [added, ...prev.filter((x) => x.email !== added.email)]);
                        setConfirmTarget(added.email);
                        setNewTestEmail("");
                        notify(`6-digit code sent to ${added.email}`);
                      } catch (e) {
                        notify(e instanceof Error ? e.message : "Failed to add address");
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>

                {confirmTarget && (
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--surface-muted)]/60">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Enter 6-digit code for <strong>{confirmTarget}</strong>:
                    </span>
                    <input
                      type="text"
                      maxLength={6}
                      value={confirmCode}
                      onChange={(e) => setConfirmCode(e.target.value)}
                      placeholder="123456"
                      className="w-24 px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-mono-code outline-none"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!profile || !confirmTarget) return;
                        try {
                          const confirmed = await api.verifyEmailConfirm({
                            profile_id: profile.id,
                            email: confirmTarget,
                            code: confirmCode,
                          });
                          setTestAddresses((prev) => prev.map((x) => (x.id === confirmed.id ? confirmed : x)));
                          setConfirmTarget(null);
                          setConfirmCode("");
                          notify(`${confirmed.email} confirmed!`);
                        } catch (e) {
                          notify(e instanceof Error ? e.message : "Invalid code");
                        }
                      }}
                      className="px-3 py-1 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
                    >
                      Confirm
                    </button>
                  </div>
                )}

                {testAddresses.length > 0 && (
                  <ul className="space-y-1.5">
                    {testAddresses.map((ta) => (
                      <li
                        key={ta.id}
                        className="flex items-center justify-between px-3 py-1.5 rounded-xl border border-[var(--border)] text-xs"
                      >
                        <span>
                          {ta.email}{" "}
                          <span className={`ml-1.5 text-[10px] px-2 py-0.5 rounded-full font-medium ${ta.confirmed ? "btn-mono-primary" : "border border-dashed border-[var(--border-strong)] text-[var(--text-muted)]"}`}>
                            {ta.confirmed ? "Confirmed" : "Pending code"}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteTestAddress(ta.id);
                            setTestAddresses((prev) => prev.filter((x) => x.id !== ta.id));
                          }}
                          className="text-[var(--text-muted)] hover:text-[var(--text)] hover:underline text-[11px] cursor-pointer"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section id="guides" className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-3">
              <h2 className="text-sm font-semibold">Guides</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Replay the interactive workspace tour or learn how contacts are ranked.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => startWalkthrough()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-[var(--accent)]" /> Start walkthrough
                </button>
                <button
                  type="button"
                  onClick={() => startIntroduction()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-[var(--accent)]" /> Start introduction
                </button>
              </div>
            </section>

            <section id="data" className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4">
              <h2 className="text-sm font-semibold">Data and deletion</h2>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                <strong>Sample dataset note:</strong> ScoutIndia combines 144 verified real Indian startups (158 founders with cited public sources) with 1,000 generated demo profiles included to load-test vector ranking and outreach workflows.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export my data (JSON)
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="btn-mono-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete my profile and outreach history
                </button>
              </div>
            </section>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
