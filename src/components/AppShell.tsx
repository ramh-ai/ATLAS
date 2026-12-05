"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CalendarPlus,
  CalendarDays,
  FileText,
  ClipboardCheck,
  QrCode,
  ShieldCheck,
  Mail,
  BookOpen,
  Bookmark,
  LogOut,
  Bell,
  Menu,
  X,
  UserCheck,
  Award,
  CircleDollarSign,
  BarChart3,
  Compass,
} from "lucide-react";
import { useLanguage } from "./LanguageProvider";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { TRANSLATIONS } from "@/lib/i18n";

export interface ShellUser {
  id: string;
  email: string;
  name: string;
  affiliation: string;
  globalRole: string;
  isVolunteer?: boolean;
  committeeMemberships?: Array<{
    id: string;
    eventId: string;
    role: string;
    event: { id: string; slug: string; title: string };
  }>;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
  eventId: string | null;
  sessionId: string | null;
}

const ROLE_BADGE_LABELS: Record<string, string> = {
  A1: "Participant / Étudiant (A1)",
  A2: "Organisateur / Enseignant (A2)",
  A3: "Personnel ATS (A3)",
  N1: "Chef de département (N1)",
  N2: "Doyen (N2 - Validation)",
  N3: "Rectorat (N3 - Validation finale)",
  N4: "Directeur de labo (N4)",
  EXTERNAL: "Externe",
};

export function AppShell({
  user,
  title,
  subtitle,
  children,
}: {
  user: ShellUser;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang } = useLanguage();
  const t = TRANSLATIONS[lang];
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      try {
        const response = await fetch("/api/notifications");
        if (!response.ok) return;
        const data = await response.json();
        if (active) {
          setNotifications(data.notifications || []);
          setUnreadCount(data.unreadCount || 0);
        }
      } catch {
        // Keep the last known notifications when polling fails temporarily.
      }
    };
    void loadNotifications();
    const intervalId = window.setInterval(loadNotifications, 15_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function markAllRead() {
    const response = await fetch("/api/notifications", { method: "PATCH", body: JSON.stringify({}) });
    if (!response.ok) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, readAt: new Date().toISOString() })));
    setUnreadCount(0);
  }

  async function markNotificationRead(id: string) {
    const response = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!response.ok) return;
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, readAt: new Date().toISOString() } : n));
    setUnreadCount((count) => Math.max(0, count - (notifications.find((n) => n.id === id && !n.readAt) ? 1 : 0)));
  }

  const canManageEvents = ["A2", "N4", "N2", "N3", "A3", "N1"].includes(user.globalRole);
  const canCreate = ["A2", "N1", "N4", "N2", "N3"].includes(user.globalRole);
  const canScan = ["A3", "A2", "N4"].includes(user.globalRole) || Boolean(user.isVolunteer);
  const isCommitteeMember = (user.committeeMemberships?.length ?? 0) > 0;

  const navItems = [
    { href: "/dashboard", label: t.nav.dashboard, icon: LayoutDashboard, show: true },
    { href: "/explore", label: t.nav.explore, icon: Compass, show: true },
    { href: "/analytics/financial", label: t.nav.financial, icon: CircleDollarSign, show: ["A2","N1","N2","N3","N4"].includes(user.globalRole) },
    { href: "/analytics/attendance", label: t.nav.attendance, icon: BarChart3, show: ["A2","N1","N2","N3","N4"].includes(user.globalRole) },
    { href: "/agenda", label: t.nav.agenda, icon: CalendarDays, show: true },
    { href: "/admin/events", label: t.nav.events, icon: CalendarDays, show: canManageEvents },
    { href: "/admin/events/new", label: t.nav.newEvent, icon: CalendarPlus, show: canCreate },
    { href: "/submissions", label: t.nav.submissions, icon: FileText, show: true },
    { href: "/interests", label: t.nav.interests, icon: Bookmark, show: true },
    {
      href: "/reviews",
      label: t.nav.reviews,
      icon: ClipboardCheck,
      show: isCommitteeMember || ["A2", "N4", "EXTERNAL"].includes(user.globalRole),
    },
    { href: "/registrations", label: t.nav.registrations, icon: UserCheck, show: true },
    { href: "/ats/scan", label: t.nav.atsScan, icon: QrCode, show: canScan },
    { href: "/documents", label: t.nav.documents, icon: Award, show: true },
    { href: "/verify", label: t.nav.verify, icon: ShieldCheck, show: true },
    { href: "/dev/emails", label: t.nav.emails, icon: Mail, show: true },
    { href: "/api/docs", label: t.nav.swagger, icon: BookOpen, show: true },
  ].filter((item) => item.show);

  return (
    <div className="min-h-screen flex bg-white text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-72 lg:shrink-0 lg:self-start lg:flex-col bg-white text-slate-900 border-e border-slate-200">
        <div className="h-1.5 w-full flex shrink-0">
          <div className="flex-1 bg-[#00843D]" />
          <div className="flex-1 bg-white" />
          <div className="flex-1 bg-[#C8252C]" />
        </div>
        <div className="shrink-0 p-4 border-b border-slate-200">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/logo-ubma-wide.png"
              alt="Logo Université Badji Mokhtar Annaba"
              className="h-12 w-auto max-w-[190px] object-contain shrink-0"
            />
            <div className="min-w-0">
              <span className="text-[11px] font-bold tracking-wider uppercase text-[#C8252C] block truncate">
                {t.brandSub}
              </span>
              <p className="text-base font-extrabold text-[#00843D] leading-tight">
                {t.brandTitle}
              </p>
            </div>
          </Link>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto p-3 space-y-1" aria-label="Navigation principale">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#00843D] text-white shadow-sm"
                    : "text-slate-700 hover:bg-[#EBF7F0] hover:text-[#00662F]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 p-4 border-t border-slate-200 bg-[#FAFAFA]">
          <p className="text-sm font-semibold text-slate-900 truncate">{user.name}</p>
          <p className="text-xs text-slate-600 truncate">{user.affiliation}</p>
          <span className="inline-block mt-2 px-2 py-0.5 text-[11px] font-semibold rounded bg-[#FDF2F2] text-[#C8252C] border border-[#C8252C]/30">
            {ROLE_BADGE_LABELS[user.globalRole] || user.globalRole}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-[#C8252C] hover:bg-[#A31B21] text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.logout}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative h-dvh min-h-0 w-72 max-w-[85vw] shrink-0 bg-white text-slate-900 flex flex-col z-10 border-e border-slate-200">
            <div className="h-1.5 w-full flex shrink-0">
              <div className="flex-1 bg-[#00843D]" />
              <div className="flex-1 bg-white" />
              <div className="flex-1 bg-[#C8252C]" />
            </div>
            <div className="shrink-0 p-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <img src="/logo-ubma-wide.png" alt="Logo UBMA" className="h-10 w-auto max-w-[150px] object-contain" />
                <span className="font-extrabold text-[#00843D]">PUI – R6</span>
              </div>
              <button
                type="button"
                aria-label="Fermer le menu"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="min-h-0 flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active ? "bg-[#00843D] text-white" : "text-slate-700 hover:bg-[#EBF7F0]"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="shrink-0 p-4 border-t border-slate-200">
              <p className="text-sm font-semibold text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-600">{ROLE_BADGE_LABELS[user.globalRole] || user.globalRole}</p>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-[#C8252C] text-white"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t.logout}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#FAFAFA]">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Ouvrir le menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">{title}</h1>
              {subtitle && <p className="text-xs sm:text-sm text-slate-600 truncate">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSwitcher />

            <Link
              href="/events/ciisd-2026"
              className="hidden md:inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#EBF7F0] text-[#00662F] border border-[#00843D]/30 hover:bg-[#00843D] hover:text-white transition-colors"
            >
              {t.publicConfBtn}
            </Link>

            <div className="relative">
              <button
                type="button"
                aria-label={t.notifications}
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#C8252C] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute end-0 mt-2 w-80 max-w-[90vw] bg-white rounded-xl shadow-lg border border-slate-200 z-50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-700">{t.notifications}</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs font-semibold text-[#00843D] hover:underline cursor-pointer"
                      >
                        {t.markAllRead}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">{t.noNotifications}</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3 text-xs ${n.readAt ? "bg-white" : "bg-[#EBF7F0]/60"}`}
                        >
                          <p className="font-semibold text-slate-900">{n.title}</p>
                          <p className="text-slate-600 mt-0.5">{n.message}</p>
                          <time className="mt-1 block text-[10px] text-slate-500" dateTime={n.createdAt}>
                            {new Date(n.createdAt).toLocaleString(lang)}
                          </time>
                          {n.link && (
                            <Link
                              href={n.link}
                              onClick={() => {
                                void markNotificationRead(n.id);
                                setNotifOpen(false);
                              }}
                              className="inline-block mt-1 text-[#00843D] font-semibold hover:underline"
                            >
                              {n.sessionId ? "Voir la session →" : "Voir la manifestation →"}
                            </Link>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
