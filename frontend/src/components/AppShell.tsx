"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Bug,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Kanban,
  LayoutDashboard,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";

const NAV_ITEMS = [
  { id: "dashboard", href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "people", href: "/people", label: "People", icon: Users },
  { id: "pipeline", href: "/pipeline", label: "Pipeline", icon: Kanban },
  { id: "messages", href: "/messages", label: "Messages", icon: MessageSquare },
  { id: "meetings", href: "/meetings", label: "Meetings", icon: Calendar },
  { id: "profile", href: "/profile", label: "Profile", icon: UserCheck },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { clerkEnabled, authUser, profile, health, dark, toggleDark, toast, notify, outreach } = useWorkspace();

  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [feedbackKind, setFeedbackKind] = useState<"bug" | "feedback" | null>(null);
  const [feedbackText, setFeedbackText] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem("scoutindia_sidebar_collapsed");
    if (saved === "true") setCollapsed(true);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem("scoutindia_sidebar_collapsed", String(next));
      return next;
    });
  };

  // Keyboard shortcuts: / to search, g then p for People, g then d for Dashboard
  useEffect(() => {
    let gPressed = false;
    let gTimer: ReturnType<typeof setTimeout> | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;

      if (e.key === "/") {
        e.preventDefault();
        const searchEl = document.getElementById("people-search-input");
        if (searchEl) {
          searchEl.focus();
        } else {
          router.push("/people");
        }
        return;
      }

      if (e.key.toLowerCase() === "g") {
        gPressed = true;
        if (gTimer) clearTimeout(gTimer);
        gTimer = setTimeout(() => {
          gPressed = false;
        }, 800);
        return;
      }

      if (gPressed) {
        if (e.key.toLowerCase() === "p") {
          e.preventDefault();
          router.push("/people");
        } else if (e.key.toLowerCase() === "d") {
          e.preventDefault();
          router.push("/dashboard");
        }
        gPressed = false;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  const displayName = (
    (authUser.isSignedIn ? authUser.fullName : null) ||
    profile?.name ||
    "Guest User"
  ).replace(/[\s\-–—]+$/, "");
  const totalContacts = health?.people_count ?? 1158;

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden md:flex flex-col justify-between sticky top-0 h-screen border-r border-[var(--border)] bg-[var(--surface)] transition-all duration-200 shrink-0 ${
          collapsed ? "w-[72px]" : "w-60"
        }`}
      >
        <div className="p-3 space-y-4">
          {/* Logo + Collapse Chevron */}
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center font-bold text-sm shrink-0">
                S
              </div>
              {!collapsed && (
                <div className="truncate">
                  <span className="font-semibold text-sm block leading-none">
                    ScoutIndia
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {totalContacts.toLocaleString()} contacts
                  </span>
                </div>
              )}
            </Link>
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] text-[var(--text-muted)] cursor-pointer"
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>

          {!collapsed && (
            <div className="mx-1 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Test mode active</span>
            </div>
          )}

          {/* Nav Links */}
          <nav className="space-y-1" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ id, href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={id}
                  id={`sidebar-nav-${id}`}
                  href={href}
                  title={collapsed ? label : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>{label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Controls */}
        <div className="p-3 border-t border-[var(--border)] space-y-2">
          {clerkEnabled && !authUser.isSignedIn ? (
            <button
              type="button"
              onClick={() => authUser.openSignIn()}
              className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[var(--surface-muted)] transition text-left cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center text-xs font-semibold shrink-0">
                ?
              </div>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">Sign in / Register</p>
                  <p className="text-[11px] text-[var(--text-muted)]">Sync your account</p>
                </div>
              )}
            </button>
          ) : (
            <Link
              href="/account"
              className={`flex items-center gap-2.5 p-2 rounded-xl hover:bg-[var(--surface-muted)] transition ${
                pathname === "/account" ? "bg-[var(--surface-muted)]" : ""
              }`}
            >
              {authUser.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={authUser.imageUrl}
                  alt={displayName}
                  className="w-7 h-7 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center text-xs font-semibold shrink-0">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">{displayName}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {authUser.email || "My account"}
                  </p>
                </div>
              )}
            </Link>
          )}

          <div className={`flex items-center ${collapsed ? "flex-col gap-1" : "justify-between px-1"}`}>
            <button
              type="button"
              onClick={toggleDark}
              aria-label="Toggle dark mode"
              className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] text-[var(--text-muted)] cursor-pointer"
              title="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] text-[var(--text-muted)] cursor-pointer relative"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {outreach.length > 0 && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute bottom-10 left-0 w-64 p-3 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-xl z-50 text-xs space-y-2">
                  <div className="flex items-center justify-between font-semibold">
                    <span>Notifications</span>
                    <button onClick={() => setNotifOpen(false)} className="text-[var(--text-muted)]">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[var(--text-muted)]">
                    {outreach.length === 0
                      ? "No outreach activity yet."
                      : `${outreach.length} contact(s) tracked in your pipeline.`}
                  </p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setFeedbackKind("bug")}
              aria-label="Report a bug"
              className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] text-[var(--text-muted)] cursor-pointer"
              title="Report bug"
            >
              <Bug className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setFeedbackKind("feedback")}
              aria-label="Send feedback"
              className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] text-[var(--text-muted)] cursor-pointer"
              title="Send feedback"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-40 h-14 px-4 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center font-bold text-xs">
              S
            </div>
            <span className="font-semibold text-sm">ScoutIndia</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[var(--text-muted)]">
              {totalContacts.toLocaleString()} contacts
            </span>
            <button
              type="button"
              onClick={toggleDark}
              aria-label="Toggle dark mode"
              className="p-1.5 rounded-lg border border-[var(--border)]"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              href="/account"
              className="w-7 h-7 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center text-xs font-semibold"
            >
              {displayName.charAt(0).toUpperCase()}
            </Link>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--surface)] border-t border-[var(--border)] flex items-center justify-around py-1.5"
      >
        {NAV_ITEMS.slice(0, 5).map(({ id, href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={id}
              href={href}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bug / Feedback Modal */}
      <AnimatePresence>
        {feedbackKind && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
            <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold capitalize">
                  {feedbackKind === "bug" ? "Report a bug" : "Share feedback"}
                </h3>
                <button onClick={() => setFeedbackKind(null)}>
                  <X className="w-4 h-4 text-[var(--text-muted)]" />
                </button>
              </div>
              <textarea
                rows={4}
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Tell us what happened or what could be better..."
                className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFeedbackKind(null)}
                  className="px-3 py-1.5 rounded-lg text-xs text-[var(--text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeedbackKind(null);
                    setFeedbackText("");
                    notify("Thanks! Feedback logged locally.");
                  }}
                  className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)]"
                >
                  Submit
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-16 md:bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[var(--text)] text-[var(--surface)] text-xs font-medium shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
