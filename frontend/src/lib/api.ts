import type {
  BatchResponse,
  DashboardStats,
  EmailDraft,
  EmailSendResult,
  HealthStatus,
  MatchItem,
  MeetingItem,
  MessageThread,
  OutreachItem,
  OutreachStatus,
  PersonDetail,
  Profile,
  TestAddress,
  UserSettings,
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
      limit?: number;
    }
  ) => {
    const params = new URLSearchParams({ profile_id: profileId });
    if (filters?.sector && !filters.sector.startsWith("All")) params.set("sector", filters.sector);
    if (filters?.hq_city && !filters.hq_city.startsWith("All")) params.set("hq_city", filters.hq_city);
    if (filters?.stage && !filters.stage.startsWith("All")) params.set("stage", filters.stage);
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
      limit?: number;
    }
  ) => {
    const params = new URLSearchParams();
    if (filters?.sector && !filters.sector.startsWith("All")) params.set("sector", filters.sector);
    if (filters?.hq_city && !filters.hq_city.startsWith("All")) params.set("hq_city", filters.hq_city);
    if (filters?.stage && !filters.stage.startsWith("All")) params.set("stage", filters.stage);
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
    profile?: Omit<Profile, "id" | "created_at" | "updated_at">;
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
    profile_email?: string | null;
    sender_name?: string | null;
  }) =>
    request<EmailSendResult>("/api/emails/send", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listTestAddresses: (profileId: string) =>
    request<TestAddress[]>(`/api/test-addresses?profile_id=${encodeURIComponent(profileId)}`),

  addTestAddress: (profileId: string, email: string) =>
    request<TestAddress>("/api/test-addresses", {
      method: "POST",
      body: JSON.stringify({ profile_id: profileId, email }),
    }),

  verifyEmailStart: (payload: {
    profile_id: string;
    email: string;
    website_url?: string;
    pow_ts: string;
    pow_nonce: string;
  }) =>
    request<TestAddress>("/api/email/verify/start", {
      method: "POST",
      body: JSON.stringify({ website_url: "", ...payload }),
    }),

  verifyEmailConfirm: (payload: { profile_id: string; email: string; code: string }) =>
    request<TestAddress>("/api/email/verify/confirm", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  confirmTestAddress: (profileId: string, email: string, code: string) =>
    request<TestAddress>("/api/test-addresses/confirm", {
      method: "POST",
      body: JSON.stringify({ profile_id: profileId, email, code }),
    }),

  deleteTestAddress: (id: string) =>
    request<{ deleted: boolean }>(`/api/test-addresses/${id}`, { method: "DELETE" }),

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
    payload: {
      status?: OutreachStatus;
      notes?: string;
      subject?: string;
      body?: string;
      followup_date?: string | null;
    }
  ) =>
    request<OutreachItem>(`/api/outreach/${outreachId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getDashboardStats: (profileId: string) =>
    request<DashboardStats>(`/api/dashboard/stats?profile_id=${encodeURIComponent(profileId)}`),

  getSettings: (profileId: string) =>
    request<UserSettings>(`/api/settings?profile_id=${encodeURIComponent(profileId)}`),

  updateSettings: (
    profileId: string,
    payload: Omit<UserSettings, "profile_id" | "updated_at">
  ) =>
    request<UserSettings>(`/api/settings?profile_id=${encodeURIComponent(profileId)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  generateBatch: (payload: { profile_id: string; size?: number; person_ids?: string[] }) =>
    request<BatchResponse>("/api/batch/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listMessages: (profileId: string) =>
    request<MessageThread[]>(`/api/messages?profile_id=${encodeURIComponent(profileId)}`),

  listMeetings: (profileId: string) =>
    request<MeetingItem[]>(`/api/meetings?profile_id=${encodeURIComponent(profileId)}`),

  createMeeting: (payload: {
    profile_id: string;
    person_id: string;
    date: string;
    time: string;
    meeting_link?: string;
    notes?: string;
  }) =>
    request<MeetingItem>("/api/meetings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateMeeting: (
    id: string,
    payload: Partial<Pick<MeetingItem, "date" | "time" | "meeting_link" | "notes">>
  ) =>
    request<MeetingItem>(`/api/meetings/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteMeeting: (id: string) =>
    request<{ deleted: boolean }>(`/api/meetings/${id}`, { method: "DELETE" }),

  exportData: (profileId: string) =>
    request<Record<string, unknown>>(`/api/export?profile_id=${encodeURIComponent(profileId)}`),

  deleteMe: (profileId: string) =>
    request<{ deleted: boolean }>(`/api/me?profile_id=${encodeURIComponent(profileId)}`, {
      method: "DELETE",
    }),
};
