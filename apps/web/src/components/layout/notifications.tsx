"use client";
import { Bell, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDateTime } from "@/lib/utils";

interface Notification { type: string; severity: string; title: string; message: string; link: string | null; created_at: string }
interface NotifView { count: number; items: Notification[] }

const SEEN_KEY = "fbr_notif_seen";
const TOAST_KEY = "fbr_shop_toast_ts";
const dot = (s: string) =>
  s === "danger"
    ? "var(--danger)"
    : s === "warning"
      ? "var(--warning)"
      : s === "success"
        ? "var(--success)"
        : "var(--info)";

function readSeen(): number {
  try { return Number(localStorage.getItem(SEEN_KEY)) || 0; } catch { return 0; }
}

export function NotificationsBell() {
  const { data } = useSWR<NotifView>("/api/notifications", fetcher, { refreshInterval: 15000 });
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const [toast, setToast] = useState<Notification | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setSeen(readSeen()); }, []);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const items = data?.items ?? [];
  const unread = items.filter((i) => new Date(i.created_at).getTime() > seen).length;

  useEffect(() => {
    const shopEvents = items.filter((i) => i.type === "shop_order" || i.type === "shop_payment" || i.type === "shop_deposit_pending");
    if (!shopEvents.length) return;
    const latest = shopEvents[0];
    const ts = new Date(latest.created_at).getTime();
    let lastShown = 0;
    try { lastShown = Number(localStorage.getItem(TOAST_KEY)) || 0; } catch {}
    if (!lastShown) {
      try { localStorage.setItem(TOAST_KEY, String(ts)); } catch {}
      return;
    }
    if (ts > lastShown) {
      try { localStorage.setItem(TOAST_KEY, String(ts)); } catch {}
      setToast(latest);
      const timer = setTimeout(() => setToast(null), 9000);
      return () => clearTimeout(timer);
    }
  }, [items]);

  function toggle() {
    setOpen((o) => {
      if (!o) { const now = Date.now(); try { localStorage.setItem(SEEN_KEY, String(now)); } catch {} setSeen(now); }
      return !o;
    });
  }

  return (
    <div ref={ref} className="relative">
      <button onClick={toggle} aria-label="Сповіщення" title="Сповіщення"
        className="relative rounded-md p-2 text-muted hover:bg-surface-hover hover:text-main cursor-pointer">
        <Bell size={17} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-[16px] place-items-center rounded-full bg-accent px-1 font-mono text-[10px] font-bold text-on-accent">{unread > 99 ? "99+" : unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute bottom-0 left-full z-[100] ml-3 w-80 overflow-hidden rounded-lg border border-line-strong bg-surface shadow-[0_12px_40px_rgba(0,0,0,.85)] max-md:fixed max-md:inset-x-3 max-md:bottom-auto max-md:left-auto max-md:top-[calc(3.6rem+env(safe-area-inset-top))] max-md:ml-0 max-md:w-auto">
          <div className="flex items-center justify-between border-b border-divider px-4 py-2.5">
            <span className="text-[13px] font-semibold">Сповіщення {!!items.length && <span className="text-faint">({items.length})</span>}</span>
            <button onClick={() => setOpen(false)} className="text-muted hover:text-main cursor-pointer"><X size={15} /></button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {!items.length ? (
              <p className="px-4 py-8 text-center text-[13px] text-muted">Усе спокійно</p>
            ) : items.map((n, i) => {
              const body = (
                <div className="flex items-start gap-3 px-4 py-3 hover:bg-surface-hover">
                  <i className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: dot(n.severity) }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold">{n.title}</span>
                      <span className="shrink-0 font-mono text-[10px] text-faint">{fmtDateTime(n.created_at)}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">{n.message}</p>
                  </div>
                </div>
              );
              return n.link
                ? <Link key={i} href={n.link} onClick={() => setOpen(false)} className="block border-b border-divider last:border-0">{body}</Link>
                : <div key={i} className="border-b border-divider last:border-0">{body}</div>;
            })}
          </div>
        </div>
      )}
      {toast && (
        <div className="fixed bottom-4 right-4 z-[120] w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-accent/50 bg-surface shadow-[0_14px_44px_rgba(0,0,0,.65)]">
          <div className="flex items-start gap-3 p-3.5">
            <i className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: dot(toast.severity) }} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-main">{toast.title}</div>
              <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">{toast.message}</p>
              {toast.link ? (
                <Link
                  href={toast.link}
                  onClick={() => setToast(null)}
                  className="mt-2 inline-block text-[12px] font-semibold text-accent hover:underline"
                >
                  Відкрити →
                </Link>
              ) : null}
            </div>
            <button onClick={() => setToast(null)} className="text-faint hover:text-main cursor-pointer">
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
