"use client";

import {
  Check,
  Copy,
  Download,
  Home,
  LayoutGrid,
  Loader2,
  LogOut,
  Moon,
  Plus,
  Receipt,
  RefreshCw,
  Send,
  Sparkles,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";

type ShopTheme = "dark" | "light";

export type ShopCustomer = {
  id: string;
  telegram_id: number;
  username: string;
  first_name: string;
  balance: number;
  total_spent: number;
  orders_count: number;
};

export type ShopNetwork = {
  network: string;
  label: string;
  wallet_address: string;
};

export type ShopConfig = {
  bot_username: string;
  bot_configured: boolean;
  support_handle: string;
  min_deposit: number;
  default_network: string;
  networks: ShopNetwork[];
};

export type ShopOrderItem = {
  id: string;
  order_number: number | null;
  title: string;
  geo: string;
  qty: number;
  price: number;
  total: number;
  status: string;
  delivery_status: string;
  created_at: string;
};

type ShopDepositItem = {
  id: string;
  network: string;
  wallet_address: string;
  base_amount: number;
  exact_amount: number;
  status: string;
  expires_at: string;
};

type TgWebApp = {
  initData?: string;
  ready?: () => void;
  expand?: () => void;
  close?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (fn: () => void) => void;
    offClick: (fn: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred?: (style: "light" | "medium" | "heavy") => void;
    notificationOccurred?: (type: "success" | "warning" | "error") => void;
  };
};

type ShopContextValue = {
  customer: ShopCustomer | null;
  loadingAuth: boolean;
  isMiniApp: boolean;
  config: ShopConfig | null;
  refreshCustomer: () => Promise<ShopCustomer | null>;
  openLogin: () => void;
  openTopup: (suggestedAmount?: number) => void;
  openOrders: () => void;
  closeMiniApp: () => void;
  haptic: (kind?: "light" | "medium" | "success" | "error") => void;
};

const ShopContext = createContext<ShopContextValue>({
  customer: null,
  loadingAuth: false,
  isMiniApp: false,
  config: null,
  refreshCustomer: async () => null,
  openLogin: () => {},
  openTopup: () => {},
  openOrders: () => {},
  closeMiniApp: () => {},
  haptic: () => {},
});

export function useShop() {
  return useContext(ShopContext);
}

export function useShopLogin() {
  const { openLogin } = useShop();
  return (open: boolean) => {
    if (open) openLogin();
  };
}

export function ShopPortal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(children, document.body);
}

const LINKS = [
  { href: "/shop/c/facebook-ads", label: "Каталог" },
  { href: "/shop#delivery", label: "Выдача" },
  { href: "/shop#faq", label: "Вопросы" },
];

function getTg(): TgWebApp | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { Telegram?: { WebApp?: TgWebApp } };
  return w.Telegram?.WebApp ?? null;
}

export function ShopShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<ShopTheme>("dark");
  const [customer, setCustomer] = useState<ShopCustomer | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [isMiniApp, setIsMiniApp] = useState(false);
  const [config, setConfig] = useState<ShopConfig | null>(null);

  const [loginOpen, setLoginOpen] = useState(false);
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupSuggested, setTopupSuggested] = useState<number | undefined>(undefined);
  const [ordersOpen, setOrdersOpen] = useState(false);

  const haptic = useCallback((kind: "light" | "medium" | "success" | "error" = "light") => {
    const hf = getTg()?.HapticFeedback;
    if (!hf) return;
    if (kind === "success" || kind === "error") hf.notificationOccurred?.(kind);
    else hf.impactOccurred?.(kind);
  }, []);

  const refreshCustomer = useCallback(async (): Promise<ShopCustomer | null> => {
    try {
      const res = await fetch("/api/shop/me", { credentials: "include", cache: "no-store" });
      if (!res.ok) {
        setCustomer(null);
        return null;
      }
      const data = (await res.json()) as ShopCustomer;
      setCustomer(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("sp_shop_theme") === "light" ? "light" : "dark";
    setTheme(saved);
    document.documentElement.setAttribute("data-shop-theme", saved);
  }, []);

  useEffect(() => {
    fetch("/api/shop/config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setConfig(data as ShopConfig);
      })
      .catch(() => {});
  }, []);

  // Telegram Mini App auto-init + auto-auth
  useEffect(() => {
    let active = true;
    async function boot() {
      const tg = getTg();
      if (tg && tg.initData) {
        setIsMiniApp(true);
        tg.ready?.();
        tg.expand?.();
        const bg = localStorage.getItem("sp_shop_theme") === "light" ? "#f7f4ee" : "#06070b";
        tg.setHeaderColor?.(bg);
        tg.setBackgroundColor?.(bg);
        try {
          const res = await fetch("/api/shop/auth/webapp", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ init_data: tg.initData }),
          });
          if (res.ok && active) {
            setCustomer((await res.json()) as ShopCustomer);
            setLoadingAuth(false);
            return;
          }
        } catch {
          // fallback to cookie check
        }
      }
      if (active) {
        await refreshCustomer();
        setLoadingAuth(false);
      }
    }
    boot();
    return () => {
      active = false;
    };
  }, [refreshCustomer]);

  // Native Telegram BackButton sync
  useEffect(() => {
    const bb = getTg()?.BackButton;
    if (!bb || !isMiniApp) return;
    if (path !== "/shop") {
      const goBack = () => router.back();
      bb.show();
      bb.onClick(goBack);
      return () => {
        bb.offClick(goBack);
      };
    }
    bb.hide();
  }, [path, isMiniApp, router]);

  function toggleTheme() {
    haptic("light");
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("sp_shop_theme", next);
    document.documentElement.setAttribute("data-shop-theme", next);
    const bg = next === "light" ? "#f7f4ee" : "#06070b";
    getTg()?.setHeaderColor?.(bg);
    getTg()?.setBackgroundColor?.(bg);
  }

  useEffect(() => {
    const anyModal = loginOpen || topupOpen || ordersOpen;
    document.body.style.overflow = anyModal ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [loginOpen, topupOpen, ordersOpen]);

  const openLogin = useCallback(() => {
    haptic("light");
    setLoginOpen(true);
  }, [haptic]);

  const openTopup = useCallback(
    (suggested?: number) => {
      haptic("light");
      if (!customer) {
        setLoginOpen(true);
        return;
      }
      setTopupSuggested(suggested);
      setTopupOpen(true);
    },
    [customer, haptic],
  );

  const openOrders = useCallback(() => {
    haptic("light");
    if (!customer) {
      setLoginOpen(true);
      return;
    }
    setOrdersOpen(true);
  }, [customer, haptic]);

  const closeMiniApp = useCallback(() => {
    getTg()?.close?.();
  }, []);

  async function logout() {
    await fetch("/api/shop/auth/logout", { method: "POST", credentials: "include" });
    setCustomer(null);
    setOrdersOpen(false);
  }

  return (
    <ShopContext.Provider
      value={{
        customer,
        loadingAuth,
        isMiniApp,
        config,
        refreshCustomer,
        openLogin,
        openTopup,
        openOrders,
        closeMiniApp,
        haptic,
      }}
    >
      <div className="shop-root pb-24 md:pb-0">
        <header className="shop-header">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
            <Link href="/shop" className="flex items-center gap-2.5" onClick={() => haptic("light")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="" className="size-8 rounded-xl border border-line object-cover shadow-sm" />
              <span className="leading-tight">
                <span className="block text-[14px] font-semibold tracking-tight">Skull Partners</span>
                <span className="flex items-center gap-1.5 text-[11px] text-faint">
                  <span className="shop-pulse-dot !size-1.5" />
                  {isMiniApp ? "Mini App · Facebook" : "магазин Facebook"}
                </span>
              </span>
            </Link>

            <nav className="hidden items-center gap-6 text-[13px] text-muted md:flex">
              {LINKS.map((link) => (
                <Link key={link.href} href={link.href} className="transition-colors hover:text-main">
                  {link.label}
                </Link>
              ))}
              {customer ? (
                <button type="button" onClick={openOrders} className="cursor-pointer transition-colors hover:text-main">
                  Мои заказы
                </button>
              ) : null}
            </nav>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Белая версия" : "Тёмная версия"}
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-line-strong transition-colors hover:border-accent"
              >
                {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              </button>

              {customer ? (
                <button
                  type="button"
                  onClick={() => openTopup()}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-accent/40 bg-accent/10 pl-3 pr-2 text-[13px] font-semibold transition-all hover:bg-accent/20 active:scale-95"
                >
                  <Wallet size={14} className="text-accent" />
                  <span className="font-mono">{customer.balance.toFixed(2)}</span>
                  <span className="text-[11px] text-muted">USDT</span>
                  <span className="flex size-5 items-center justify-center rounded-full bg-accent text-on-accent">
                    <Plus size={12} />
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openLogin}
                  className="shop-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold"
                >
                  <Send size={13} />
                  Войти
                </button>
              )}
            </div>
          </div>
        </header>

        <div className="shop-frame">{children}</div>

        <footer className="shop-footer border-t border-divider">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="font-semibold">Skull Partners</div>
              <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted">
                Только аккаунты Facebook. Оплата USDT, файл заказа приходит в Telegram мгновенно.
              </p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-muted">
              <Link href="/shop/agreement" className="hover:text-main">Соглашение</Link>
              <Link href="/shop/policy" className="hover:text-main">Политика</Link>
              {config?.support_handle ? (
                <a
                  href={`https://t.me/${config.support_handle}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-main"
                >
                  Поддержка @{config.support_handle}
                </a>
              ) : (
                <button type="button" onClick={openLogin} className="cursor-pointer hover:text-main">
                  Поддержка
                </button>
              )}
            </div>
          </div>
        </footer>

        {/* Mobile & Mini App Bottom Tab Bar */}
        <nav className="shop-tabbar md:hidden" aria-label="Навигация магазина">
          <div className="grid grid-cols-4 px-1 py-1.5">
            <Link
              href="/shop"
              onClick={() => haptic("light")}
              className={`flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-medium transition-colors ${
                path === "/shop" ? "text-accent" : "text-muted"
              }`}
            >
              <Home size={18} />
              <span>Витрина</span>
            </Link>
            <Link
              href="/shop/c/facebook-ads"
              onClick={() => haptic("light")}
              className={`flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-medium transition-colors ${
                path.startsWith("/shop/c/") || path.startsWith("/shop/p/") ? "text-accent" : "text-muted"
              }`}
            >
              <LayoutGrid size={18} />
              <span>Каталог</span>
            </Link>
            <button
              type="button"
              onClick={() => openTopup()}
              className="flex cursor-pointer flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-medium text-muted transition-colors active:text-accent"
            >
              <Wallet size={18} />
              <span>{customer ? `${customer.balance.toFixed(0)}$` : "Баланс"}</span>
            </button>
            <button
              type="button"
              onClick={openOrders}
              className="flex cursor-pointer flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-medium text-muted transition-colors active:text-accent"
            >
              <Receipt size={18} />
              <span>Заказы</span>
            </button>
          </div>
        </nav>

        {loginOpen ? (
          <ShopPortal>
            <div className="shop-root shop-float">
              <LoginSheet
                config={config}
                onAuthenticated={(c) => {
                  setCustomer(c);
                  setLoginOpen(false);
                  haptic("success");
                }}
                onClose={() => setLoginOpen(false)}
              />
            </div>
          </ShopPortal>
        ) : null}

        {topupOpen && customer ? (
          <ShopPortal>
            <div className="shop-root shop-float">
              <TopupSheet
                customer={customer}
                config={config}
                suggestedAmount={topupSuggested}
                onPaid={async () => {
                  await refreshCustomer();
                  haptic("success");
                }}
                onClose={() => setTopupOpen(false)}
              />
            </div>
          </ShopPortal>
        ) : null}

        {ordersOpen && customer ? (
          <ShopPortal>
            <div className="shop-root shop-float">
              <OrdersSheet
                customer={customer}
                isMiniApp={isMiniApp}
                onLogout={logout}
                onClose={() => setOrdersOpen(false)}
              />
            </div>
          </ShopPortal>
        ) : null}
      </div>
    </ShopContext.Provider>
  );
}

function LoginSheet({
  config,
  onAuthenticated,
  onClose,
}: {
  config: ShopConfig | null;
  onAuthenticated: (customer: ShopCustomer) => void;
  onClose: () => void;
}) {
  const [token, setToken] = useState("");
  const [deepLink, setDeepLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function startLogin() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/shop/auth/start", { method: "POST", credentials: "include" });
      if (!res.ok) throw new Error("Не удалось создать ссылку входа");
      const data = (await res.json()) as { token: string; deep_link: string; bot_username: string };
      setToken(data.token);
      setDeepLink(data.deep_link);
      if (data.deep_link) {
        window.open(data.deep_link, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!token) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/shop/auth/poll/${token}`, { credentials: "include", cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { status: string; customer: ShopCustomer | null };
        if (data.status === "authenticated" && data.customer) {
          onAuthenticated(data.customer);
        }
      } catch {
        // ignore transient errors
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [token, onAuthenticated]);

  const botReady = Boolean(config?.bot_username);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
      <button type="button" aria-label="Закрыть" className="absolute inset-0 cursor-pointer bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="shop-modal relative w-full max-w-md rounded-t-3xl border border-line-strong bg-surface p-6 sm:rounded-3xl"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong sm:hidden" />
        <div className="flex items-center justify-between">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#2AABEE]/15 text-[#7ec8f8]">
            <Send size={22} />
          </div>
          <button type="button" onClick={onClose} className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-line text-muted hover:text-main">
            <X size={16} />
          </button>
        </div>

        <h2 className="mt-4 text-[22px] font-semibold tracking-tight">Вход через Telegram</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">
          В Telegram Mini App вход происходит автоматически. В браузере подтвердите вход в боте — баланс и файлы заказов привяжутся к вашему Telegram ID.
        </p>

        {!token ? (
          <button
            type="button"
            disabled={loading}
            onClick={startLogin}
            className="mt-5 inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2AABEE] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            Войти через Telegram
          </button>
        ) : (
          <div className="mt-5 rounded-2xl border border-line bg-inset p-4 text-center">
            {deepLink ? (
              <>
                <div className="mx-auto inline-flex rounded-2xl bg-white p-3">
                  <QRCodeSVG value={deepLink} size={148} />
                </div>
                <p className="mt-3 text-[13px] text-muted">
                  Нажмите <b>Start</b> в открывшемся боте или отсканируйте QR-код с телефона.
                </p>
                <a
                  href={deepLink}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#2AABEE] px-4 text-[13px] font-semibold text-white"
                >
                  <Send size={14} /> Открыть @{config?.bot_username}
                </a>
                <div className="mt-3 flex items-center justify-center gap-2 text-[12px] text-accent-light">
                  <Loader2 size={13} className="animate-spin" /> Ждём подтверждения в Telegram…
                </div>
              </>
            ) : (
              <p className="text-[13px] text-muted">
                Юзернейм бота ещё не указан в настройках магазина (`/store/settings`). Добавьте `SHOP_BOT_USERNAME` и `SHOP_BOT_TOKEN`, чтобы активировать вход.
              </p>
            )}
          </div>
        )}

        {!botReady && !token ? (
          <p className="mt-3 text-[12px] text-faint">
            Подсказка: задайте имя бота в разделе «Магазин → Настройки», чтобы кнопка открывала вашего бота.
          </p>
        ) : null}
        {error ? <p className="mt-3 text-[13px] text-red-400">{error}</p> : null}
      </div>
    </div>
  );
}

function TopupSheet({
  customer,
  config,
  suggestedAmount,
  onPaid,
  onClose,
}: {
  customer: ShopCustomer;
  config: ShopConfig | null;
  suggestedAmount?: number;
  onPaid: () => Promise<void>;
  onClose: () => void;
}) {
  const networks = config?.networks ?? [];
  const [network, setNetwork] = useState(networks[0]?.network ?? config?.default_network ?? "TRC20");
  const [amount, setAmount] = useState(suggestedAmount ? String(Math.ceil(suggestedAmount)) : "25");
  const [deposit, setDeposit] = useState<ShopDepositItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState<"" | "wallet" | "amount">("");
  const [error, setError] = useState("");

  async function createInvoice() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/shop/deposits", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount), network }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Не удалось создать счёт");
      setDeposit(data as ShopDepositItem);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const checkNow = useCallback(async () => {
    if (!deposit) return;
    setChecking(true);
    try {
      const res = await fetch(`/api/shop/deposits/${deposit.id}/check`, {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) {
        const updated = (await res.json()) as ShopDepositItem;
        setDeposit(updated);
        if (updated.status === "paid" || updated.status === "manual") {
          await onPaid();
        }
      }
    } finally {
      setChecking(false);
    }
  }, [deposit, onPaid]);

  useEffect(() => {
    if (!deposit || deposit.status !== "pending") return;
    const t = setInterval(checkNow, 12000);
    return () => clearInterval(t);
  }, [deposit, checkNow]);

  function copy(text: string, which: "wallet" | "amount") {
    navigator.clipboard?.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(""), 1600);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
      <button type="button" aria-label="Закрыть" className="absolute inset-0 cursor-pointer bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="shop-modal relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line-strong bg-surface p-6 sm:rounded-3xl">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong sm:hidden" />
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Пополнение USDT</p>
            <h2 className="mt-0.5 text-[20px] font-semibold">Баланс: {customer.balance.toFixed(2)} USDT</h2>
          </div>
          <button type="button" onClick={onClose} className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-line text-muted">
            <X size={16} />
          </button>
        </div>

        {!deposit ? (
          <div className="mt-5 space-y-4">
            {networks.length > 0 ? (
              <div>
                <div className="text-[12px] text-faint">Сеть перевода</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {networks.map((item) => (
                    <button
                      key={item.network}
                      type="button"
                      onClick={() => setNetwork(item.network)}
                      className={`cursor-pointer rounded-full px-3.5 py-2 text-[13px] font-semibold transition-all ${
                        network === item.network
                          ? "bg-accent text-on-accent"
                          : "border border-line-strong text-muted hover:text-main"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-line bg-inset p-4 text-[13px] text-muted">
                Кошелёк USDT ещё не указан. Администратор может добавить адрес в разделе «Магазин → Настройки».
              </div>
            )}

            <div>
              <div className="text-[12px] text-faint">Сумма пополнения, USDT</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {["10", "25", "50", "100", "250"].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAmount(val)}
                    className={`cursor-pointer rounded-full px-3 py-1.5 font-mono text-[13px] font-semibold ${
                      amount === val ? "bg-main text-bg" : "border border-line-strong text-muted"
                    }`}
                  >
                    ${val}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={config?.min_deposit ?? 5}
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-3 h-12 w-full rounded-2xl border border-line-strong bg-inset px-4 font-mono text-[18px] outline-none focus:border-accent"
                placeholder="Сумма в USDT"
              />
            </div>

            {error ? <p className="text-[13px] text-red-400">{error}</p> : null}

            <button
              type="button"
              disabled={loading || !networks.length || Number(amount) <= 0}
              onClick={createInvoice}
              className="shop-btn-primary inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-[15px] font-semibold disabled:opacity-40"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              Получить реквизиты
            </button>
          </div>
        ) : deposit.status === "paid" || deposit.status === "manual" ? (
          <div className="mt-6 py-6 text-center">
            <div className="shop-success-ring mx-auto flex size-16 items-center justify-center rounded-full bg-success/15 text-success">
              <Check size={30} />
            </div>
            <h3 className="mt-4 text-[20px] font-semibold">Баланс пополнен!</h3>
            <p className="mt-1 text-[14px] text-muted">
              Зачислено <b className="text-main">+{deposit.base_amount.toFixed(2)} USDT</b>
            </p>
            <button type="button" onClick={onClose} className="shop-btn-primary mt-6 inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-full text-[14px] font-semibold">
              Вернуться к покупкам
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-accent/30 bg-inset p-4 text-center">
              <div className="mx-auto inline-flex rounded-2xl bg-white p-3">
                <QRCodeSVG value={deposit.wallet_address} size={156} />
              </div>
              <div className="mt-3 text-[11px] uppercase tracking-[0.14em] text-faint">Отправьте точную сумму ({deposit.network})</div>
              <button
                type="button"
                onClick={() => copy(deposit.exact_amount.toFixed(2), "amount")}
                className="mt-1 inline-flex cursor-pointer items-center gap-2 font-mono text-[26px] font-semibold text-accent-light"
              >
                {deposit.exact_amount.toFixed(2)} USDT
                {copied === "amount" ? <Check size={16} className="text-success" /> : <Copy size={16} className="text-faint" />}
              </button>
            </div>

            <div className="rounded-2xl border border-line bg-inset p-3.5">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-faint">
                <span>Адрес кошелька ({deposit.network})</span>
                <button
                  type="button"
                  onClick={() => copy(deposit.wallet_address, "wallet")}
                  className="inline-flex cursor-pointer items-center gap-1 text-accent"
                >
                  {copied === "wallet" ? <><Check size={12} /> Скопировано</> : <><Copy size={12} /> Копировать</>}
                </button>
              </div>
              <div className="mt-1.5 break-all font-mono text-[12px] text-main">{deposit.wallet_address}</div>
            </div>

            <p className="text-[12px] leading-relaxed text-faint">
              Переведите <b>ровно {deposit.exact_amount.toFixed(2)} USDT</b> (с копейками), чтобы система автоматически распознала ваш платёж за 1–2 минуты.
            </p>

            <button
              type="button"
              disabled={checking}
              onClick={checkNow}
              className="shop-btn-primary inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-[14px] font-semibold disabled:opacity-60"
            >
              <RefreshCw size={15} className={checking ? "animate-spin" : ""} />
              {checking ? "Проверяем блокчейн…" : "Я оплатил — проверить"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function OrdersSheet({
  customer,
  isMiniApp,
  onLogout,
  onClose,
}: {
  customer: ShopCustomer;
  isMiniApp: boolean;
  onLogout: () => void;
  onClose: () => void;
}) {
  const [orders, setOrders] = useState<ShopOrderItem[] | null>(null);
  const [resending, setResending] = useState<string>("");
  const [note, setNote] = useState("");

  useEffect(() => {
    fetch("/api/shop/me/orders", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setOrders(rows as ShopOrderItem[]))
      .catch(() => setOrders([]));
  }, []);

  async function resend(orderId: string) {
    setResending(orderId);
    setNote("");
    try {
      const res = await fetch(`/api/shop/me/orders/${orderId}/resend`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      setNote(data.sent ? "Файл повторно отправлен в чат с ботом." : "Не удалось отправить в Telegram — скачайте файл кнопкой ниже.");
    } finally {
      setResending("");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
      <button type="button" aria-label="Закрыть" className="absolute inset-0 cursor-pointer bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="shop-modal relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-line-strong bg-surface p-6 sm:rounded-3xl">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong sm:hidden" />
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
              {customer.username ? `@${customer.username}` : `ID ${customer.telegram_id}`}
            </p>
            <h2 className="mt-0.5 text-[20px] font-semibold">Мои заказы</h2>
          </div>
          <div className="flex items-center gap-2">
            {!isMiniApp ? (
              <button
                type="button"
                onClick={onLogout}
                title="Выйти"
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-line text-muted hover:text-main"
              >
                <LogOut size={15} />
              </button>
            ) : null}
            <button type="button" onClick={onClose} className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-line text-muted">
              <X size={16} />
            </button>
          </div>
        </div>

        {note ? <p className="mt-3 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-[12px] text-accent-light">{note}</p> : null}

        <div className="mt-4 space-y-2.5">
          {orders === null ? (
            <div className="py-10 text-center text-[13px] text-muted">Загружаем заказы…</div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong py-10 text-center text-[14px] text-muted">
              Вы ещё не оформляли заказы.
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="rounded-2xl border border-line bg-inset p-4">
                <div className="flex items-center justify-between gap-2 text-[12px] text-faint">
                  <span className="font-mono text-accent-light">#{order.order_number ?? order.id.slice(0, 6)}</span>
                  <span>{new Date(order.created_at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                <div className="mt-1.5 font-semibold leading-snug">{order.title}</div>
                <div className="mt-1 flex items-center justify-between text-[13px] text-muted">
                  <span>{order.qty} шт. · {order.geo}</span>
                  <span className="font-mono font-semibold text-main">{order.total.toFixed(2)} USDT</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {!isMiniApp ? (
                    <a
                      href={`/api/shop/me/orders/${order.id}/file`}
                      download={`order_${order.order_number ?? "file"}.txt`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[12px] font-semibold hover:border-accent"
                    >
                      <Download size={13} /> order_{order.order_number ?? "file"}.txt
                    </a>
                  ) : null}
                  <button
                    type="button"
                    disabled={resending === order.id}
                    onClick={() => resend(order.id)}
                    className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold ${
                      isMiniApp
                        ? "border border-accent/50 bg-accent/10 text-accent-light hover:bg-accent/20"
                        : "border border-line text-muted hover:text-main"
                    }`}
                  >
                    <Send size={12} /> {resending === order.id ? "Отправка…" : "Отправить файл в бота"}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
