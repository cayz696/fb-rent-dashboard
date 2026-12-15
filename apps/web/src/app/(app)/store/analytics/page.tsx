"use client";

import { useState } from "react";
import useSWR from "swr";
import { Card, Chip, Empty, PageHeader } from "@/components/ui";
import { fetcher } from "@/lib/api";
import { StoreNav } from "../nav";

type Analytics = {
  days: number;
  revenue: number;
  deposits: number;
  refunds: number;
  orders_count: number;
  units_sold: number;
  avg_check: number;
  customers_total: number;
  customers_balance: number;
  daily: { date: string; revenue: number; deposits: number; orders: number }[];
  top_offers: { title: string; geo: string; qty: number; revenue: number; orders: number }[];
  by_geo: { geo: string; qty: number; revenue: number; orders: number }[];
  low_stock: { id: string; title: string; geo: string; stock: number; price: number }[];
};

const PERIODS = [
  { days: 7, label: "7 днів" },
  { days: 30, label: "30 днів" },
  { days: 90, label: "90 днів" },
  { days: 0, label: "Весь час" },
];

export default function StoreAnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data } = useSWR<Analytics>(`/api/shop/analytics?days=${days}`, fetcher, { refreshInterval: 30000 });

  const maxDaily = Math.max(1, ...(data?.daily ?? []).map((d) => Math.max(d.revenue, d.deposits)));

  return (
    <>
      <StoreNav />
      <PageHeader
        title="Аналітика магазину"
        sub="Виручка, поповнення USDT, продажі по позиціях і ГЕО, залишки на складі."
        right={
          <div className="flex gap-1.5">
            {PERIODS.map((p) => (
              <Chip key={p.days} active={days === p.days} onClick={() => setDays(p.days)}>
                {p.label}
              </Chip>
            ))}
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-faint">Виручка</div>
          <div className="mt-1.5 font-mono text-[26px] font-semibold">{(data?.revenue ?? 0).toFixed(2)} $</div>
          <div className="mt-1 text-[12px] text-muted">{data?.orders_count ?? 0} замовлень · {data?.units_sold ?? 0} шт.</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-faint">Поповнення USDT</div>
          <div className="mt-1.5 font-mono text-[26px] font-semibold text-emerald-400">{(data?.deposits ?? 0).toFixed(2)} $</div>
          <div className="mt-1 text-[12px] text-muted">На балансах клієнтів: {(data?.customers_balance ?? 0).toFixed(2)} $</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-faint">Середній чек</div>
          <div className="mt-1.5 font-mono text-[26px] font-semibold">{(data?.avg_check ?? 0).toFixed(2)} $</div>
          <div className="mt-1 text-[12px] text-muted">Покупців у базі: {data?.customers_total ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-faint">Повернення</div>
          <div className="mt-1.5 font-mono text-[26px] font-semibold text-amber-300">{(data?.refunds ?? 0).toFixed(2)} $</div>
          <div className="mt-1 text-[12px] text-muted">Низький залишок: {data?.low_stock.length ?? 0} поз.</div>
        </Card>
      </div>

      <Card className="mb-5 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="text-[14px] font-semibold">Динаміка по днях (виручка vs поповнення)</div>
          <div className="flex items-center gap-4 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-accent" /> Виручка</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-emerald-400/80" /> Поповнення</span>
          </div>
        </div>
        <div className="flex h-40 items-end gap-1 overflow-x-auto pt-4">
          {(data?.daily ?? []).map((item) => (
            <div key={item.date} className="group flex min-w-[14px] flex-1 flex-col items-center gap-1" title={`${item.date}: виручка ${item.revenue}$, поповнення ${item.deposits}$`}>
              <div className="flex h-32 w-full items-end justify-center gap-0.5">
                <div
                  className="w-1/2 rounded-t bg-accent/85 transition-all group-hover:bg-accent"
                  style={{ height: `${Math.max(2, (item.revenue / maxDaily) * 100)}%` }}
                />
                <div
                  className="w-1/2 rounded-t bg-emerald-400/70 transition-all group-hover:bg-emerald-400"
                  style={{ height: `${Math.max(2, (item.deposits / maxDaily) * 100)}%` }}
                />
              </div>
              <span className="text-[9px] text-faint">{item.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <div className="border-b border-divider px-4 py-3 text-[14px] font-semibold">Топ позицій</div>
          {!data?.top_offers.length ? <Empty>Продажів за період немає.</Empty> : (
            <div className="divide-y divide-divider text-[13px]">
              {data.top_offers.map((item) => (
                <div key={item.title} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{item.title}</div>
                    <div className="text-[11px] text-faint">{item.geo} · {item.qty} шт. ({item.orders} зам.)</div>
                  </div>
                  <div className="shrink-0 font-mono font-semibold">{item.revenue.toFixed(2)} $</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="border-b border-divider px-4 py-3 text-[14px] font-semibold">По ГЕО</div>
          {!data?.by_geo.length ? <Empty>Немає даних.</Empty> : (
            <div className="divide-y divide-divider text-[13px]">
              {data.by_geo.map((item) => (
                <div key={item.geo} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div>
                    <div className="font-medium">{item.geo}</div>
                    <div className="text-[11px] text-faint">{item.qty} шт. · {item.orders} замовлень</div>
                  </div>
                  <div className="font-mono font-semibold">{item.revenue.toFixed(2)} $</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="border-b border-divider px-4 py-3 text-[14px] font-semibold">Закінчується на складі</div>
          {!data?.low_stock.length ? <Empty>Усі активні позиції в достатній кількості.</Empty> : (
            <div className="divide-y divide-divider text-[13px]">
              {data.low_stock.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{item.title}</div>
                    <div className="text-[11px] text-faint">{item.geo} · {item.price.toFixed(2)} $</div>
                  </div>
                  <span className={`shrink-0 font-mono font-semibold ${item.stock === 0 ? "text-red-400" : "text-amber-300"}`}>
                    {item.stock} шт.
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
