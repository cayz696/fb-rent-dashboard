"use client";

import { useMemo, useState } from "react";
import { ProductCard } from "./cards";
import type { ShopProduct } from "./data";

export function CatalogView({ products }: { products: ShopProduct[] }) {
  const geos = useMemo(() => ["Все", ...Array.from(new Set(products.map((item) => item.geo)))], [products]);
  const [geo, setGeo] = useState("Все");
  const [stockOnly, setStockOnly] = useState(false);
  const [query, setQuery] = useState("");

  const items = products.filter((item) => {
    if (geo !== "Все" && item.geo !== geo) return false;
    if (stockOnly && item.stock <= 0) return false;
    const hay = `${item.title} ${item.tags.join(" ")}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Название, FP, BM, гео"
          className="h-11 w-full rounded-full border border-line-strong bg-inset px-4 text-[14px] outline-none placeholder:text-faint focus:border-accent sm:max-w-xs"
        />
        <button
          type="button"
          onClick={() => setStockOnly((value) => !value)}
          className={
            stockOnly
              ? "h-11 shrink-0 cursor-pointer rounded-full bg-accent px-4 text-[13px] font-semibold text-on-accent"
              : "h-11 shrink-0 cursor-pointer rounded-full border border-line-strong px-4 text-[13px] font-semibold text-muted"
          }
          aria-pressed={stockOnly}
        >
          Только в наличии
        </button>
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {geos.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setGeo(item)}
            className={
              item === geo
                ? "shrink-0 cursor-pointer rounded-full bg-main px-3 py-1.5 text-[13px] font-semibold text-bg"
                : "shrink-0 cursor-pointer rounded-full border border-line-strong px-3 py-1.5 text-[13px] font-semibold text-muted"
            }
          >
            {item}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center">
          <p className="text-[16px] font-semibold">В этой выборке пусто</p>
          <button
            type="button"
            className="mt-3 cursor-pointer text-[13px] text-accent"
            onClick={() => {
              setGeo("Все");
              setQuery("");
              setStockOnly(false);
            }}
          >
            Показать все позиции
          </button>
        </div>
      ) : (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <ProductCard key={item.slug} product={item} />
          ))}
        </div>
      )}
    </div>
  );
}
