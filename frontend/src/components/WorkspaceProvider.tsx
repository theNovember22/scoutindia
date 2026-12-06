"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import { ClerkAuthBridge, type ClerkUserState } from "@/components/ClerkAuthBridge";
import type {
  HealthStatus,
  MatchItem,
  MeetingItem,
  OutreachItem,
  Profile,
  TestAddress,
  UserSettings,
} from "@/lib/types";

interface WorkspaceContextValue {
  clerkEnabled: boolean;
  authUser: ClerkUserState;
  profile: Profile | null;
  setProfile: (p: Profile | null) => void;
  verifiedEmails: TestAddress[];
  refreshVerifiedEmails: (prof?: Profile) => Promise<void>;
  settings: UserSettings | null;
  setSettings: (s: UserSettings | null) => void;
  matches: MatchItem[];
  setMatches: (m: MatchItem[]) => void;
  matchesLoading: boolean;
  matchesError: string | null;
  outreach: OutreachItem[];
  setOutreach: (o: OutreachItem[]) => void;
  meetings: MeetingItem[];
  setMeetings: (m: MeetingItem[]) => void;
  health: HealthStatus | null;
  dark: boolean;
  toggleDark: () => void;
  toast: string | null;
  notify: (msg: string) => void;
  refreshMatches: (prof?: Profile) => Promise<void>;
  refreshOutreach: (prof?: Profile) => Promise<void>;
  refreshMeetings: (prof?: Profile) => Promise<void>;
  loadSampleProfile: () => Promise<Profile>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const PROFILE_STORAGE_KEY = "scoutindia_profile_v2";

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const [authUser, setAuthUser] = useState<ClerkUserState>({
    isLoaded: !clerkEnabled,
    isSignedIn: !clerkEnabled,
    email: null,
    fullName: null,
    imageUrl: null,
    openSignIn: () => {},
    signOut: async () => {},
  });

  const [profile, setProfileState] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [outreach, setOutreach] = useState<OutreachItem[]>([]);
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [verifiedEmails, setVerifiedEmails] = useState<TestAddress[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [dark, setDark] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const setProfile = useCallback((p: Profile | null) => {
    setProfileState(p);
    if (typeof window !== "undefined") {
      if (p) {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(p));
      } else {
        localStorage.removeItem(PROFILE_STORAGE_KEY);
      }
    }
  }, []);

  useEffect(() => {
    const savedTheme = localStorage.getItem("scoutindia_theme");
    if (savedTheme === "dark") setDark(true);
    const savedProf = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (savedProf) {
      try {
        setProfileState(JSON.parse(savedProf));
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("scoutindia_theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
  }, []);

  const refreshMatches = useCallback(
    async (profArg?: Profile) => {
      const target = profArg || profile;
      if (!target) return;
      setMatchesLoading(true);
      setMatchesError(null);
      try {
        const m = await api.getMatchesStateless(target, { limit: 200 });
        setMatches(m);
      } catch (e) {
        setMatchesError(e instanceof Error ? e.message : "Failed to load matches");
      } finally {
        setMatchesLoading(false);
      }
    },
    [profile]
  );

  const refreshOutreach = useCallback(
    async (profArg?: Profile) => {
      const target = profArg || profile;
      if (!target) return;
      try {
        const o = await api.listOutreach(target.id);
        setOutreach(o);
      } catch {
        // Keep existing outreach if serverless rotated
      }
    },
    [profile]
  );

  const refreshMeetings = useCallback(
    async (profArg?: Profile) => {
      const target = profArg || profile;
      if (!target) return;
      try {
        const m = await api.listMeetings(target.id);
        setMeetings(m);
      } catch {
        // Keep existing
      }
    },
    [profile]
  );

  const handleAuthChange = useCallback((next: ClerkUserState) => {
    setAuthUser(next);
  }, []);

  // Sync Clerk user identity into active profile when signed in
  useEffect(() => {
    if (!authUser.isSignedIn || !profile) return;
    const needsName = authUser.fullName && (!profile.name || profile.name === "Candidate");
    const needsEmail = authUser.email && !profile.email;
    if (needsName || needsEmail) {
      setProfile({
        ...profile,
        name: needsName && authUser.fullName ? authUser.fullName : profile.name,
        email: needsEmail && authUser.email ? authUser.email : profile.email,
      });
    }
  }, [authUser.isSignedIn, authUser.fullName, authUser.email, profile, setProfile]);

  const refreshVerifiedEmails = useCallback(
    async (profArg?: Profile) => {
      const target = profArg || profile;
      if (!target) return;
      try {
        const list = await api.listTestAddresses(target.id);
        setVerifiedEmails(list);
      } catch {
        // ignore
      }
    },
    [profile]
  );

  useEffect(() => {
    if (!profile) return;
    refreshMatches(profile);
    refreshOutreach(profile);
    refreshMeetings(profile);
    refreshVerifiedEmails(profile);
    api.getSettings(profile.id).then(setSettings).catch(() => {});
  }, [profile, refreshMatches, refreshOutreach, refreshMeetings, refreshVerifiedEmails]);

  const loadSampleProfile = useCallback(async () => {
    const prof = await api.createSampleProfile();
    setProfile(prof);
    notify("Loaded sample profile (Aarav Sharma · IIT Madras)");
    return prof;
  }, [setProfile, notify]);

  return (
    <WorkspaceContext.Provider
      value={{
        clerkEnabled,
        authUser,
        profile,
        setProfile,
        verifiedEmails,
        refreshVerifiedEmails,
        settings,
        setSettings,
        matches,
        setMatches,
        matchesLoading,
        matchesError,
        outreach,
        setOutreach,
        meetings,
        setMeetings,
        health,
        dark,
        toggleDark: () => setDark((d) => !d),
        toast,
        notify,
        refreshMatches,
        refreshOutreach,
        refreshMeetings,
        loadSampleProfile,
      }}
    >
      {clerkEnabled && <ClerkAuthBridge onChange={handleAuthChange} />}
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
