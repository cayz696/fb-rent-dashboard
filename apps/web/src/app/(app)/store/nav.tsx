"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { cn } from "@/lib/utils";

export function StoreNav() {
  const path = usePathname();
  const { data } = useSWR<{ new: number }>("/api/shop/orders/summary", fetcher, { refreshInterval: 15000 });
  const tabs = [
    { href: "/store", label: "Позиції", active: path === "/store" },
    { href: "/store/orders", label: "Замовлення", active: path.startsWith("/store/orders"), badge: data?.new || 0 },
  ];
  return (
    <div className="mb-5 flex gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={cn(
            "inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-[13px] font-semibold",
            tab.active ? "border-accent bg-accent text-on-accent" : "border-line-strong bg-surface-hover text-muted hover:text-main",
          )}
        >
          {tab.label}
          {tab.badge ? <span className={cn("rounded-full px-1.5 font-mono text-[11px]", tab.active ? "bg-black/20" : "bg-accent text-on-accent")}>{tab.badge}</span> : null}
        </Link>
      ))}
    </div>
  );
}
