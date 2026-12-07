"use client";

import { Menu, Moon, Sun, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";

type ShopTheme = "dark" | "light";

const LoginContext = createContext<(open: boolean) => void>(() => {});
const ThemeContext = createContext<ShopTheme>("dark");

export function useShopLogin() {
  return useContext(LoginContext);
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

export function ShopShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [login, setLogin] = useState(false);
  const [theme, setTheme] = useState<ShopTheme>("dark");

  useEffect(() => {
    const saved = localStorage.getItem("sp_shop_theme") === "light" ? "light" : "dark";
    setTheme(saved);
    document.documentElement.setAttribute("data-shop-theme", saved);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("sp_shop_theme", next);
    document.documentElement.setAttribute("data-shop-theme", next);
  }

  useEffect(() => {
    setMenu(false);
  }, [path]);

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.scrollbarGutter;
    root.style.scrollbarGutter = "stable";
    return () => {
      root.style.scrollbarGutter = previous;
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = menu || login ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menu, login]);

  return (
    <LoginContext.Provider value={setLogin}>
    <ThemeContext.Provider value={theme}>
      <div className="shop-root">
        <header className="shop-header">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
            <Link href="/shop" className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="" className="size-8 rounded-lg border border-line object-cover" />
              <span className="leading-tight">
                <span className="block text-[14px] font-semibold tracking-tight">Skull Partners</span>
                <span className="block text-[11px] text-faint">магазин Facebook</span>
              </span>
            </Link>
            <nav className="hidden items-center gap-6 text-[13px] text-muted md:flex">
              {LINKS.map((link) => (
                <Link key={link.href} href={link.href} className="transition-colors hover:text-main">
                  {link.label}
                </Link>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Белая версия" : "Тёмная версия"}
                className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line-strong"
              >
                {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              <button
                type="button"
                onClick={() => setLogin(true)}
                className="inline-flex h-10 cursor-pointer items-center rounded-full bg-accent px-4 text-[13px] font-semibold text-on-accent"
              >
                Войти
              </button>
              <button
                type="button"
                className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line-strong md:hidden"
                aria-label={menu ? "Закрыть меню" : "Открыть меню"}
                onClick={() => setMenu((value) => !value)}
              >
                {menu ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>
        </header>
        {menu ? (
          <nav className="shop-drawer md:hidden">
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="rounded-xl px-3 py-3 text-[18px] font-semibold">
                {link.label}
              </Link>
            ))}
            <Link href="/shop/agreement" className="mt-4 px-3 text-[13px] text-muted">Соглашение</Link>
            <Link href="/shop/policy" className="px-3 text-[13px] text-muted">Политика</Link>
          </nav>
        ) : null}
        <div className="shop-frame">{children}</div>
        <footer className="shop-footer border-t border-divider">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="font-semibold">Skull Partners</div>
              <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted">
                Только аккаунты Facebook. Оплата USDT, файл заказа приходит в Telegram.
              </p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-muted">
              <Link href="/shop/agreement" className="hover:text-main">Соглашение</Link>
              <Link href="/shop/policy" className="hover:text-main">Политика</Link>
              <button type="button" onClick={() => setLogin(true)} className="cursor-pointer hover:text-main">Поддержка</button>
            </div>
          </div>
        </footer>
        {login ? (
          <ShopPortal>
            <div className="shop-root shop-float">
              <LoginSheet onClose={() => setLogin(false)} />
            </div>
          </ShopPortal>
        ) : null}
      </div>
    </ThemeContext.Provider>
    </LoginContext.Provider>
  );
}

function LoginSheet({ onClose }: { onClose: () => void }) {
  const [note, setNote] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
      <button type="button" aria-label="Закрыть" className="absolute inset-0 cursor-pointer bg-black/70" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shop-login-title"
        className="shop-sheet shop-modal relative w-full max-w-md rounded-t-3xl border border-line-strong bg-surface p-6 sm:rounded-3xl"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong sm:hidden" />
        <div className="flex size-12 items-center justify-center rounded-2xl bg-[#2AABEE]/15 text-[#7ec8f8]">
          <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
            <path fill="currentColor" d="M9.4 15.2 9.2 18.6c.4 0 .6-.2.8-.4l1.9-1.8 4 2.9c.7.4 1.2.2 1.4-.7l2.5-11.8c.2-.9-.3-1.3-1-1L3.6 10.2c-.9.3-.9.8-.2 1.1l4.1 1.3 9.6-6c.4-.3.9-.1.5.2" />
          </svg>
        </div>
        <h2 id="shop-login-title" className="mt-4 text-[22px] font-semibold tracking-tight">Вход через Telegram</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">
          Магазин узнает вас по Telegram ID. После оплаты файл order_номер.txt приходит в чат с ботом.
        </p>
        <button
          type="button"
          onClick={() => setNote(true)}
          className="mt-5 inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-[#2AABEE] text-[15px] font-semibold text-white"
        >
          Войти через Telegram
        </button>
        {note ? (
          <p className="mt-3 text-[13px] leading-relaxed text-muted">
            Кнопка откроет бота, когда привяжем его к магазину. Сейчас это экран входа.
          </p>
        ) : null}
        <button type="button" onClick={onClose} className="mt-3 inline-flex h-10 w-full cursor-pointer items-center justify-center text-[13px] text-faint">
          Закрыть
        </button>
      </div>
    </div>
  );
}
