"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { LayoutGrid, MessageSquare, Table as TableIcon } from "lucide-react";
import { api } from "@/lib/api";
import type { OutreachItem, OutreachStatus } from "@/lib/types";
import {
  GlassButton,
  GlassPanel,
  GlassSelect,
  GlassTextarea,
  LIQUID_SPRING,
  MonochromeStatusBadge,
} from "@/components/glass";

const STATUSES: OutreachStatus[] = [
  "Drafted",
  "Sent",
  "Opened/Replied",
  "Follow-up",
  "Closed",
];

interface OutreachTrackerProps {
  items: OutreachItem[];
  onUpdated: (updated: OutreachItem) => void;
  onNotify: (msg: string) => void;
}

export function OutreachTracker({ items, onUpdated, onNotify }: OutreachTrackerProps) {
  const reduced = useReducedMotion();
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
        <GlassPanel className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Total tracked</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums tracking-tight">{items.length}</p>
        </GlassPanel>
        <GlassPanel className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Contacted</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums tracking-tight">{contactedCount}</p>
        </GlassPanel>
        <GlassPanel className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Replies</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums tracking-tight">{repliedCount}</p>
        </GlassPanel>
        <GlassPanel className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Response rate</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums tracking-tight">{responseRate}%</p>
        </GlassPanel>
      </div>

      {/* View Switcher */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Outreach pipeline</h2>
        <div className="liquid-glass-pill inline-flex rounded-2xl p-1 gap-1">
          <button
            type="button"
            onClick={() => setView("kanban")}
            className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
              view === "kanban" ? "text-[var(--primary-text)]" : "text-[var(--text-muted)]"
            }`}
          >
            {view === "kanban" && (
              <motion.span
                layoutId="pipeline-view-pill"
                transition={reduced ? { duration: 0 } : LIQUID_SPRING}
                className="btn-mono-primary absolute inset-0 rounded-xl"
              />
            )}
            <LayoutGrid className="relative z-10 w-3.5 h-3.5" strokeWidth={1.5} />
            <span className="relative z-10">Board</span>
          </button>
          <button
            type="button"
            onClick={() => setView("table")}
            className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
              view === "table" ? "text-[var(--primary-text)]" : "text-[var(--text-muted)]"
            }`}
          >
            {view === "table" && (
              <motion.span
                layoutId="pipeline-view-pill"
                transition={reduced ? { duration: 0 } : LIQUID_SPRING}
                className="btn-mono-primary absolute inset-0 rounded-xl"
              />
            )}
            <TableIcon className="relative z-10 w-3.5 h-3.5" strokeWidth={1.5} />
            <span className="relative z-10">Table</span>
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <GlassPanel className="p-12 text-center border-dashed">
          <MessageSquare className="w-8 h-8 mx-auto text-[var(--text-muted)] mb-3" strokeWidth={1.5} />
          <p className="text-sm font-medium">No outreach tracked yet</p>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Draft and send a test email to any matched founder to start tracking your pipeline.
          </p>
        </GlassPanel>
      ) : view === "kanban" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {STATUSES.map((status) => {
            const colItems = items.filter((i) => i.status === status);
            return (
              <GlassPanel
                key={status}
                variant="solid"
                className="p-3 space-y-3 min-h-[240px]"
              >
                <div className="flex items-center justify-between px-1">
                  <MonochromeStatusBadge status={status} />
                  <span className="text-xs text-[var(--text-muted)] tabular-nums">
                    {colItems.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colItems.map((item) => (
                    <motion.div
                      key={item.id}
                      layout={!reduced}
                      transition={LIQUID_SPRING}
                      className="liquid-glass p-3.5 rounded-2xl space-y-2"
                    >
                      <div>
                        <p className="text-sm font-semibold leading-tight">{item.person_name}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {item.company_name} · {item.company_sector}
                        </p>
                      </div>
                      <GlassSelect
                        value={item.status}
                        onChange={(e) => handleStatusChange(item, e.target.value as OutreachStatus)}
                        className="!py-1.5 !px-2.5 !text-xs !rounded-xl"
                        aria-label={`Change status for ${item.person_name}`}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </GlassSelect>

                      {editingNotesId === item.id ? (
                        <div className="space-y-1.5">
                          <GlassTextarea
                            rows={2}
                            value={notesDraft}
                            onChange={(e) => setNotesDraft(e.target.value)}
                            className="!text-xs !p-2 !rounded-xl"
                          />
                          <div className="flex justify-end gap-1.5">
                            <GlassButton
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditingNotesId(null)}
                            >
                              Cancel
                            </GlassButton>
                            <GlassButton
                              variant="primary"
                              size="sm"
                              onClick={() => handleSaveNotes(item)}
                            >
                              Save
                            </GlassButton>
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
                    </motion.div>
                  ))}
                </div>
              </GlassPanel>
            );
          })}
        </div>
      ) : (
        <GlassPanel variant="solid" className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3 font-medium">Founder</th>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-[var(--accent-soft)]/50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium">{item.person_name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{item.person_role}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{item.company_name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{item.company_sector}</p>
                  </td>
                  <td className="px-4 py-3">
                    <GlassSelect
                      value={item.status}
                      onChange={(e) => handleStatusChange(item, e.target.value as OutreachStatus)}
                      className="!w-auto !text-xs !px-2.5 !py-1.5 !rounded-xl"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </GlassSelect>
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                    {item.notes || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassPanel>
      )}
    </div>
  );
}
