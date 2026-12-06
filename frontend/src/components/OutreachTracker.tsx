"use client";

import { useState } from "react";
import { LayoutGrid, MessageSquare, Table as TableIcon } from "lucide-react";
import { api } from "@/lib/api";
import type { OutreachItem, OutreachStatus } from "@/lib/types";

const STATUSES: OutreachStatus[] = [
  "Drafted",
  "Sent",
  "Opened/Replied",
  "Follow-up",
  "Closed",
];

const STATUS_BADGE: Record<OutreachStatus, string> = {
  Shortlisted: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300",
  Drafted: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300",
  Sent: "bg-blue-500/15 text-blue-600 dark:text-blue-300",
  Replied: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  "Opened/Replied": "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  "Follow-up": "bg-amber-500/15 text-amber-600 dark:text-amber-300",
  Meeting: "bg-teal-500/15 text-teal-600 dark:text-teal-300",
  Closed: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
};

interface OutreachTrackerProps {
  items: OutreachItem[];
  onUpdated: (updated: OutreachItem) => void;
  onNotify: (msg: string) => void;
}

export function OutreachTracker({ items, onUpdated, onNotify }: OutreachTrackerProps) {
  const [view, setView] = useState<"kanban" | "table">("kanban");
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");

  const contactedCount = items.filter((i) => i.status !== "Drafted").length;
  const repliedCount = items.filter((i) => i.status === "Opened/Replied").length;
  const responseRate = contactedCount > 0 ? Math.round((repliedCount / contactedCount) * 100) : 0;

  const handleStatusChange = async (item: OutreachItem, nextStatus: OutreachStatus) => {
    try {
      const updated = await api.updateOutreach(item.id, { status: nextStatus });
      onUpdated(updated);
      onNotify(`Moved ${item.company_name} to ${nextStatus}`);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Failed to update status");
    }
  };

  const handleSaveNotes = async (item: OutreachItem) => {
    try {
      const updated = await api.updateOutreach(item.id, { notes: notesDraft });
      onUpdated(updated);
      setEditingNotesId(null);
      onNotify("Notes saved");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Failed to save notes");
    }
  };

  return (
    <div className="space-y-6">
      {/* Stats Header */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
          <p className="text-xs text-[var(--text-muted)]">Total Tracked</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums">{items.length}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
          <p className="text-xs text-[var(--text-muted)]">Contacted</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums">{contactedCount}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
          <p className="text-xs text-[var(--text-muted)]">Replies</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums text-[var(--accent)]">
            {repliedCount}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
          <p className="text-xs text-[var(--text-muted)]">Response Rate</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums">{responseRate}%</p>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Outreach Pipeline</h2>
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
          <button
            type="button"
            onClick={() => setView("kanban")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              view === "kanban"
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Board
          </button>
          <button
            type="button"
            onClick={() => setView("table")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              view === "table"
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" /> Table
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)]">
          <MessageSquare className="w-8 h-8 mx-auto text-[var(--text-muted)] mb-3" />
          <p className="text-sm font-medium">No outreach tracked yet</p>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Draft and send a test email to any matched founder to start tracking your pipeline.
          </p>
        </div>
      ) : view === "kanban" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {STATUSES.map((status) => {
            const colItems = items.filter((i) => i.status === status);
            return (
              <div
                key={status}
                className="rounded-2xl bg-[var(--surface-muted)]/60 border border-[var(--border)] p-3 space-y-3 min-h-[240px]"
              >
                <div className="flex items-center justify-between px-1">
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${STATUS_BADGE[status]}`}>
                    {status}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] tabular-nums">
                    {colItems.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2 shadow-xs"
                    >
                      <div>
                        <p className="text-sm font-semibold leading-tight">{item.person_name}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {item.company_name} · {item.company_sector}
                        </p>
                      </div>
                      <select
                        value={item.status}
                        onChange={(e) => handleStatusChange(item, e.target.value as OutreachStatus)}
                        className="w-full text-xs px-2 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] outline-none"
                        aria-label={`Change status for ${item.person_name}`}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>

                      {editingNotesId === item.id ? (
                        <div className="space-y-1.5">
                          <textarea
                            rows={2}
                            value={notesDraft}
                            onChange={(e) => setNotesDraft(e.target.value)}
                            className="w-full text-xs p-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] outline-none"
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingNotesId(null)}
                              className="text-[11px] px-2 py-1 rounded text-[var(--text-muted)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveNotes(item)}
                              className="text-[11px] px-2.5 py-1 rounded bg-[var(--accent)] text-[var(--accent-contrast)]"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNotesId(item.id);
                            setNotesDraft(item.notes || "");
                          }}
                          className="w-full text-left text-xs text-[var(--text-muted)] hover:text-[var(--text)] line-clamp-2 cursor-pointer"
                        >
                          {item.notes ? item.notes : "+ Add note..."}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] text-xs uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Founder</th>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">{item.person_name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{item.person_role}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{item.company_name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{item.company_sector}</p>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={item.status}
                      onChange={(e) => handleStatusChange(item, e.target.value as OutreachStatus)}
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] outline-none"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                    {item.notes || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
