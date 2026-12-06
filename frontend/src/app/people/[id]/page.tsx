"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Building2, ExternalLink, GraduationCap, Mail, MapPin } from "lucide-react";
import { api } from "@/lib/api";
import type { MatchItem, PersonDetail } from "@/lib/types";
import { AppShell } from "@/components/AppShell";
import { EmailComposerModal } from "@/components/EmailComposerModal";
import { useWorkspace } from "@/components/WorkspaceProvider";

export default function PersonDetailPage() {
  const params = useParams<{ id: string }>();
  const personId = params?.id;
  const { profile, matches, refreshOutreach, notify } = useWorkspace();

  const [detail, setDetail] = useState<PersonDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [composerMatch, setComposerMatch] = useState<MatchItem | null>(null);

  useEffect(() => {
    if (!personId) return;
    setLoading(true);
    api
      .getPerson(personId)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [personId]);

  const matchObj: MatchItem | null =
    matches.find((m) => m.person_id === personId) ||
    (detail
      ? {
          person_id: detail.id,
          name: detail.name,
          role: detail.role,
          company: detail.company,
          score: 50,
          reasons: [`${detail.company.sector} startup in ${detail.company.hq_city}`],
          shared_facts: [`Sector: ${detail.company.sector}`],
          email_guess: detail.email_guess,
          email_status: detail.email_status,
          email_confidence: detail.email_confidence,
        }
      : null);

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6">
        <Link
          href="/people"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to People
        </Link>

        {loading ? (
          <div className="h-64 rounded-2xl bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
        ) : !detail ? (
          <div className="p-10 text-center rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
            <p className="text-sm font-medium">Contact not found.</p>
          </div>
        ) : (
          <div className="rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
              <div>
                <h1 className="text-2xl font-semibold">{detail.name}</h1>
                <p className="text-sm text-[var(--text-muted)] mt-0.5">
                  {detail.role} at <strong className="text-[var(--text)]">{detail.company.name}</strong>
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" /> {detail.company.hq_city} · {detail.company.sector} · {detail.company.stage}
                </p>
              </div>
              {profile && matchObj && (
                <button
                  type="button"
                  onClick={() => setComposerMatch(matchObj)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
                >
                  <Mail className="w-4 h-4" /> Write email
                </button>
              )}
            </div>

            {detail.bio && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Background
                </h2>
                <p className="text-sm leading-relaxed">{detail.bio}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-[var(--surface-muted)]/60 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5" /> Education
                </h3>
                {detail.education.length ? (
                  <ul className="text-sm space-y-1">
                    {detail.education.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">Not listed</p>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-[var(--surface-muted)]/60 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" /> Past Companies
                </h3>
                {detail.past_companies.length ? (
                  <ul className="text-sm space-y-1">
                    {detail.past_companies.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">Not listed</p>
                )}
              </div>
            </div>

            {detail.source_urls.length > 0 && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Sources
                </h2>
                <ul className="space-y-1">
                  {detail.source_urls.map((u) => (
                    <li key={u}>
                      <a
                        href={u}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline break-all"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" /> {u}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {profile && (
        <EmailComposerModal
          profileId={profile.id}
          profileEmail={profile.email}
          match={composerMatch}
          onClose={() => setComposerMatch(null)}
          onSent={async (msg) => {
            notify(msg);
            await refreshOutreach(profile);
          }}
        />
      )}
    </AppShell>
  );
}
