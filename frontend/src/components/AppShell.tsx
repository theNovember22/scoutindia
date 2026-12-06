"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Bell,
  Bug,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Kanban,
  LayoutDashboard,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  GlassButton,
  GlassModal,
  GlassTextarea,
  LIQUID_SPRING,
  TestModePill,
  pageTransitionVariants,
  reducedPageVariants,
} from "@/components/glass";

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
  const reduced = useReducedMotion();
  const { clerkEnabled, authUser, profile, health, dark, toggleDark, toast, notify, outreach } =
    useWorkspace();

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
  const isErrorToast = Boolean(
    toast && /fail|error|invalid|block|unable/i.test(toast)
  );

  return (
    <div className="min-h-screen flex text-[var(--text)]">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden md:flex flex-col justify-between sticky top-0 h-screen p-3 shrink-0 z-30 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          collapsed ? "w-[84px]" : "w-[248px]"
        }`}
      >
        <div
          className={`liquid-glass rounded-3xl h-full flex flex-col justify-between ${
            collapsed ? "p-2.5" : "p-3"
          }`}
        >
          <div className="space-y-4">
            {/* Logo + Collapse Chevron */}
            <div
              className={`flex items-center pt-1 ${
                collapsed ? "flex-col gap-2" : "justify-between gap-2 px-1"
              }`}
            >
              <Link
                href="/dashboard"
                className={`flex items-center overflow-hidden ${collapsed ? "justify-center" : "gap-2.5"}`}
              >
                <div className="brand-logo-badge w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm shrink-0">
                  S
                </div>
                {!collapsed && (
                  <div className="truncate">
                    <span className="font-semibold text-sm tracking-tight block leading-none">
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
                className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
              >
                {collapsed ? (
                  <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                ) : (
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                )}
              </button>
            </div>

            {!collapsed && (
              <div className="px-0.5">
                <TestModePill label="Test mode active" className="w-full justify-center" />
              </div>
            )}

            {/* Nav Links with gliding layoutId pill */}
            <nav className="space-y-1" aria-label="Primary navigation">
              {NAV_ITEMS.map(({ id, href, label, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={id}
                    id={`sidebar-nav-${id}`}
                    href={href}
                    title={collapsed ? label : undefined}
                    className={`relative flex items-center rounded-2xl text-xs font-medium transition-all duration-150 ${
                      collapsed ? "justify-center w-10 h-10 mx-auto px-0" : "gap-3 px-3 py-2.5"
                    } ${
                      active
                        ? "text-[var(--text)] font-semibold"
                        : "text-[var(--text-muted)] hover:bg-white/50 dark:hover:bg-white/10 hover:text-[var(--text)] hover:shadow-xs"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={reduced ? { duration: 0 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="liquid-glass-pill absolute inset-0 rounded-2xl border border-white/90 dark:border-white/25"
                      />
                    )}
                    <Icon className="relative z-10 w-4 h-4 shrink-0" strokeWidth={1.5} />
                    {!collapsed && <span className="relative z-10">{label}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Bottom Sidebar Controls */}
          <div className="pt-3 border-t border-[var(--border)] space-y-2">
            {clerkEnabled && !authUser.isSignedIn ? (
              <button
                type="button"
                onClick={() => authUser.openSignIn()}
                className={`w-full flex items-center rounded-2xl hover:bg-[var(--accent-soft)] transition text-left cursor-pointer ${
                  collapsed ? "justify-center p-1" : "gap-2.5 p-2"
                }`}
              >
                <div className="btn-mono-primary w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0">
                  ?
                </div>
                {!collapsed && (
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">Sign in</p>
                    <p className="text-[11px] text-[var(--text-muted)]">Sync your account</p>
                  </div>
                )}
              </button>
            ) : (
              <Link
                href="/account"
                className={`flex items-center rounded-2xl hover:bg-[var(--accent-soft)] transition ${
                  collapsed ? "justify-center p-1" : "gap-2.5 p-2"
                } ${
                  pathname === "/account" ? "bg-[var(--accent-soft)]" : ""
                }`}
              >
                {authUser.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={authUser.imageUrl}
                    alt={displayName}
                    className="w-8 h-8 rounded-full object-cover shrink-0 grayscale"
                  />
                ) : (
                  <div className="btn-mono-primary w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0">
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
                className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Toggle theme"
              >
                {dark ? (
                  <Sun className="w-4 h-4 text-amber-400" strokeWidth={1.5} />
                ) : (
                  <Moon className="w-4 h-4 text-indigo-600" strokeWidth={1.5} />
                )}
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Notifications"
                  className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer relative"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4" strokeWidth={1.5} />
                  {outreach.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--text)]" />
                  )}
                </button>
                {notifOpen && (
                  <div className="liquid-glass-strong absolute bottom-10 left-0 w-64 p-3.5 rounded-2xl z-50 text-xs space-y-2">
                    <div className="flex items-center justify-between font-semibold">
                      <span>Notifications</span>
                      <button
                        onClick={() => setNotifOpen(false)}
                        aria-label="Close notifications"
                        className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.5} />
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
                className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Report bug"
              >
                <Bug className="w-4 h-4" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => setFeedbackKind("feedback")}
                aria-label="Send feedback"
                className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Send feedback"
              >
                <MessageSquarePlus className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 md:pb-0">
        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-2 z-40 mx-3 mt-2 h-13 px-3.5 rounded-2xl liquid-glass flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="brand-logo-badge w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs">
              S
            </div>
            <span className="font-semibold text-sm tracking-tight">ScoutIndia</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[var(--text-muted)]">
              {totalContacts.toLocaleString()} contacts
            </span>
            <button
              type="button"
              onClick={toggleDark}
              aria-label="Toggle dark mode"
              className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)] text-[var(--text)] cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4" strokeWidth={1.5} /> : <Moon className="w-4 h-4" strokeWidth={1.5} />}
            </button>
            <Link
              href="/account"
              aria-label="Account"
              className="btn-mono-primary w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold"
            >
              {displayName.charAt(0).toUpperCase()}
            </Link>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <motion.div
            key={pathname}
            variants={reduced ? reducedPageVariants : pageTransitionVariants}
            initial="hidden"
            animate="visible"
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Mobile Floating Glass Bottom Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-3 inset-x-3 z-40 liquid-glass-strong rounded-3xl flex items-center justify-around py-1.5 px-2"
      >
        {NAV_ITEMS.slice(0, 5).map(({ id, href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={id}
              href={href}
              className={`relative flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-2xl text-[10px] font-medium transition-colors ${
                active ? "text-[var(--primary-text)]" : "text-[var(--text-muted)]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-nav-pill"
                  transition={reduced ? { duration: 0 } : LIQUID_SPRING}
                  className="btn-mono-primary absolute inset-0 rounded-2xl"
                />
              )}
              <Icon className="relative z-10 w-4 h-4" strokeWidth={1.5} />
              <span className="relative z-10">{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bug / Feedback Modal */}
      <GlassModal
        open={Boolean(feedbackKind)}
        onClose={() => setFeedbackKind(null)}
        maxWidthClass="max-w-md"
        ariaLabel={feedbackKind === "bug" ? "Report a bug" : "Share feedback"}
      >
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold tracking-tight">
              {feedbackKind === "bug" ? "Report a bug" : "Share feedback"}
            </h3>
            <button
              type="button"
              onClick={() => setFeedbackKind(null)}
              aria-label="Close"
              className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)] text-[var(--text-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
          <GlassTextarea
            rows={4}
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder="Tell us what happened or what could be better..."
          />
          <div className="flex justify-end gap-2">
            <GlassButton variant="ghost" size="sm" onClick={() => setFeedbackKind(null)}>
              Cancel
            </GlassButton>
            <GlassButton
              variant="primary"
              size="sm"
              onClick={() => {
                setFeedbackKind(null);
                setFeedbackText("");
                notify("Thanks! Feedback logged locally.");
              }}
            >
              Submit
            </GlassButton>
          </div>
        </div>
      </GlassModal>

      {/* Monochrome Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
            transition={LIQUID_SPRING}
            role="status"
            aria-live="polite"
            className={`fixed bottom-20 md:bottom-5 right-5 z-50 liquid-glass-strong px-4 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
              isErrorToast
                ? "border border-dashed border-[var(--border-strong)]"
                : "border border-solid border-[var(--border-strong)]"
            }`}
          >
            {isErrorToast ? (
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            )}
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
