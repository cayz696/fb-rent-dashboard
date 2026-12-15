"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { Button, Card, ErrorNote, Field, Input, PageHeader, Select } from "@/components/ui";
import { api, fetcher } from "@/lib/api";
import { canWrite, useMe } from "@/lib/session";
import { StoreNav } from "../nav";

type ShopSettings = {
  wallet_trc20: string;
  wallet_bep20: string;
  wallet_ton: string;
  default_network: string;
  min_deposit: number;
  deposit_ttl_minutes: number;
  support_handle: string;
  bot_username: string;
  webapp_url: string;
  low_stock_threshold: number;
  notify_restock: boolean;
  bot_configured: boolean;
};

export default function StoreSettingsPage() {
  const { user } = useMe();
  const write = canWrite(user);
  const { data, mutate } = useSWR<ShopSettings>("/api/shop/settings", fetcher);
  const [form, setForm] = useState<ShopSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (data && !form) setForm(data);
  }, [data, form]);

  async function save() {
    if (!form) return;
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      const updated = await api<ShopSettings>("/shop/settings", {
        method: "PATCH",
        body: {
          wallet_trc20: form.wallet_trc20,
          wallet_bep20: form.wallet_bep20,
          wallet_ton: form.wallet_ton,
          default_network: form.default_network,
          min_deposit: Number(form.min_deposit),
          deposit_ttl_minutes: Number(form.deposit_ttl_minutes),
          support_handle: form.support_handle,
          bot_username: form.bot_username,
          webapp_url: form.webapp_url,
          low_stock_threshold: Number(form.low_stock_threshold),
          notify_restock: Boolean(form.notify_restock),
        },
      });
      setForm(updated);
      mutate(updated, false);
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <StoreNav />
      <PageHeader
        title="Налаштування магазину та гаманця USDT"
        sub="Адреси для прямого прийому USDT, Telegram-бот і параметри Mini App."
      />

      {form ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-4 p-5">
            <div className="text-[15px] font-semibold">Власні гаманці USDT</div>
            <Field label="USDT TRC-20 (Tron)">
              <Input value={form.wallet_trc20} onChange={(e) => setForm({ ...form, wallet_trc20: e.target.value })} placeholder="T..." />
            </Field>
            <Field label="USDT TON">
              <Input value={form.wallet_ton} onChange={(e) => setForm({ ...form, wallet_ton: e.target.value })} placeholder="UQ... / EQ..." />
            </Field>
            <Field label="USDT BEP-20 (BSC)">
              <Input value={form.wallet_bep20} onChange={(e) => setForm({ ...form, wallet_bep20: e.target.value })} placeholder="0x..." />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Основна мережа">
                <Select value={form.default_network} onChange={(e) => setForm({ ...form, default_network: e.target.value })}>
                  <option value="TRC20">TRC-20</option>
                  <option value="TON">TON</option>
                  <option value="BEP20">BEP-20</option>
                </Select>
              </Field>
              <Field label="Мін. поповнення ($)">
                <Input type="number" min="1" value={form.min_deposit} onChange={(e) => setForm({ ...form, min_deposit: Number(e.target.value) })} />
              </Field>
              <Field label="TTL рахунку (хв)">
                <Input type="number" min="10" max="180" value={form.deposit_ttl_minutes} onChange={(e) => setForm({ ...form, deposit_ttl_minutes: Number(e.target.value) })} />
              </Field>
            </div>
          </Card>

          <Card className="space-y-4 p-5">
            <div className="flex items-center justify-between">
              <div className="text-[15px] font-semibold">Telegram Bot та Mini App</div>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${form.bot_configured ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-300"}`}>
                {form.bot_configured ? "SHOP_BOT_TOKEN підключено" : "Токен не задано в .env"}
              </span>
            </div>
            <Field label="Username бота (без @)">
              <Input value={form.bot_username} onChange={(e) => setForm({ ...form, bot_username: e.target.value })} placeholder="skull_partners_bot" />
            </Field>
            <Field label="HTTPS URL Mini App (/shop)">
              <Input value={form.webapp_url} onChange={(e) => setForm({ ...form, webapp_url: e.target.value })} placeholder="https://shop.yourdomain.com/shop" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Контакт підтримки (без @)">
                <Input value={form.support_handle} onChange={(e) => setForm({ ...form, support_handle: e.target.value })} placeholder="skull_support" />
              </Field>
              <Field label="Поріг низького залишку (шт.)">
                <Input type="number" min="0" value={form.low_stock_threshold} onChange={(e) => setForm({ ...form, low_stock_threshold: Number(e.target.value) })} />
              </Field>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-muted">
              <input
                type="checkbox"
                checked={form.notify_restock ?? true}
                onChange={(e) => setForm({ ...form, notify_restock: e.target.checked })}
                className="size-4 accent-amber-500"
              />
              <span>Сповіщати клієнтів у Telegram-боті про нові акаунти на складі</span>
            </label>
            <ErrorNote>{error}</ErrorNote>
            {saved ? <p className="text-[13px] text-emerald-400">Налаштування збережено.</p> : null}
            {write ? (
              <div className="flex justify-end pt-2">
                <Button variant="primary" onClick={save} disabled={saving}>
                  {saving ? "Збереження…" : "Зберегти налаштування"}
                </Button>
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}
    </>
  );
}
