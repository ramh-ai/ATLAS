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
  LogOut,
  Bell,
  Menu,
  X,
  UserCheck,
  Award,
} from "lucide-react";

export interface ShellUser {
  id: string;
  email: string;
  name: string;
  affiliation: string;
  globalRole: string;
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
}

const ROLE_BADGE_LABELS: Record<string, string> = {
  A1: "Participant / Étudiant (A1)",
  A2: "Organisateur / Enseignant (A2)",
  A3: "Personnel ATS (A3)",
  N1: "Département (N1 - Lecture)",
  N2: "Doyen (N2 - 1ère validation)",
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : { notifications: [] }))
      .then((d) => setNotifications(d.notifications || []))
      .catch(() => {});
  }, [pathname]);

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function markAllRead() {
    await fetch("/api/notifications", { method: "PATCH", body: JSON.stringify({}) });
    setNotifications((prev) => prev.map((n) => ({ ...n, readAt: new Date().toISOString() })));
  }

  const canManageEvents = ["A2", "N4", "N2", "N3", "A3", "N1"].includes(user.globalRole);
  const canCreate = ["A2", "N4", "N2", "N3"].includes(user.globalRole);
  const canScan = ["A3", "A2", "N4"].includes(user.globalRole);
  const isCommitteeMember = (user.committeeMemberships?.length ?? 0) > 0;

  const navItems = [
    { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard, show: true },
    { href: "/admin/events", label: "Manifestations", icon: CalendarDays, show: canManageEvents },
    { href: "/admin/events/new", label: "Nouvelle proposition", icon: CalendarPlus, show: canCreate },
    { href: "/submissions", label: "Mes soumissions", icon: FileText, show: true },
    {
      href: "/reviews",
      label: "Espace évaluateur / comité",
      icon: ClipboardCheck,
      show: isCommitteeMember || ["A2", "N4", "EXTERNAL"].includes(user.globalRole),
    },
    { href: "/registrations", label: "Inscriptions & paiements", icon: UserCheck, show: true },
    { href: "/ats/scan", label: "Scan badges ATS", icon: QrCode, show: canScan },
    { href: "/documents", label: "Documents & attestations", icon: Award, show: true },
    { href: "/verify", label: "Vérifier un QR", icon: ShieldCheck, show: true },
    { href: "/dev/emails", label: "Boîte e-mails (MailHog)", icon: Mail, show: true },
    { href: "/api/docs", label: "API Swagger / OpenAPI", icon: BookOpen, show: true },
  ].filter((item) => item.show);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="p-5 border-b border-slate-800">
          <Link href="/" className="block">
            <span className="text-xs font-bold tracking-wider uppercase text-blue-400">
              Université • PUI – R6
            </span>
            <p className="text-lg font-bold text-white mt-0.5">Manifestations Scientifiques</p>
          </Link>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Navigation principale">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-blue-700 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 bg-slate-950/60">
          <p className="text-sm font-semibold text-white truncate">{user.name}</p>
          <p className="text-xs text-slate-400 truncate">{user.affiliation}</p>
          <span className="inline-block mt-2 px-2 py-0.5 text-[11px] font-semibold rounded bg-blue-900/70 text-blue-200 border border-blue-700">
            {ROLE_BADGE_LABELS[user.globalRole] || user.globalRole}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 text-slate-100 flex flex-col z-10">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-bold text-white">PUI – R6</span>
              <button
                type="button"
                aria-label="Fermer le menu"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active ? "bg-blue-700 text-white" : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <p className="text-sm font-semibold text-white">{user.name}</p>
              <p className="text-xs text-slate-400">{ROLE_BADGE_LABELS[user.globalRole] || user.globalRole}</p>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 text-slate-200"
              >
                <LogOut className="w-3.5 h-3.5" />
                Déconnexion
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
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
            <Link
              href="/events/ciisd-2026"
              className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100"
            >
              Page publique CIISD 2026
            </Link>

            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-xl shadow-lg border border-slate-200 z-50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-700">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Tout marquer lu
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">Aucune notification.</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3 text-xs ${n.readAt ? "bg-white" : "bg-blue-50/60"}`}
                        >
                          <p className="font-semibold text-slate-900">{n.title}</p>
                          <p className="text-slate-600 mt-0.5">{n.message}</p>
                          {n.link && (
                            <Link
                              href={n.link}
                              onClick={() => setNotifOpen(false)}
                              className="inline-block mt-1 text-blue-700 font-semibold hover:underline"
                            >
                              Ouvrir →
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
