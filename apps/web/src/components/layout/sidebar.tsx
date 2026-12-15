"use client";
import {
  Activity,
  BarChart3,
  BookText,
  Building2,
  CheckSquare,
  CircleDollarSign,
  Columns3,
  CreditCard,
  GitBranch,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Minus,
  MonitorPlay,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  Trophy,
  Upload,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR, { mutate as globalMutate } from "swr";
import { NotificationsBell } from "@/components/layout/notifications";
import { IconPicker, UserBadge, type UserIconKey } from "@/components/users/icon";
import { Modal } from "@/components/ui";
import { api, fetcher } from "@/lib/api";
import { hasSectionAccess, isAdmin } from "@/lib/session";
import type { BridgeStatus, Dashboard, FbmCards, SystemStatus, TasksOverview, User } from "@/lib/types";
import { cn } from "@/lib/utils";

function autofixGateway(sys?: SystemStatus): [string, string, string] {
  const raw = sys?.last_spend_snapshot;
  if (!raw) return ["Автофіксація (3–4г)", "немає знімка", "var(--text-faint)"];
  const t = Date.parse(raw);
  if (!Number.isFinite(t)) return ["Автофіксація (3–4г)", "немає знімка", "var(--text-faint)"];
  const hours = (Date.now() - t) / 3_600_000;
  if (hours <= 8) return ["Автофіксація (3–4г)", "активна", "var(--success)"];
  return ["Автофіксація (3–4г)", `застаріла ${Math.round(hours)}г`, "var(--warning)"];
}

export function Sidebar({ user, mobileOpen = false, onNavigate }: { user: User; mobileOpen?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const router = useRouter();
  const { data: d } = useSWR<Dashboard>("/api/dashboard", fetcher, { refreshInterval: 30000 });
  const { data: fbm } = useSWR<FbmCards>("/api/fbm/cards", fetcher, { refreshInterval: 60000 });
  const { data: bridge } = useSWR<BridgeStatus>("/api/bridge/status", fetcher, { refreshInterval: 15000 });
  const { data: tasksOv } = useSWR<TasksOverview>("/api/tasks/overview", fetcher, { refreshInterval: 30000 });
  const { data: sys, mutate: mutateSys } = useSWR<SystemStatus>("/api/system/status", fetcher, { refreshInterval: 120000 });
  const [updatingGit, setUpdatingGit] = useState(false);
  const [gitMsg, setGitMsg] = useState("");
  const [zoomPercent, setZoomPercent] = useState(100);
  const [iconOpen, setIconOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = localStorage.getItem("sp_ui_zoom");
    const parsed = raw ? parseInt(raw, 10) : 100;
    if (Number.isFinite(parsed)) {
      setZoomPercent(Math.min(125, Math.max(75, parsed)));
    }
  }, []);

  function applyZoom(next: number) {
    const clamped = Math.min(125, Math.max(75, next));
    setZoomPercent(clamped);
    if (typeof window !== "undefined") {
      localStorage.setItem("sp_ui_zoom", String(clamped));
      const zoom = window.innerWidth < 768 ? 100 : clamped;
      document.documentElement.style.setProperty("--app-zoom", String(zoom / 100));
      (document.documentElement.style as unknown as Record<string, string>).zoom = `${zoom}%`;
    }
  }

  const gateways: [string, string, string][] = [
    [
      "FBM Cards",
      !fbm?.configured ? "не налаштовано" : fbm.total > 0 ? `${fbm.total} карток` : "немає даних",
      !fbm?.configured ? "var(--text-faint)" : fbm.total > 0 ? "var(--success)" : "var(--warning)",
    ],
    [
      "Telegram + ШІ",
      tasksOv?.telegram_state?.status === "connected"
        ? "ТГ підключено"
        : tasksOv?.telegram_state?.status === "error"
          ? "сесія скинута"
          : `${tasksOv?.groups?.filter((g) => g.is_monitored).length ?? 0} груп (ШІ)`,
      tasksOv?.telegram_state?.status === "connected"
        ? "var(--success)"
        : tasksOv?.telegram_state?.status === "error"
          ? "var(--danger)"
          : "var(--accent)",
    ],
    [
      "AdsPower Bridge",
      !bridge?.last_seen ? "не підключено" : bridge.online ? "онлайн" : "офлайн",
      !bridge?.last_seen ? "var(--text-faint)" : bridge.online ? "var(--success)" : "var(--danger)",
    ],
    autofixGateway(sys),
  ];

  const openTasksCount = tasksOv ? tasksOv.stats.inbox + tasksOv.stats.todo + tasksOv.stats.in_progress : undefined;
  const shopOn = hasSectionAccess(user, "shop");
  const { data: shopSummary } = useSWR<{
    new: number;
    recent_sales: number;
    pending_deposits: number;
    recent_deposits: number;
    latest_order_at: string | null;
    latest_deposit_at: string | null;
  }>(shopOn ? "/api/shop/orders/summary" : null, fetcher, { refreshInterval: 15000 });

  const [seenOrderTs, setSeenOrderTs] = useState(0);
  const [seenDepositTs, setSeenDepositTs] = useState(0);

  useEffect(() => {
    try {
      setSeenOrderTs(Number(localStorage.getItem("fbr_shop_orders_seen")) || 0);
      setSeenDepositTs(Number(localStorage.getItem("fbr_shop_deposits_seen")) || 0);
    } catch {}
  }, []);

  useEffect(() => {
    const now = Date.now();
    if (path.startsWith("/store/orders")) {
      setSeenOrderTs(now);
      try { localStorage.setItem("fbr_shop_orders_seen", String(now)); } catch {}
    }
    if (path.startsWith("/store/customers")) {
      setSeenDepositTs(now);
      try { localStorage.setItem("fbr_shop_deposits_seen", String(now)); } catch {}
    }
  }, [path]);

  const hasUnreadOrder = Boolean(shopSummary?.latest_order_at && Date.parse(shopSummary.latest_order_at) > seenOrderTs);
  const hasUnreadDeposit = Boolean(shopSummary?.latest_deposit_at && Date.parse(shopSummary.latest_deposit_at) > seenDepositTs);
  const ordersBadge = (shopSummary?.new || 0) + (hasUnreadOrder && !shopSummary?.new ? Math.max(1, shopSummary?.recent_sales || 1) : 0);
  const depositsBadge = (shopSummary?.pending_deposits || 0) + (hasUnreadDeposit && !shopSummary?.pending_deposits ? Math.max(1, shopSummary?.recent_deposits || 1) : 0);
  const shopTotalBadge = ordersBadge + depositsBadge;

  const allItems = [
    { key: "dashboard", href: "/dashboard", label: "Дашборд", icon: LayoutGrid },
    { key: "tasks", href: "/tasks", label: "Задачник (ТГ + ШІ)", icon: CheckSquare, badge: openTasksCount || undefined },
    { key: "staff", href: "/staff", label: "Успішність", icon: Trophy, adminOnly: true },
    { key: "buyers", href: "/buyers", label: "Юзери та Команди", icon: UserCheck },
    { key: "cards", href: "/cards", label: "Картки FBM", icon: CreditCard, count: fbm?.total || undefined },
    {
      key: "accounts",
      href: "/accounts",
      label: "Акаунти",
      icon: Wallet,
      count: d ? Object.entries(d.funnel).reduce((s, [, v]) => s + v, 0) : undefined,
    },
    { key: "shop", href: "/store", label: "Магазин", icon: ShoppingBag, badge: shopTotalBadge || undefined },
    { key: "kanban", href: "/kanban", label: "Етапи (Канбан)", icon: Columns3 },
    { key: "import", href: "/import", label: "Імпорт замовлення", icon: Upload },
    { key: "adspower", href: "/adspower", label: "AdsPower", icon: MonitorPlay },
    { key: "requests", href: "/requests", label: "Заявки", icon: MessageSquare, badge: d?.requests_queue || undefined },
    { key: "clients", href: "/clients", label: "Клієнти", icon: Users },
    { key: "suppliers", href: "/suppliers", label: "Постачальники", icon: Building2 },
    { key: "finance", href: "/finance", label: "Фінанси", icon: CircleDollarSign },
    { key: "reports", href: "/reports", label: "Звітність", icon: BarChart3 },
    { key: "events", href: "/events", label: "Журнал подій", icon: BookText },
    { key: "agent", href: "/agent", label: "ШІ-Агент", icon: Sparkles },
    { key: "settings", href: "/settings", label: "Налаштування", icon: Settings },
  ];

  const items = allItems.filter((item) => {
    if ("adminOnly" in item && item.adminOnly) return isAdmin(user);
    return hasSectionAccess(user, item.key);
  });
  const currentTheme = user.theme === "light" ? "light" : "dark";

  async function toggleTheme() {
    const nextTheme = currentTheme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", nextTheme);
    if (typeof window !== "undefined") {
      localStorage.setItem("sp_theme", nextTheme);
    }
    try {
      const updated = await api<User>("/me/theme", {
        method: "PATCH",
        body: { theme: nextTheme },
      });
      globalMutate("/api/me", updated, false);
    } catch {
      globalMutate("/api/me");
    }
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    await globalMutate("/api/me", undefined, { revalidate: false });
    router.replace("/login");
  }

  async function runGitUpdate() {
    setUpdatingGit(true);
    setGitMsg("");
    try {
      const res = await api<{ commit: string; git_output: string; rebuilding?: boolean }>("/system/github-update", {
        method: "POST",
        body: {},
      });
      setGitMsg(res.rebuilding ? "Збірка запущена. Оновіть сторінку за кілька хвилин." : `Оновлено (${res.commit})`);
      mutateSys();
    } catch (e) {
      setGitMsg((e as Error).message);
    } finally {
      setUpdatingGit(false);
    }
  }

  return (
    <aside className={cn(
      "sidebar-full-height sticky top-0 z-40 flex w-[280px] shrink-0 flex-col gap-4 border-r border-line bg-surface px-4 py-5 overflow-visible",
      "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:transition-transform",
      mobileOpen ? "max-md:translate-x-0" : "max-md:-translate-x-full",
    )}>
      <div className="flex items-center gap-3 px-2">
        <div className="relative size-11 overflow-hidden rounded-xl border border-purple-500/40 shadow-[0_0_16px_rgba(168,85,247,0.35)] shrink-0 bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Skull Partners Logo"
            className="size-full object-cover"
          />
        </div>
        <div>
          <div className="text-[15px] font-semibold leading-tight text-main">Skull Partners</div>
          <div className="text-[12px] text-muted">Ops Control Panel</div>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto pr-1">
        {items.map(({ href, label, icon: Icon, count, badge, key }) => {
          const active = path === href || path.startsWith(href + "/");
          return (
            <div key={href}>
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-md border border-transparent px-3.5 py-2.5 text-[15px] transition",
                  active
                    ? "border-line-strong bg-surface-active font-semibold text-main"
                    : "text-muted hover:bg-surface-hover hover:text-main",
                )}
              >
                <Icon size={18} className={active ? "text-accent" : ""} />
                <span className="flex-1 truncate">{label}</span>
                {count !== undefined && <span className="font-mono text-[12.5px] text-faint">{count}</span>}
                {badge !== undefined && (
                  <span className="rounded-full bg-accent px-2.5 py-0.5 font-mono text-[11.5px] font-bold text-on-accent">
                    {badge}
                  </span>
                )}
              </Link>
              {key === "shop" && active ? (
                <div className="mb-1 ml-9 mt-1 flex flex-col gap-0.5">
                  {[
                    { href: "/store", label: "Позиції" },
                    { href: "/store/orders", label: "Замовлення", badge: ordersBadge || undefined },
                    { href: "/store/customers", label: "Покупці й оплати", badge: depositsBadge || undefined },
                    { href: "/store/analytics", label: "Аналітика" },
                    { href: "/store/settings", label: "Налаштування" },
                  ].map((sub) => {
                    const subActive = sub.href === "/store" ? path === "/store" : path.startsWith(sub.href);
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        onClick={onNavigate}
                        className={cn(
                          "flex items-center gap-2 rounded-md px-3 py-1.5 text-[13px]",
                          subActive ? "font-semibold text-main" : "text-muted hover:text-main",
                        )}
                      >
                        <span className="flex-1">{sub.label}</span>
                        {"badge" in sub && sub.badge ? (
                          <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[11px] font-bold text-on-accent">{sub.badge}</span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="mt-auto shrink-0 space-y-2.5">
        <div className="space-y-1.5 rounded-lg border border-line bg-inset p-3 text-[12px]">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-faint">
            <span>Статус шлюзів</span>
            <Activity size={13} />
          </div>
          {gateways.map(([n, t, c]) => (
            <div key={n} className="flex items-center justify-between text-muted">
              <span>{n}</span>
              <span className="flex items-center gap-1.5 font-mono text-[11px]" style={{ color: c }}>
                <i className="size-1.5 rounded-full" style={{ background: c }} />
                {t}
              </span>
            </div>
          ))}
          {isAdmin(user) && sys?.git_initialized && (
            <div className="mt-2 border-t border-divider pt-2">
              <div className="flex items-center justify-between text-[11px] text-faint">
                <span className="flex items-center gap-1 font-mono">
                  <GitBranch size={11} /> {sys?.commit || "local"}
                </span>
                <button
                  onClick={runGitUpdate}
                  disabled={updatingGit}
                  title="Перевірити та підтягнути оновлення з GitHub"
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-line-strong bg-surface-hover px-2 py-0.5 text-[11px] text-main hover:border-accent"
                >
                  <RefreshCw size={10} className={updatingGit ? "animate-spin" : ""} />
                  Оновити з GitHub
                </button>
              </div>
              {gitMsg && <div className="mt-1 truncate text-[10.5px] text-accent">{gitMsg}</div>}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-inset px-2.5 py-1.5 text-[11.5px]">
          <div className="flex items-center gap-1">
            <span className="text-[10.5px] font-medium text-faint mr-1">Масштаб:</span>
            <button
              onClick={() => applyZoom(zoomPercent - 5)}
              disabled={zoomPercent <= 75}
              title="Зменшити масштаб (-5%)"
              aria-label="Зменшити масштаб"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded border border-line bg-surface hover:border-accent hover:text-main disabled:opacity-40 text-muted transition"
            >
              <Minus size={12} />
            </button>
            <button
              onClick={() => applyZoom(100)}
              title="Скинути масштаб до 100%"
              className="min-w-[44px] cursor-pointer rounded px-1 py-0.5 text-center font-mono text-[11px] font-semibold text-main hover:bg-surface-hover transition"
            >
              {zoomPercent}%
            </button>
            <button
              onClick={() => applyZoom(zoomPercent + 5)}
              disabled={zoomPercent >= 125}
              title="Збільшити масштаб (+5%)"
              aria-label="Збільшити масштаб"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded border border-line bg-surface hover:border-accent hover:text-main disabled:opacity-40 text-muted transition"
            >
              <Plus size={12} />
            </button>
          </div>

          <button
            onClick={toggleTheme}
            title={currentTheme === "light" ? "Увімкнути темну тему" : "Увімкнути світлу тему"}
            aria-label="Змінити тему оформлення"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-line bg-surface px-2 py-1 text-[11px] font-medium text-muted transition hover:border-accent hover:text-main"
          >
            {currentTheme === "light" ? (
              <>
                <Moon size={13} className="text-accent" />
                <span>Темна</span>
              </>
            ) : (
              <>
                <Sun size={13} className="text-accent" />
                <span>Світла</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between rounded-lg px-2 text-[13px]">
          <button
            type="button"
            onClick={() => setIconOpen(true)}
            title="Обрати свою іконку"
            className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-surface-hover"
          >
            <UserBadge userId={user.id} icon={user.icon} size={16} />
            <span className="min-w-0">
              <span className="block truncate font-medium">{user.name}</span>
              <span className="block font-mono text-[11px] text-faint">
                {user.role}
                {user.allowed_sections?.length ? ` · ${user.allowed_sections.length} розд.` : ""}
              </span>
            </span>
          </button>
          <div className="flex items-center gap-1">
            <span className="max-md:hidden"><NotificationsBell /></span>
            <button
              onClick={logout}
              title="Вийти"
              aria-label="Вийти"
              className="cursor-pointer rounded-md p-2 text-muted hover:bg-surface-hover hover:text-main"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </div>
      {iconOpen && (
        <Modal title="Ваша іконка" onClose={() => setIconOpen(false)} width="max-w-md">
          <p className="text-[12.5px] text-muted">Її видно біля вашого імені, коли на вас призначають задачу.</p>
          <IconPicker
            value={user.icon}
            onPick={async (key: UserIconKey) => {
              const updated = await api<User>("/me/icon", { method: "PATCH", body: { icon: key } });
              globalMutate("/api/me", updated, false);
              setIconOpen(false);
            }}
          />
        </Modal>
      )}
    </aside>
  );
}
