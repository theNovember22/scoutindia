"use client";

import { useId } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GraduationCap, Sparkles } from "lucide-react";
import INDIAN_COLLEGES from "@/data/indian_colleges.json";
import type { EducationEntry, EducationInfo } from "@/lib/types";

const UG_COURSES = ["B.Tech", "B.E.", "B.Sc", "BCA", "BBA", "B.Com", "B.Des"];
const PG_COURSES = ["M.Tech", "M.S.", "MBA", "MCA", "M.Sc", "PGDM", "M.E.", "Ph.D"];
const BRANCHES = [
  "Computer Science",
  "Computer Science & Engineering",
  "Information Technology",
  "Electronics & Communication",
  "Electronics",
  "Electrical Engineering",
  "Mechanical Engineering",
  "Artificial Intelligence",
  "Data Science",
  "Mathematics and Computing",
  "Civil Engineering",
  "Chemical Engineering",
  "Finance & Strategy",
  "Product Management",
];

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from(
  { length: CURRENT_YEAR + 6 - 1990 + 1 },
  (_, i) => CURRENT_YEAR + 6 - i
);

export function emptyEntry(defaultCourse = "B.Tech"): EducationEntry {
  return {
    college: "",
    course: defaultCourse,
    branch: null,
    start_year: null,
    end_year: null,
    ongoing: false,
  };
}

export function validateEducationEntry(
  entry: EducationEntry | null,
  required: boolean
): string | null {
  if (!entry) {
    return required ? "College and course are required." : null;
  }
  const hasAny =
    Boolean(entry.college.trim()) ||
    Boolean(entry.branch?.trim()) ||
    entry.start_year !== null ||
    entry.end_year !== null ||
    entry.ongoing;

  if (!hasAny && !required) return null;

  if (!entry.college.trim()) return "College / University is required.";
  if (!entry.course.trim()) return "Course / Degree is required.";
  if (
    entry.start_year !== null &&
    entry.end_year !== null &&
    entry.start_year > entry.end_year
  ) {
    return "Start year must be on or before end year.";
  }
  return null;
}

export function hasEducationErrors(edu: EducationInfo): boolean {
  const ugErr = validateEducationEntry(edu.ug, false);
  const pgErr = edu.has_pg ? validateEducationEntry(edu.pg, true) : null;
  return Boolean(ugErr || pgErr);
}

function formatTimeline(entry: EducationEntry | null): string | null {
  if (!entry || !entry.college.trim()) return null;
  const yr =
    entry.start_year && entry.ongoing
      ? `${entry.start_year} to Present`
      : entry.start_year && entry.end_year
      ? `${entry.start_year} to ${entry.end_year}`
      : entry.end_year
      ? `Class of ${entry.end_year}`
      : entry.ongoing
      ? "Currently studying"
      : null;
  const deg = [entry.course, entry.branch].filter(Boolean).join(", ");
  return [yr, deg, entry.college].filter(Boolean).join(" · ");
}

interface EducationCardFieldsProps {
  title: string;
  entry: EducationEntry;
  courses: string[];
  prefilled?: boolean;
  error: string | null;
  onChange: (next: EducationEntry) => void;
}

function EducationCardFields({
  title,
  entry,
  courses,
  prefilled,
  error,
  onChange,
}: EducationCardFieldsProps) {
  const uid = useId();
  const collegeListId = `${uid}-colleges`;
  const courseListId = `${uid}-courses`;
  const branchListId = `${uid}-branches`;
  const timeline = formatTimeline(entry);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-[var(--accent)]" />
          {title}
        </span>
        {prefilled && entry.college.trim() && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="w-3 h-3" />
            Auto-filled from CV, please verify
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="sm:col-span-2">
          <label
            htmlFor={`${uid}-college`}
            className="block text-xs font-medium text-[var(--text-muted)] mb-1"
          >
            College / University
          </label>
          <input
            id={`${uid}-college`}
            type="text"
            list={collegeListId}
            value={entry.college}
            onChange={(e) => onChange({ ...entry, college: e.target.value })}
            placeholder="e.g. NIT Trichy, IIT Madras, BITS Pilani"
            className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
          />
          <datalist id={collegeListId}>
            {INDIAN_COLLEGES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        <div>
          <label
            htmlFor={`${uid}-course`}
            className="block text-xs font-medium text-[var(--text-muted)] mb-1"
          >
            Course / Degree
          </label>
          <input
            id={`${uid}-course`}
            type="text"
            list={courseListId}
            value={entry.course}
            onChange={(e) => onChange({ ...entry, course: e.target.value })}
            placeholder="e.g. B.Tech"
            className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
          />
          <datalist id={courseListId}>
            {courses.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        <div>
          <label
            htmlFor={`${uid}-branch`}
            className="block text-xs font-medium text-[var(--text-muted)] mb-1"
          >
            Branch / Specialisation
          </label>
          <input
            id={`${uid}-branch`}
            type="text"
            list={branchListId}
            value={entry.branch || ""}
            onChange={(e) =>
              onChange({ ...entry, branch: e.target.value || null })
            }
            placeholder="e.g. Computer Science"
            className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
          />
          <datalist id={branchListId}>
            {BRANCHES.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </div>

        <div>
          <label
            htmlFor={`${uid}-start`}
            className="block text-xs font-medium text-[var(--text-muted)] mb-1"
          >
            Start Year
          </label>
          <select
            id={`${uid}-start`}
            value={entry.start_year ?? ""}
            onChange={(e) =>
              onChange({
                ...entry,
                start_year: e.target.value ? Number(e.target.value) : null,
              })
            }
            className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none"
          >
            <option value="">Select year</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`${uid}-end`}
            className="block text-xs font-medium text-[var(--text-muted)] mb-1"
          >
            End Year (or Expected)
          </label>
          <select
            id={`${uid}-end`}
            value={entry.end_year ?? ""}
            disabled={entry.ongoing}
            onChange={(e) =>
              onChange({
                ...entry,
                end_year: e.target.value ? Number(e.target.value) : null,
              })
            }
            className="w-full px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm outline-none disabled:opacity-50"
          >
            <option value="">{entry.ongoing ? "Ongoing" : "Select year"}</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={entry.ongoing}
          onChange={(e) =>
            onChange({
              ...entry,
              ongoing: e.target.checked,
              end_year: e.target.checked ? null : entry.end_year,
            })
          }
          className="rounded accent-[var(--accent)]"
        />
        Currently studying
      </label>

      {error && (
        <p role="alert" className="text-xs font-semibold border border-dashed border-[var(--border-strong)] bg-[var(--accent-soft)] px-3 py-2 rounded-xl">
          {error}
        </p>
      )}

      {timeline && !error && (
        <p className="text-xs px-3 py-2 rounded-xl bg-[var(--surface-muted)] text-[var(--text-muted)]">
          {timeline}
        </p>
      )}
    </div>
  );
}

interface EducationSectionProps {
  value: EducationInfo;
  prefilledFromCv?: boolean;
  onChange: (next: EducationInfo) => void;
}

export function EducationSection({
  value,
  prefilledFromCv = false,
  onChange,
}: EducationSectionProps) {
  const ugEntry = value.ug || emptyEntry("B.Tech");
  const pgEntry = value.pg || emptyEntry("M.Tech");

  const ugError = validateEducationEntry(value.ug, false);
  const pgError = value.has_pg ? validateEducationEntry(value.pg, true) : null;

  return (
    <div className="space-y-4">
      <label className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
        Education
      </label>

      {/* UG Card (always shown) */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <EducationCardFields
          title="Undergraduate (UG)"
          entry={ugEntry}
          courses={UG_COURSES}
          prefilled={prefilledFromCv}
          error={ugError}
          onChange={(nextUg) => {
            const isEmpty =
              !nextUg.college.trim() &&
              !nextUg.branch &&
              nextUg.start_year === null &&
              nextUg.end_year === null &&
              !nextUg.ongoing;
            onChange({
              ...value,
              ug: isEmpty ? null : nextUg,
            });
          }}
        />
      </div>

      {/* PG Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Postgraduate (PG)</p>
            <p className="text-xs text-[var(--text-muted)]">
              Did you do or are you doing a PG?
            </p>
          </div>
          <div
            role="group"
            aria-label="Did you do or are you doing a PG?"
            className="inline-flex rounded-xl bg-[var(--surface-muted)] p-1 border border-[var(--border)]"
          >
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...value,
                  has_pg: false,
                  pg: null,
                })
              }
              className={`px-3.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                !value.has_pg
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                  : "text-[var(--text-muted)]"
              }`}
            >
              No
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...value,
                  has_pg: true,
                  pg: value.pg || emptyEntry("M.Tech"),
                })
              }
              className={`px-3.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                value.has_pg
                  ? "liquid-glass-pill font-semibold text-[var(--text)] border border-white/90 dark:border-white/25"
                  : "text-[var(--text-muted)]"
              }`}
            >
              Yes
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {value.has_pg ? (
            <motion.div
              key="pg-fields"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden pt-2 border-t border-[var(--border)]"
            >
              <EducationCardFields
                title="Postgraduate Details"
                entry={pgEntry}
                courses={PG_COURSES}
                prefilled={prefilledFromCv}
                error={pgError}
                onChange={(nextPg) =>
                  onChange({
                    ...value,
                    has_pg: true,
                    pg: nextPg,
                  })
                }
              />
            </motion.div>
          ) : (
            <p className="text-xs text-[var(--text-muted)] italic">
              No postgraduate degree added. Toggle &ldquo;Yes&rdquo; if applicable.
            </p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
