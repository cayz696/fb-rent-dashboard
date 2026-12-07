"use client";

import { ArrowDownUp, Plus, Search } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import useSWR from "swr";
import { Button, Card, Chip, Empty, ErrorNote, Field, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui";
import { api, fetcher } from "@/lib/api";
import { canWrite, useMe } from "@/lib/session";
import { Composer, emptyComposer, type ComposerValue } from "./composer";
import { CATEGORIES } from "./names";
import { StoreNav } from "./nav";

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
  created_at: string;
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

type SortKey = "title" | "category" | "geo" | "price" | "stock" | "created";

function offerBody(form: ComposerValue) {
  return {
    title: form.title.trim(),
    category: form.category,
    geo: form.geo.trim(),
    price: Number(form.price),
    stock: 0,
    tags: form.tags.split(",").map((item) => item.trim()).filter(Boolean),
    active: form.active,
    slug: null,
  };
}

function fromOffer(row: Offer): ComposerValue {
  return { ...emptyComposer(), title: row.title, category: row.category, geo: row.geo, price: String(row.price), tags: row.tags.join(", "), active: row.active };
}

export default function StorePage() {
  const { user } = useMe();
  const write = canWrite(user);
  const { data, error, mutate } = useSWR<Offer[]>("/api/shop/manage", fetcher);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(emptyComposer);
  const [saveError, setSaveError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState(emptyComposer);
  const [editError, setEditError] = useState("");
  const [accountsFor, setAccountsFor] = useState<Offer | null>(null);
  const [orderFor, setOrderFor] = useState<Offer | null>(null);
  const [orderForm, setOrderForm] = useState({ qty: "1", buyer: "", contact: "", note: "" });
  const [orderError, setOrderError] = useState("");
  const [lines, setLines] = useState("");
  const [importError, setImportError] = useState("");
  const [importNote, setImportNote] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [geo, setGeo] = useState("");
  const [visibility, setVisibility] = useState<"all" | "on" | "off">("all");
  const [stockMode, setStockMode] = useState<"all" | "in" | "out">("all");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [tag, setTag] = useState("");
  const [details, setDetails] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("created");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const accounts = useSWR<AccountList>(accountsFor ? `/api/shop/offers/${accountsFor.id}/accounts` : null, fetcher);

  const geos = useMemo(() => Array.from(new Set((data ?? []).map((row) => row.geo))).sort((a, b) => a.localeCompare(b, "uk")), [data]);

  const rows = useMemo(() => {
    const query = q.trim().toLocaleLowerCase("uk");
    const tagQuery = tag.trim().toLocaleLowerCase("uk");
    const min = priceMin === "" ? null : Number(priceMin);
    const max = priceMax === "" ? null : Number(priceMax);
    const list = (data ?? []).filter((row) => {
      if (category && row.category !== category) return false;
      if (geo && row.geo !== geo) return false;
      if (visibility === "on" && !row.active) return false;
      if (visibility === "off" && row.active) return false;
      if (stockMode === "in" && row.stock <= 0) return false;
      if (stockMode === "out" && row.stock > 0) return false;
      if (min !== null && !Number.isNaN(min) && row.price < min) return false;
      if (max !== null && !Number.isNaN(max) && row.price > max) return false;
      if (tagQuery && !row.tags.some((item) => item.toLocaleLowerCase("uk").includes(tagQuery))) return false;
      if (!query) return true;
      const hay = `${row.title} ${row.geo} ${row.slug} ${row.tags.join(" ")}`.toLocaleLowerCase("uk");
      return hay.includes(query);
    });
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (sortBy === "price" || sortBy === "stock") return (a[sortBy] - b[sortBy]) * dir;
      if (sortBy === "created") return (Date.parse(a.created_at) - Date.parse(b.created_at)) * dir;
      const left = sortBy === "category" ? (CATEGORIES.find((item) => item.slug === a.category)?.title ?? a.category) : a[sortBy];
      const right = sortBy === "category" ? (CATEGORIES.find((item) => item.slug === b.category)?.title ?? b.category) : b[sortBy];
      return String(left).localeCompare(String(right), "uk") * dir;
    });
    return list;
  }, [data, q, category, geo, visibility, stockMode, priceMin, priceMax, tag, sortBy, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortBy === key) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortBy(key);
      setSortDir(key === "title" || key === "geo" || key === "category" ? "asc" : "desc");
    }
  }

  async function createPosition() {
    setSaveError("");
    try {
      await api("/shop/offers", { body: offerBody(draft) });
      setDraft(emptyComposer());
      setCreating(false);
      mutate();
    } catch (err) {
      setSaveError((err as Error).message);
    }
  }

  function openEdit(row: Offer) {
    setEditForm(fromOffer(row));
    setEditError("");
    setEditingId(row.id);
  }

  async function saveEdit(row: Offer) {
    setEditError("");
    try {
      await api(`/shop/offers/${row.id}`, { method: "PATCH", body: { ...offerBody(editForm), slug: row.slug } });
      setEditingId(null);
      mutate();
    } catch (err) {
      setEditError((err as Error).message);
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

  function openOrder(row: Offer) {
    setOrderForm({ qty: "1", buyer: "", contact: "", note: "" });
    setOrderError("");
    setOrderFor(row);
  }

  async function createOrder() {
    if (!orderFor) return;
    setOrderError("");
    try {
      await api("/shop/orders", {
        body: {
          offer_id: orderFor.id,
          qty: Number(orderForm.qty),
          buyer: orderForm.buyer.trim(),
          contact: orderForm.contact.trim(),
          note: orderForm.note.trim(),
        },
      });
      setOrderFor(null);
    } catch (err) {
      setOrderError((err as Error).message);
    }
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

  function SortHead({ label, column }: { label: string; column: SortKey }) {
    const active = sortBy === column;
    return (
      <th className="px-5 py-3">
        <button type="button" className="inline-flex cursor-pointer items-center gap-1 uppercase tracking-wider" onClick={() => toggleSort(column)}>
          {label}
          <span className={active ? "text-accent" : "text-faint"}>{active ? (sortDir === "asc" ? "↑" : "↓") : "↕"}</span>
        </button>
      </th>
    );
  }

  return (
    <>
      <StoreNav />
      <PageHeader
        title="Магазин"
        sub="Позиція — картка на сайті. Залишок дорівнює доданим акаунтам. Заявка покупця падає в «Замовлення»."
        right={write ? <Button variant="primary" onClick={() => { setDraft(emptyComposer()); setSaveError(""); setCreating((open) => !open); }}><Plus size={15} />Позиція</Button> : null}
      />

      {creating && write ? (
        <Card className="mb-4 p-5">
          <Composer value={draft} onChange={setDraft} offers={data ?? []} onSubmit={createPosition} submitLabel="Додати позицію" error={saveError} />
        </Card>
      ) : null}

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
            <Input className="h-8 w-56 pl-8" placeholder="Назва, гео, мітка" value={q} onChange={(event) => setQ(event.target.value)} />
          </div>
          <div className="flex items-center gap-1 text-[12px] text-muted">
            <ArrowDownUp size={13} />
            <Select className="h-8 w-44 text-[12px]" value={sortBy} onChange={(event) => setSortBy(event.target.value as SortKey)}>
              <option value="created">Спершу нові</option>
              <option value="title">За назвою</option>
              <option value="price">За ціною</option>
              <option value="stock">За залишком</option>
              <option value="geo">За гео</option>
              <option value="category">За розділом</option>
            </Select>
            <button type="button" className="cursor-pointer rounded border border-line-strong bg-surface-hover px-2 py-1 font-mono text-[11px]" onClick={() => setSortDir(sortDir === "desc" ? "asc" : "desc")}>
              {sortDir === "desc" ? "↓" : "↑"}
            </button>
          </div>
          <button type="button" className="cursor-pointer text-[13px] font-semibold text-accent" onClick={() => setDetails((open) => !open)}>
            {details ? "Сховати детальні фільтри" : "Детальні фільтри"}
          </button>
          <span className="ml-auto font-mono text-[12px] text-faint">{rows.length}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Chip active={!category} onClick={() => setCategory("")}>Усі розділи</Chip>
          {CATEGORIES.map((item) => <Chip key={item.slug} active={category === item.slug} onClick={() => setCategory(item.slug)}>{item.title}</Chip>)}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Chip active={visibility === "all"} onClick={() => setVisibility("all")}>Усі</Chip>
          <Chip active={visibility === "on"} onClick={() => setVisibility("on")}>На вітрині</Chip>
          <Chip active={visibility === "off"} onClick={() => setVisibility("off")}>Сховані</Chip>
          <Chip active={stockMode === "all"} onClick={() => setStockMode("all")}>Будь-який залишок</Chip>
          <Chip active={stockMode === "in"} onClick={() => setStockMode("in")}>Є в наявності</Chip>
          <Chip active={stockMode === "out"} onClick={() => setStockMode("out")}>Немає</Chip>
          <Chip active={!geo} onClick={() => setGeo("")}>Усі гео</Chip>
          {geos.map((item) => <Chip key={item} active={geo === item} onClick={() => setGeo(item)}>{item}</Chip>)}
        </div>
        {details ? (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Ціна від">
              <Input type="number" min="0" step="0.01" value={priceMin} onChange={(event) => setPriceMin(event.target.value)} />
            </Field>
            <Field label="Ціна до">
              <Input type="number" min="0" step="0.01" value={priceMax} onChange={(event) => setPriceMax(event.target.value)} />
            </Field>
            <Field label="Мітка">
              <Input value={tag} onChange={(event) => setTag(event.target.value)} placeholder="KING" />
            </Field>
          </div>
        ) : null}
      </Card>

      <Card>
        {error ? <ErrorNote>{(error as Error).message}</ErrorNote> : null}
        {data && !rows.length ? <Empty>Нічого не знайдено за цими фільтрами.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-divider bg-inset/50 text-left text-[11px] font-medium text-faint">
                  <SortHead label="Назва" column="title" />
                  <SortHead label="Розділ" column="category" />
                  <SortHead label="Гео" column="geo" />
                  <SortHead label="Ціна" column="price" />
                  <SortHead label="Залишок" column="stock" />
                  <th className="px-5 py-3">На вітрині</th>
                  {write ? <th className="px-5 py-3" /> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Fragment key={row.id}>
                    <tr className="border-b border-divider last:border-0">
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
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <button type="button" className="cursor-pointer text-[13px] font-semibold text-accent" onClick={() => openOrder(row)}>Заявка</button>
                          <button type="button" className="ml-3 cursor-pointer text-[13px] font-semibold text-accent" onClick={() => openAccounts(row)}>Акаунти</button>
                          <button type="button" className="ml-3 cursor-pointer text-[13px] font-semibold text-accent" onClick={() => editingId === row.id ? setEditingId(null) : openEdit(row)}>Змінити</button>
                          <button type="button" className="ml-3 cursor-pointer text-[13px] text-faint" onClick={() => remove(row)}>Прибрати</button>
                        </td>
                      ) : null}
                    </tr>
                    {editingId === row.id ? (
                      <tr className="border-b border-divider bg-inset/40">
                        <td colSpan={write ? 7 : 6} className="px-5 py-4">
                          <Composer value={editForm} onChange={setEditForm} offers={data ?? []} exceptId={row.id} onSubmit={() => saveEdit(row)} submitLabel="Зберегти" error={editError} />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {orderFor ? (
        <Modal title={`Заявка · ${orderFor.title}`} onClose={() => setOrderFor(null)}>
          <p className="text-[13px] text-muted">Замовлення з’явиться в підменю «Замовлення». Залишок акаунтів поки не списується.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Кількість">
              <Input type="number" min="1" step="1" value={orderForm.qty} onChange={(event) => setOrderForm({ ...orderForm, qty: event.target.value })} />
            </Field>
            <Field label="Сума, USDT">
              <Input value={(Number(orderFor.price) * (Number(orderForm.qty) || 0)).toFixed(2)} readOnly />
            </Field>
          </div>
          <Field label="Покупець">
            <Input value={orderForm.buyer} onChange={(event) => setOrderForm({ ...orderForm, buyer: event.target.value })} placeholder="Ім’я або @telegram" />
          </Field>
          <Field label="Контакт">
            <Input value={orderForm.contact} onChange={(event) => setOrderForm({ ...orderForm, contact: event.target.value })} placeholder="Telegram id" />
          </Field>
          <Field label="Нотатка">
            <Textarea value={orderForm.note} onChange={(event) => setOrderForm({ ...orderForm, note: event.target.value })} />
          </Field>
          <ErrorNote>{orderError}</ErrorNote>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOrderFor(null)}>Скасувати</Button>
            <Button variant="primary" onClick={createOrder} disabled={Number(orderForm.qty) < 1}>Створити заявку</Button>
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
