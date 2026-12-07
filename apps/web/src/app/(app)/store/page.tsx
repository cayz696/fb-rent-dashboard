"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui";
import { api, fetcher } from "@/lib/api";
import { canWrite, useMe } from "@/lib/session";

type Offer = {
  id: string;
  slug: string;
  category: string;
  title: string;
  geo: string;
  price: number;
  stock: number;
  tags: string[];
  active: boolean;
};

const CATEGORIES = [
  { slug: "facebook-ads", title: "Facebook ADS" },
  { slug: "autoreg", title: "Авторегі" },
  { slug: "fp", title: "Fan Page" },
  { slug: "bm", title: "Business Manager" },
  { slug: "rk", title: "Рекламні кабінети" },
];

const emptyForm = {
  title: "",
  category: "facebook-ads",
  geo: "",
  price: "",
  tags: "",
  active: true,
  slug: "",
};

type AccountRow = {
  id: string;
  login: string;
  fb_user_id: string;
  status: string;
  created_at: string;
};

type AccountList = {
  stock: number;
  total: number;
  items: AccountRow[];
};

type ImportResult = {
  added: number;
  duplicates: number;
  errors: string[];
  stock: number;
};

export default function StorePage() {
  const { user } = useMe();
  const write = canWrite(user);
  const { data, error, mutate } = useSWR<Offer[]>("/api/shop/manage", fetcher);
  const [editing, setEditing] = useState<Offer | null | "new">(null);
  const [accountsFor, setAccountsFor] = useState<Offer | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saveError, setSaveError] = useState("");
  const [lines, setLines] = useState("");
  const [importError, setImportError] = useState("");
  const [importNote, setImportNote] = useState("");
  const accounts = useSWR<AccountList>(accountsFor ? `/api/shop/offers/${accountsFor.id}/accounts` : null, fetcher);

  function openNew() {
    setForm(emptyForm);
    setSaveError("");
    setEditing("new");
  }

  function openEdit(row: Offer) {
    setForm({
      title: row.title,
      category: row.category,
      geo: row.geo,
      price: String(row.price),
      tags: row.tags.join(", "),
      active: row.active,
      slug: row.slug,
    });
    setSaveError("");
    setEditing(row);
  }

  async function save() {
    const body = {
      title: form.title.trim(),
      category: form.category,
      geo: form.geo.trim(),
      price: Number(form.price),
      stock: 0,
      tags: form.tags.split(",").map((item) => item.trim()).filter(Boolean),
      active: form.active,
      slug: form.slug.trim() || null,
    };
    try {
      if (editing && editing !== "new") {
        await api(`/shop/offers/${editing.id}`, { method: "PATCH", body });
      } else {
        await api("/shop/offers", { body });
      }
      setEditing(null);
      mutate();
    } catch (err) {
      setSaveError((err as Error).message);
    }
  }

  async function remove(row: Offer) {
    if (!window.confirm(`Прибрати «${row.title}» з магазину? Акаунти цієї позиції теж зникнуть.`)) return;
    await api(`/shop/offers/${row.id}`, { method: "DELETE" });
    mutate();
  }

  function openAccounts(row: Offer) {
    setLines("");
    setImportError("");
    setImportNote("");
    setAccountsFor(row);
  }

  async function importLines() {
    if (!accountsFor) return;
    setImportError("");
    setImportNote("");
    try {
      const result = await api<ImportResult>(`/shop/offers/${accountsFor.id}/accounts`, { body: { text: lines } });
      setLines("");
      setImportNote(`Додано ${result.added}. Повтори: ${result.duplicates}. Залишок: ${result.stock}.`);
      if (result.errors.length) setImportError(result.errors.join(" · "));
      accounts.mutate();
      mutate();
    } catch (err) {
      setImportError((err as Error).message);
    }
  }

  async function removeAccount(row: AccountRow) {
    if (!accountsFor) return;
    await api(`/shop/offers/${accountsFor.id}/accounts/${row.id}`, { method: "DELETE" });
    accounts.mutate();
    mutate();
  }

  async function readFile(file: File) {
    setLines(await file.text());
    setImportError("");
    setImportNote("");
  }

  return (
    <>
      <PageHeader
        title="Магазин"
        sub="Позиція — це картка на сайті. Залишок дорівнює акаунтам, які ви додали. Паролі на вітрину не потрапляють."
        right={write ? <Button variant="primary" onClick={openNew}><Plus size={15} />Позиція</Button> : null}
      />
      <Card>
        {error ? <ErrorNote>{(error as Error).message}</ErrorNote> : null}
        {data && !data.length ? <Empty>Позицій ще немає. «Позиція» додає картку на вітрину.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-divider bg-inset/50 text-left text-[11px] font-medium uppercase tracking-wider text-faint">
                  <th className="px-5 py-3">Назва</th>
                  <th className="px-5 py-3">Розділ</th>
                  <th className="px-5 py-3">Гео</th>
                  <th className="px-5 py-3">Ціна</th>
                  <th className="px-5 py-3">Залишок</th>
                  <th className="px-5 py-3">На вітрині</th>
                  {write ? <th className="px-5 py-3" /> : null}
                </tr>
              </thead>
              <tbody>
                {data?.map((row) => (
                  <tr key={row.id} className="border-b border-divider last:border-0">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold">{row.title}</div>
                      <button type="button" className="cursor-pointer font-mono text-[11px] text-accent" onClick={() => openAccounts(row)}>{row.slug}</button>
                    </td>
                    <td className="px-5 py-3.5 text-muted">{CATEGORIES.find((item) => item.slug === row.category)?.title ?? row.category}</td>
                    <td className="px-5 py-3.5">{row.geo}</td>
                    <td className="px-5 py-3.5 font-mono">{Number(row.price).toFixed(2)}</td>
                    <td className="px-5 py-3.5 font-mono">{row.stock}</td>
                    <td className="px-5 py-3.5">{row.active ? "так" : "сховано"}</td>
                    {write ? (
                      <td className="px-5 py-3.5 text-right">
                        <button type="button" className="cursor-pointer text-[13px] font-semibold text-accent" onClick={() => openAccounts(row)}>Акаунти</button>
                        <button type="button" className="ml-3 cursor-pointer text-[13px] font-semibold text-accent" onClick={() => openEdit(row)}>Змінити</button>
                        <button type="button" className="ml-3 cursor-pointer text-[13px] text-faint" onClick={() => remove(row)}>Прибрати</button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing ? (
        <Modal title={editing === "new" ? "Нова позиція" : "Позиція"} onClose={() => setEditing(null)}>
          <Field label="Назва на вітрині">
            <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Розділ">
              <Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                {CATEGORIES.map((item) => <option key={item.slug} value={item.slug}>{item.title}</option>)}
              </Select>
            </Field>
            <Field label="Гео">
              <Input value={form.geo} onChange={(event) => setForm({ ...form, geo: event.target.value })} />
            </Field>
            <Field label="Ціна, USDT">
              <Input type="number" min="0.01" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
            </Field>
          </div>
          <Field label="Мітки через кому">
            <Input value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} placeholder="KING, FP, без сим" />
          </Field>
          <Field label="Адреса картки">
            <Input value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} placeholder="ua-fp-14" />
          </Field>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />
            Показувати на вітрині
          </label>
          <ErrorNote>{saveError}</ErrorNote>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setEditing(null)}>Скасувати</Button>
            <Button variant="primary" onClick={save} disabled={form.title.trim().length < 2 || form.geo.trim().length < 2 || Number(form.price) <= 0}>
              Зберегти
            </Button>
          </div>
        </Modal>
      ) : null}

      {accountsFor ? (
        <Modal title={`Акаунти · ${accountsFor.title}`} onClose={() => setAccountsFor(null)} width="max-w-3xl">
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
            <p className="text-[13px] text-muted">
              Один рядок — один акаунт: логін, пароль Facebook, пошта, пароль пошти, id профілю, код 2FA. Поля через двокрапку.
              Після збереження паролі в списку не показуються. Залишок на сайті: {accounts.data?.stock ?? accountsFor.stock}.
            </p>
            {write ? (
              <>
                <Field label="Рядки або файл .txt" hint="login:password:email:emailpass:userid:2fa">
                  <Textarea value={lines} onChange={(event) => setLines(event.target.value)} className="min-h-28 font-mono text-[12px]" />
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="cursor-pointer text-[13px] font-semibold text-accent">
                    Вибрати файл
                    <input
                      type="file"
                      accept=".txt,text/plain"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void readFile(file);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  <Button variant="primary" onClick={importLines} disabled={!lines.trim()}>Додати акаунти</Button>
                </div>
                {importNote ? <p className="text-[13px] text-muted">{importNote}</p> : null}
                <ErrorNote>{importError}</ErrorNote>
              </>
            ) : null}
            {accounts.data && !accounts.data.items.length ? <Empty>У цій позиції ще немає акаунтів.</Empty> : null}
            {accounts.data?.items.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-divider text-left text-[11px] font-medium uppercase tracking-wider text-faint">
                      <th className="px-3 py-2">Логін</th>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Стан</th>
                      {write ? <th className="px-3 py-2" /> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.data.items.map((row) => (
                      <tr key={row.id} className="border-b border-divider last:border-0">
                        <td className="px-3 py-2 font-mono">{row.login}</td>
                        <td className="px-3 py-2 font-mono text-muted">{row.fb_user_id}</td>
                        <td className="px-3 py-2">{row.status === "available" ? "вільний" : "проданий"}</td>
                        {write ? (
                          <td className="px-3 py-2 text-right">
                            {row.status === "available" ? (
                              <button type="button" className="cursor-pointer text-[13px] text-faint" onClick={() => removeAccount(row)}>Прибрати</button>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </>
  );
}
