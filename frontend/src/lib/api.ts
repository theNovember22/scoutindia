import type {
  EmailDraft,
  EmailSendResult,
  HealthStatus,
  MatchItem,
  OutreachItem,
  OutreachStatus,
  PersonDetail,
  Profile,
} from "./types";

export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<HealthStatus>("/api/health"),

  createSampleProfile: () =>
    request<Profile>("/api/profile/sample", { method: "POST" }),

  uploadCv: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<Profile>("/api/profile/upload", { method: "POST", body: fd });
  },

  createManualProfile: (payload: {
    name: string;
    email?: string;
    headline?: string;
    education: Profile["education"];
    past_companies: string[];
    skills: string[];
    interests: string[];
  }) =>
    request<Profile>("/api/profile", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getProfile: (id: string) => request<Profile>(`/api/profile/${id}`),

  updateProfile: (
    id: string,
    payload: Partial<
      Pick<Profile, "name" | "email" | "headline" | "education" | "past_companies" | "skills" | "interests">
    >
  ) =>
    request<Profile>(`/api/profile/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getMatches: (
    profileId: string,
    filters?: {
      sector?: string;
      hq_city?: string;
      stage?: string;
      include_synthetic?: boolean;
      limit?: number;
    }
  ) => {
    const params = new URLSearchParams({ profile_id: profileId });
    if (filters?.sector && !filters.sector.startsWith("All")) params.set("sector", filters.sector);
    if (filters?.hq_city && !filters.hq_city.startsWith("All")) params.set("hq_city", filters.hq_city);
    if (filters?.stage && !filters.stage.startsWith("All")) params.set("stage", filters.stage);
    if (filters?.include_synthetic !== undefined) {
      params.set("include_synthetic", String(filters.include_synthetic));
    }
    if (filters?.limit) params.set("limit", String(filters.limit));
    return request<MatchItem[]>(`/api/matches?${params.toString()}`);
  },

  getMatchesStateless: (
    profile: Pick<
      Profile,
      "name" | "email" | "headline" | "education" | "past_companies" | "skills" | "interests" | "target_roles"
    >,
    filters?: {
      sector?: string;
      hq_city?: string;
      stage?: string;
      include_synthetic?: boolean;
      limit?: number;
    }
  ) => {
    const params = new URLSearchParams();
    if (filters?.sector && !filters.sector.startsWith("All")) params.set("sector", filters.sector);
    if (filters?.hq_city && !filters.hq_city.startsWith("All")) params.set("hq_city", filters.hq_city);
    if (filters?.stage && !filters.stage.startsWith("All")) params.set("stage", filters.stage);
    if (filters?.include_synthetic !== undefined) {
      params.set("include_synthetic", String(filters.include_synthetic));
    }
    if (filters?.limit) params.set("limit", String(filters.limit));
    const qs = params.toString();
    return request<MatchItem[]>(`/api/matches${qs ? `?${qs}` : ""}`, {
      method: "POST",
      body: JSON.stringify(profile),
    });
  },

  getPerson: (personId: string) =>
    request<PersonDetail>(`/api/people/${personId}`),

  draftEmail: (payload: {
    profile_id: string;
    person_id: string;
    tone: "warm" | "concise" | "technical";
    length: "short" | "medium";
  }) =>
    request<EmailDraft>("/api/emails/draft", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  sendTestEmail: (payload: {
    profile_id: string;
    person_id: string;
    to_email: string;
    subject: string;
    body: string;
  }) =>
    request<EmailSendResult>("/api/emails/send", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listOutreach: (profileId: string) =>
    request<OutreachItem[]>(`/api/outreach?profile_id=${encodeURIComponent(profileId)}`),

  createOutreach: (payload: {
    profile_id: string;
    person_id: string;
    status?: OutreachStatus;
    subject?: string;
    body?: string;
    notes?: string;
  }) =>
    request<OutreachItem>("/api/outreach", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateOutreach: (
    outreachId: string,
    payload: { status?: OutreachStatus; notes?: string; subject?: string; body?: string }
  ) =>
    request<OutreachItem>(`/api/outreach/${outreachId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
