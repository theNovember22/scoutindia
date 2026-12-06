"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar as CalendarIcon, Download, ExternalLink, Plus, Trash2 } from "lucide-react";
import { API_BASE, api } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { useWorkspace } from "@/components/WorkspaceProvider";

export default function MeetingsPage() {
  const { profile, matches, meetings, setMeetings, notify } = useWorkspace();

  const [personId, setPersonId] = useState("");
  const [date, setDate] = useState("2026-12-10");
  const [time, setTime] = useState("15:00");
  const [link, setLink] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !personId) return;
    setSaving(true);
    try {
      const created = await api.createMeeting({
        profile_id: profile.id,
        person_id: personId,
        date,
        time,
        meeting_link: link || undefined,
        notes,
      });
      setMeetings([...meetings, created]);
      setNotes("");
      setLink("");
      notify("Meeting logged");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to log meeting");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteMeeting(id);
      setMeetings(meetings.filter((m) => m.id !== id));
      notify("Meeting removed");
    } catch {
      notify("Failed to delete meeting");
    }
  };

  if (!profile) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 text-center space-y-3">
          <h1 className="text-2xl font-semibold">Meetings</h1>
          <p className="text-sm text-[var(--text-muted)]">Load a profile first to log calls.</p>
          <Link href="/" className="inline-block px-5 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)]">
            Get Started
          </Link>
        </div>
      </AppShell>
    );
  }

  // Simple current-month calendar grid
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Meetings</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Log coffee chats and intro calls per contact, and download .ics calendar invites.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Log Meeting Form */}
          <form
            onSubmit={handleAdd}
            className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-3.5 h-fit"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[var(--accent)]" /> Log a Call
            </h2>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Contact *</label>
              <select
                required
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
              >
                <option value="">Select contact...</option>
                {matches.slice(0, 60).map((m) => (
                  <option key={m.person_id} value={m.person_id}>
                    {m.name} ({m.company.name})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Time</label>
                <input
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Meeting Link</label>
              <input
                type="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Agenda or takeaways..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
            >
              {saving ? "Saving..." : "Log Meeting"}
            </button>
          </form>

          {/* List + Calendar */}
          <div className="lg:col-span-2 space-y-5">
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[var(--accent)]" />
                {today.toLocaleString("en-US", { month: "long", year: "numeric" })}
              </h2>
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                  const dayStr = `${monthPrefix}-${String(day).padStart(2, "0")}`;
                  const dayMtgs = meetings.filter((m) => m.date === dayStr);
                  return (
                    <div
                      key={day}
                      className={`p-2 rounded-xl border text-xs ${
                        dayMtgs.length > 0
                          ? "border-[var(--accent)] bg-[var(--accent-soft)]/50 font-semibold"
                          : "border-[var(--border)] bg-[var(--bg)]/40 text-[var(--text-muted)]"
                      }`}
                    >
                      <span>{day}</span>
                      {dayMtgs.length > 0 && (
                        <span className="block text-[9px] text-[var(--accent)] truncate">
                          {dayMtgs.length} call
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-3">
              <h2 className="text-sm font-semibold">Scheduled Calls ({meetings.length})</h2>
              {meetings.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No meetings logged yet.</p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {meetings.map((m) => (
                    <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">{m.person_name} · {m.company_name}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {m.date} at {m.time} {m.notes ? `· ${m.notes}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {m.meeting_link && (
                          <a
                            href={m.meeting_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-[var(--border)]"
                          >
                            <ExternalLink className="w-3 h-3" /> Join
                          </a>
                        )}
                        <a
                          href={`${API_BASE}/api/meetings/${m.id}/ics`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-[var(--border)] hover:bg-[var(--surface-muted)]"
                        >
                          <Download className="w-3 h-3" /> .ics
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDelete(m.id)}
                          aria-label="Delete meeting"
                          className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
