"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";

interface ChipEditorProps {
  label: string;
  items: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}

export function ChipEditor({
  label,
  items,
  onChange,
  placeholder = "Add item and press Enter",
}: ChipEditorProps) {
  const [draft, setDraft] = useState("");

  const addItem = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (!items.some((i) => i.toLowerCase() === trimmed.toLowerCase())) {
      onChange([...items, trimmed]);
    }
    setDraft("");
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-[var(--text-muted)]">
        {label}
      </label>
      <div className="flex flex-wrap gap-1.5 min-h-[42px] p-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-solid)]/80 backdrop-blur-md">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--accent-soft)] border border-[var(--border)] text-[var(--text)]"
          >
            {item}
            <button
              type="button"
              onClick={() => onChange(items.filter((x) => x !== item))}
              className="hover:opacity-70 rounded-full p-0.5 cursor-pointer"
              aria-label={`Remove ${item}`}
            >
              <X className="w-3 h-3" strokeWidth={1.5} />
            </button>
          </span>
        ))}
        <div className="inline-flex items-center gap-1 flex-1 min-w-[140px]">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addItem();
              }
            }}
            placeholder={placeholder}
            className="w-full bg-transparent text-xs outline-none px-1 py-1 text-[var(--text)] placeholder:text-[var(--text-subtle)]"
          />
          {draft.trim() && (
            <button
              type="button"
              onClick={addItem}
              className="p-1 rounded-lg text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
              aria-label={`Add ${label}`}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
