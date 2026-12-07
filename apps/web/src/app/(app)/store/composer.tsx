"use client";

import { useId } from "react";
import { Button, ErrorNote, Field, Input, Select } from "@/components/ui";
import { BASES, buildShopTitle, CATEGORIES, GEOS, titleClash, type NameDraft } from "./names";

export type ComposerValue = NameDraft & {
  title: string;
  category: string;
  geo: string;
  price: string;
  tags: string;
  active: boolean;
};

export function emptyComposer(): ComposerValue {
  return {
    title: "",
    category: "facebook-ads",
    geo: "Украина",
    price: "",
    tags: "",
    active: true,
    flag: "🇺🇦",
    base: "FB",
    days: "14",
    sim: "no",
    fp: true,
    bm: "",
    rk: "",
    twofa: false,
    mail: false,
    years: "",
  };
}

export function Composer({
  value,
  onChange,
  offers,
  exceptId,
  onSubmit,
  submitLabel,
  error,
}: {
  value: ComposerValue;
  onChange: (next: ComposerValue) => void;
  offers: { id: string; title: string }[];
  exceptId?: string;
  onSubmit: () => void;
  submitLabel: string;
  error: string;
}) {
  const listId = useId();
  const clash = titleClash(value.title, offers, exceptId);
  const set = (patch: Partial<ComposerValue>) => onChange({ ...value, ...patch });

  function generate() {
    set({
      title: buildShopTitle(value),
      tags: value.tags,
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field label="Розділ">
          <Select value={value.category} onChange={(event) => {
            const category = event.target.value;
            const base = CATEGORIES.find((item) => item.slug === category)?.base ?? value.base;
            set({ category, base, fp: category === "facebook-ads" ? value.fp : category === "fp" });
          }}>
            {CATEGORIES.map((item) => <option key={item.slug} value={item.slug}>{item.title}</option>)}
          </Select>
        </Field>
        <Field label="Гео">
          <Input value={value.geo} onChange={(event) => set({ geo: event.target.value })} list={listId} />
        </Field>
        <Field label="Ціна, USDT">
          <Input type="number" min="0.01" step="0.01" value={value.price} onChange={(event) => set({ price: event.target.value })} />
        </Field>
        <Field label="Прапор">
          <Select value={value.flag} onChange={(event) => {
            const flag = event.target.value;
            const preset = GEOS.find((item) => item.flag === flag && item.geo);
            set({ flag, geo: preset?.geo || value.geo });
          }}>
            {GEOS.filter((item) => item.flag || item.key === "other").map((item) => (
              <option key={item.key} value={item.flag}>{item.flag ? `${item.flag} ${item.label}` : "Без прапора"}</option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Field label="Основа">
          <Select value={value.base} onChange={(event) => set({ base: event.target.value })}>
            {BASES.map((item) => <option key={item}>{item}</option>)}
          </Select>
        </Field>
        <Field label="Дні фарму">
          <Input value={value.days} onChange={(event) => set({ days: event.target.value })} placeholder="14" />
        </Field>
        <Field label="SIM">
          <Select value={value.sim} onChange={(event) => set({ sim: event.target.value as ComposerValue["sim"] })}>
            <option value="">не вказувати</option>
            <option value="no">БЕЗ SIM</option>
            <option value="yes">+ SIM</option>
          </Select>
        </Field>
        <Field label="BM, шт.">
          <Input value={value.bm} onChange={(event) => set({ bm: event.target.value })} placeholder="1" />
        </Field>
        <Field label="РК, шт.">
          <Input value={value.rk} onChange={(event) => set({ rk: event.target.value })} placeholder="5" />
        </Field>
        <Field label="Роки">
          <Input value={value.years} onChange={(event) => set({ years: event.target.value })} placeholder="2024–2025" />
        </Field>
      </div>
      <div className="flex flex-wrap gap-4 text-[13px]">
        <label className="flex items-center gap-2"><input type="checkbox" checked={value.fp} onChange={(event) => set({ fp: event.target.checked })} />FP</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={value.twofa} onChange={(event) => set({ twofa: event.target.checked })} />2FA</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={value.mail} onChange={(event) => set({ mail: event.target.checked })} />Пошта</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={value.active} onChange={(event) => set({ active: event.target.checked })} />На вітрині</label>
      </div>
      <Field label="Назва на вітрині">
        <div className="flex gap-2">
          <Input value={value.title} onChange={(event) => set({ title: event.target.value })} />
          <Button type="button" onClick={generate}>Автоназва</Button>
        </div>
      </Field>
      <Field label="Мітки через кому">
        <Input value={value.tags} onChange={(event) => set({ tags: event.target.value })} placeholder="KING, FP, без сим" />
      </Field>
      {clash ? <ErrorNote>{`Така назва вже є: ${clash.title}`}</ErrorNote> : null}
      <ErrorNote>{error}</ErrorNote>
      <div className="flex justify-end">
        <Button variant="primary" onClick={onSubmit} disabled={Boolean(clash) || value.title.trim().length < 2 || value.geo.trim().length < 2 || Number(value.price) <= 0}>
          {submitLabel}
        </Button>
      </div>
      <datalist id={listId}>
        {GEOS.filter((item) => item.geo).map((item) => <option key={item.key} value={item.geo} />)}
      </datalist>
    </div>
  );
}
