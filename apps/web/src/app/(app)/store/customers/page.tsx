"use client";

import { useState } from "react";
import useSWR from "swr";
import { Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader } from "@/components/ui";
import { api, fetcher } from "@/lib/api";
import { canWrite, useMe } from "@/lib/session";
import { StoreNav } from "../nav";

type Customer = {
  id: string;
  telegram_id: number;
  username: string;
  first_name: string;
  balance: number;
  total_spent: number;
  orders_count: number;
  last_seen_at: string;
};

type Deposit = {
  id: string;
  customer_id: string;
  network: string;
  wallet_address: string;
  base_amount: number;
  exact_amount: number;
  tx_hash: string | null;
  status: string;
  created_at: string;
  paid_at: string | null;
};

export default function StoreCustomersPage() {
  const { user } = useMe();
  const write = canWrite(user);
  const customers = useSWR<Customer[]>("/api/shop/customers", fetcher, { refreshInterval: 20000 });
  const deposits = useSWR<Deposit[]>("/api/shop/deposits", fetcher, { refreshInterval: 15000 });
  const [adjusting, setAdjusting] = useState<Customer | null>(null);
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function saveAdjust() {
    if (!adjusting) return;
    setError("");
    try {
      await api(`/shop/customers/${adjusting.id}/adjust`, {
        method: "POST",
        body: { delta: Number(delta), note },
      });
      setAdjusting(null);
      setDelta("");
      setNote("");
      customers.mutate();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function confirmDeposit(dep: Deposit) {
    const tx = window.prompt(`Підтвердити поповнення +${dep.base_amount.toFixed(2)} USDT (${dep.network})? Вкажіть tx_hash (необов'язково):`, dep.tx_hash ?? "");
    if (tx === null) return;
    try {
      await api(`/shop/deposits/${dep.id}/confirm`, { method: "POST", body: { tx_hash: tx.trim() } });
      deposits.mutate();
      customers.mutate();
    } catch (err) {
      window.alert((err as Error).message);
    }
  }

  const customerMap = new Map((customers.data ?? []).map((c) => [c.id, c]));

  return (
    <>
      <StoreNav />
      <PageHeader
        title="Покупці й поповнення USDT"
        sub="Баланси Telegram-покупців, ручна корекція та вхідні заявки на поповнення."
      />

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <div className="border-b border-divider px-5 py-3.5 text-[14px] font-semibold">
            Покупці ({customers.data?.length ?? 0})
          </div>
          {customers.data && !customers.data.length ? (
            <Empty>Покупців ще немає. Вони з&apos;являться після входу через Telegram-бота або Mini App.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b border-divider bg-inset/50 text-left text-[11px] uppercase tracking-wider text-faint">
                    <th className="px-4 py-3">Покупець</th>
                    <th className="px-4 py-3">Баланс</th>
                    <th className="px-4 py-3">Витрачено</th>
                    <th className="px-4 py-3">Замовлень</th>
                    {write ? <th className="px-4 py-3" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {(customers.data ?? []).map((c) => (
                    <tr key={c.id} className="border-b border-divider last:border-0">
                      <td className="px-4 py-3">
                        <div className="font-semibold">{c.first_name || "Без імені"}</div>
                        <div className="font-mono text-[11px] text-faint">
                          {c.username ? `@${c.username} · ` : ""}ID {c.telegram_id}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-emerald-400">{c.balance.toFixed(2)} $</td>
                      <td className="px-4 py-3 font-mono text-muted">{c.total_spent.toFixed(2)} $</td>
                      <td className="px-4 py-3 font-mono">{c.orders_count}</td>
                      {write ? (
                        <td className="px-4 py-3 text-right">
                          <Button onClick={() => { setAdjusting(c); setDelta(""); setNote(""); setError(""); }}>
                            Баланс ±
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <div className="border-b border-divider px-5 py-3.5 text-[14px] font-semibold">
            Заявки на поповнення USDT
          </div>
          {deposits.data && !deposits.data.length ? (
            <Empty>Заявок на поповнення поки немає.</Empty>
          ) : (
            <div className="divide-y divide-divider">
              {(deposits.data ?? []).slice(0, 25).map((d) => {
                const owner = customerMap.get(d.customer_id);
                return (
                  <div key={d.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{d.exact_amount.toFixed(2)} USDT</span>
                        <span className="rounded border border-line px-1.5 py-0.5 text-[10px] text-faint">{d.network}</span>
                        <span className={`text-[11px] font-medium ${d.status === "paid" || d.status === "manual" ? "text-emerald-400" : d.status === "pending" ? "text-amber-300" : "text-faint"}`}>
                          {d.status}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-faint">
                        {owner ? (owner.username ? `@${owner.username}` : `ID ${owner.telegram_id}`) : d.customer_id.slice(0, 8)}
                        {" · "}
                        {new Date(d.created_at).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </div>
                    {write && (d.status === "pending" || d.status === "expired") ? (
                      <Button variant={d.status === "pending" ? "primary" : "ghost"} onClick={() => confirmDeposit(d)}>
                        Зарахувати
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {adjusting ? (
        <Modal title={`Баланс: ${adjusting.username ? `@${adjusting.username}` : adjusting.telegram_id}`} onClose={() => setAdjusting(null)}>
          <p className="text-[13px] text-muted">
            Поточний баланс: <b className="font-mono text-main">{adjusting.balance.toFixed(2)} USDT</b>
          </p>
          <Field label="Зміна суми, USDT (наприклад 50 або -10)">
            <Input type="number" step="0.01" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="25" />
          </Field>
          <Field label="Коментар">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ручне поповнення / бонус" />
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setAdjusting(null)}>Скасувати</Button>
            <Button variant="primary" onClick={saveAdjust} disabled={!delta || Number(delta) === 0}>
              Застосувати
            </Button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
