"use client";

import { useState } from "react";
import Link from "next/link";
import { LayoutGrid, MessageSquare, Table as TableIcon } from "lucide-react";
import { api } from "@/lib/api";
import type { OutreachItem, OutreachStatus } from "@/lib/types";
import { AppShell } from "@/components/AppShell";
import { useWorkspace } from "@/components/WorkspaceProvider";

const PIPELINE_COLS: OutreachStatus[] = [
  "Shortlisted",
  "Drafted",
  "Sent",
  "Replied",
  "Meeting",
  "Closed",
];

function normalizeStatus(status: OutreachStatus): OutreachStatus {
  if (status === "Opened/Replied") return "Replied";
  if (status === "Follow-up") return "Sent";
  return status;
}

export default function PipelinePage() {
  const { profile, outreach, setOutreach, notify } = useWorkspace();
  const [view, setView] = useState<"kanban" | "table">("kanban");
  const [dragId, setDragId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");

  const moveItem = async (item: OutreachItem, nextStatus: OutreachStatus) => {
    const prev = outreach;
    setOutreach(outreach.map((x) => (x.id === item.id ? { ...x, status: nextStatus } : x)));
    try {
      const updated = await api.updateOutreach(item.id, { status: nextStatus });
      setOutreach(outreach.map((x) => (x.id === updated.id ? updated : x)));
      notify(`Moved ${item.company_name} to ${nextStatus}`);
    } catch {
      setOutreach(prev);
      notify("Could not update status");
    }
  };

  const saveNotes = async (item: OutreachItem) => {
    try {
      const updated = await api.updateOutreach(item.id, { notes: notesDraft });
      setOutreach(outreach.map((x) => (x.id === updated.id ? updated : x)));
      setEditingId(null);
      notify("Notes saved");
    } catch {
      notify("Failed to save notes");
    }
  };

  if (!profile) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 text-center space-y-3">
          <h1 className="text-2xl font-semibold">Pipeline</h1>
          <p className="text-sm text-[var(--text-muted)]">Load a profile first to track outreach.</p>
          <Link href="/" className="inline-block px-5 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)]">
            Get Started
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Pipeline</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Drag and drop contacts across stages or switch to table view.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              type="button"
              onClick={() => setView("kanban")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                view === "kanban" ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "text-[var(--text-muted)]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => setView("table")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                view === "table" ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "text-[var(--text-muted)]"
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" /> Table
            </button>
          </div>
        </div>

        {outreach.length === 0 ? (
          <div className="p-12 text-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] space-y-2">
            <MessageSquare className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
            <p className="text-sm font-medium">Your pipeline is empty</p>
            <p className="text-xs text-[var(--text-muted)]">
              Go to <Link href="/people" className="text-[var(--accent)] underline">People</Link> to draft and send a test email.
            </p>
          </div>
        ) : view === "kanban" ? (
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {PIPELINE_COLS.map((col) => {
              const colItems = outreach.filter((i) => normalizeStatus(i.status) === col);
              return (
                <div
                  key={col}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    const item = outreach.find((o) => o.id === dragId);
                    if (item && normalizeStatus(item.status) !== col) moveItem(item, col);
                    setDragId(null);
                  }}
                  className="rounded-2xl bg-[var(--surface-muted)]/60 border border-[var(--border)] p-3 space-y-2.5 min-h-[260px]"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold">{col}</span>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">{colItems.length}</span>
                  </div>
                  <div className="space-y-2">
                    {colItems.map((item) => (
                      <div
                        key={item.id}
                        draggable
                        onDragStart={() => setDragId(item.id)}
                        className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2 cursor-grab active:cursor-grabbing shadow-xs"
                      >
                        <div>
                          <Link href={`/people/${item.person_id}`} className="text-xs font-semibold hover:underline block">
                            {item.person_name}
                          </Link>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">{item.company_name}</p>
                        </div>
                        <select
                          value={normalizeStatus(item.status)}
                          onChange={(e) => moveItem(item, e.target.value as OutreachStatus)}
                          aria-label={`Status for ${item.person_name}`}
                          className="w-full text-[11px] px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] outline-none"
                        >
                          {PIPELINE_COLS.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        {editingId === item.id ? (
                          <div className="space-y-1">
                            <textarea
                              rows={2}
                              value={notesDraft}
                              onChange={(e) => setNotesDraft(e.target.value)}
                              className="w-full text-[11px] p-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] outline-none"
                            />
                            <div className="flex justify-end gap-1">
                              <button onClick={() => setEditingId(null)} className="text-[10px] px-2 py-0.5 text-[var(--text-muted)]">Cancel</button>
                              <button onClick={() => saveNotes(item)} className="text-[10px] px-2 py-0.5 rounded bg-[var(--accent)] text-[var(--accent-contrast)]">Save</button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setNotesDraft(item.notes || "");
                            }}
                            className="w-full text-left text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] line-clamp-2 cursor-pointer"
                          >
                            {item.notes || "+ Add note"}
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
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {outreach.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-medium">{item.person_name}</td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{item.company_name}</td>
                    <td className="px-4 py-3">
                      <select
                        value={normalizeStatus(item.status)}
                        onChange={(e) => moveItem(item, e.target.value as OutreachStatus)}
                        className="px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] outline-none"
                      >
                        {PIPELINE_COLS.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{item.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
