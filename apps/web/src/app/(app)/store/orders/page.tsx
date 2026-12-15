"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { Button, Card, Chip, Empty, ErrorNote, Field, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui";
import { api, fetcher } from "@/lib/api";
import { canWrite, useMe } from "@/lib/session";
import { StoreNav } from "../nav";

type Offer = { id: string; title: string; geo: string; price: number; active: boolean };
type Order = {
  id: string;
  order_number: number | null;
  offer_id: string | null;
  customer_id: string | null;
  title: string;
  geo: string;
  qty: number;
  price: number;
  total: number;
  buyer: string;
  contact: string;
  note: string;
  status: string;
  delivery_status: string;
  refunded_at: string | null;
  created_at: string;
};

const STATUSES = [
  { key: "", label: "Усі" },
  { key: "new", label: "Нові" },
  { key: "work", label: "В роботі" },
  { key: "done", label: "Видані" },
  { key: "cancelled", label: "Скасовані" },
];

const STATUS_LABEL: Record<string, string> = {
  new: "нова",
  work: "в роботі",
  done: "видана",
  cancelled: "скасована",
};

export default function StoreOrdersPage() {
  const { user } = useMe();
  const write = canWrite(user);
  const [status, setStatus] = useState("new");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ offer_id: "", qty: "1", buyer: "", contact: "", note: "" });
  const [error, setError] = useState("");
  const { data, mutate } = useSWR<Order[]>(`/api/shop/orders${status ? `?status=${status}` : ""}`, fetcher, { refreshInterval: 15000 });
  const offers = useSWR<Offer[]>(creating ? "/api/shop/manage" : null, fetcher);
  const rows = useMemo(() => {
    const query = q.trim().toLocaleLowerCase("uk");
    if (!query) return data ?? [];
    return (data ?? []).filter((row) => `${row.title} ${row.geo} ${row.buyer} ${row.contact} ${row.note}`.toLocaleLowerCase("uk").includes(query));
  }, [data, q]);

  async function setOrderStatus(row: Order, next: string) {
    await api(`/shop/orders/${row.id}`, { method: "PATCH", body: { status: next } });
    mutate();
  }

  async function resendFile(row: Order) {
    try {
      const res = await api<{ sent: boolean }>(`/shop/orders/${row.id}/resend`, { method: "POST" });
      window.alert(res.sent ? "Файл повторно відправлено покупцю в Telegram." : "Не вдалося відправити в Telegram (перевірте SHOP_BOT_TOKEN).");
      mutate();
    } catch (err) {
      window.alert((err as Error).message);
    }
  }

  async function refundOrder(row: Order) {
    const note = window.prompt(`Повернути ${Number(row.total).toFixed(2)} USDT на баланс покупця? Причина (необов'язково):`, "Заміна за 24г");
    if (note === null) return;
    try {
      await api(`/shop/orders/${row.id}/refund`, { method: "POST", body: { note } });
      mutate();
    } catch (err) {
      window.alert((err as Error).message);
    }
  }

  async function createOrder() {
    setError("");
    try {
      await api("/shop/orders", {
        body: {
          offer_id: form.offer_id,
          qty: Number(form.qty),
          buyer: form.buyer.trim(),
          contact: form.contact.trim(),
          note: form.note.trim(),
        },
      });
      setCreating(false);
      setStatus("new");
      mutate();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const picked = offers.data?.find((item) => item.id === form.offer_id);

  return (
    <>
      <StoreNav />
      <PageHeader
        title="Замовлення"
        sub="Заявки магазину. Нова заявка з позиції або звідси одразу потрапляє в цей список."
        right={write ? <Button variant="primary" onClick={() => { setForm({ offer_id: "", qty: "1", buyer: "", contact: "", note: "" }); setError(""); setCreating(true); }}>Нова заявка</Button> : null}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {STATUSES.map((item) => <Chip key={item.key || "all"} active={status === item.key} onClick={() => setStatus(item.key)}>{item.label}</Chip>)}
        <div className="relative ml-auto">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
          <Input className="h-8 w-56 pl-8" placeholder="Позиція, покупець, контакт" value={q} onChange={(event) => setQ(event.target.value)} />
        </div>
      </div>
      <Card>
        {data && !rows.length ? <Empty>Заявок у цьому списку немає.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-divider bg-inset/50 text-left text-[11px] font-medium uppercase tracking-wider text-faint">
                  <th className="px-5 py-3">Коли</th>
                  <th className="px-5 py-3">Позиція</th>
                  <th className="px-5 py-3">Шт.</th>
                  <th className="px-5 py-3">Сума</th>
                  <th className="px-5 py-3">Покупець</th>
                  <th className="px-5 py-3">Статус / TG</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-divider last:border-0">
                    <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                      <div>{new Date(row.created_at).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</div>
                      {row.order_number ? <div className="font-mono text-[11px] text-accent">#{row.order_number}</div> : null}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-semibold">{row.title}</div>
                      <div className="text-[12px] text-faint">{row.geo}{row.note ? ` · ${row.note}` : ""}</div>
                    </td>
                    <td className="px-5 py-3.5 font-mono">{row.qty}</td>
                    <td className="px-5 py-3.5 font-mono">{Number(row.total).toFixed(2)}</td>
                    <td className="px-5 py-3.5">
                      <div>{row.buyer || "—"}</div>
                      <div className="text-[12px] text-faint">{row.contact}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {write ? (
                          <Select className="h-8 w-32 text-[12px]" value={row.status} onChange={(event) => setOrderStatus(row, event.target.value)}>
                            {STATUSES.filter((item) => item.key).map((item) => <option key={item.key} value={item.key}>{STATUS_LABEL[item.key]}</option>)}
                          </Select>
                        ) : STATUS_LABEL[row.status] ?? row.status}
                        {row.delivery_status === "sent" ? <span className="text-[11px] text-emerald-400">TG ✓</span> : null}
                        {row.delivery_status === "failed" ? <span className="text-[11px] text-amber-400">TG помилка</span> : null}
                        {write && row.customer_id ? (
                          <>
                            <button type="button" onClick={() => resendFile(row)} className="cursor-pointer rounded border border-line px-2 py-1 text-[11px] text-muted hover:text-main">
                              Повтор TG
                            </button>
                            {!row.refunded_at ? (
                              <button type="button" onClick={() => refundOrder(row)} className="cursor-pointer rounded border border-line px-2 py-1 text-[11px] text-amber-300 hover:border-amber-400">
                                Повернення
                              </button>
                            ) : (
                              <span className="text-[11px] text-faint">повернуто</span>
                            )}
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {creating ? (
        <Modal title="Нова заявка" onClose={() => setCreating(false)}>
          <Field label="Позиція">
            <Select value={form.offer_id} onChange={(event) => setForm({ ...form, offer_id: event.target.value })}>
              <option value="">Оберіть позицію</option>
              {offers.data?.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Кількість">
              <Input type="number" min="1" step="1" value={form.qty} onChange={(event) => setForm({ ...form, qty: event.target.value })} />
            </Field>
            <Field label="Сума, USDT">
              <Input value={picked ? (Number(picked.price) * (Number(form.qty) || 0)).toFixed(2) : "0.00"} readOnly />
            </Field>
          </div>
          <Field label="Покупець">
            <Input value={form.buyer} onChange={(event) => setForm({ ...form, buyer: event.target.value })} />
          </Field>
          <Field label="Контакт">
            <Input value={form.contact} onChange={(event) => setForm({ ...form, contact: event.target.value })} />
          </Field>
          <Field label="Нотатка">
            <Textarea value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setCreating(false)}>Скасувати</Button>
            <Button variant="primary" onClick={createOrder} disabled={!form.offer_id || Number(form.qty) < 1}>Створити</Button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
