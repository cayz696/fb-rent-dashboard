"use client";

import { useState } from "react";
import { money, type ShopProduct } from "./data";
import { ShopPortal, useShopLogin } from "./shell";

export function BuyPanel({ product }: { product: ShopProduct }) {
  const openLogin = useShopLogin();
  const live = product.stock > 0;
  const [qty, setQty] = useState(1);
  const total = product.price * qty;

  function setSafe(next: number) {
    if (!live) return;
    setQty(Math.min(product.stock, Math.max(1, next)));
  }

  return (
    <>
      <aside className="rounded-[24px] border border-line-strong bg-surface p-5">
        <div className="text-[12px] uppercase tracking-[0.16em] text-faint">Цена за 1 шт.</div>
        <div className="mt-2 font-mono text-[42px] font-semibold leading-none tracking-tight">{money(product.price)}</div>
        <div className="mt-1 text-[13px] text-muted">USDT</div>
        <p className={`mt-4 text-[14px] ${live ? "text-success" : "text-faint"}`}>
          {live ? `В наличии ${product.stock} шт.` : "Сейчас нет в наличии"}
        </p>
        <div className="mt-5 flex items-center justify-between rounded-full border border-line px-2 py-1.5">
          <button type="button" className="size-10 cursor-pointer rounded-full text-[20px]" onClick={() => setSafe(qty - 1)} aria-label="Меньше">−</button>
          <span className="font-mono text-[16px]">{qty}</span>
          <button type="button" className="size-10 cursor-pointer rounded-full text-[20px]" onClick={() => setSafe(qty + 1)} aria-label="Больше">+</button>
        </div>
        <div className="mt-4 flex items-baseline justify-between">
          <span className="text-[13px] text-muted">К оплате</span>
          <span className="font-mono text-[20px] font-semibold">{money(total)} USDT</span>
        </div>
        <button
          type="button"
          disabled={!live}
          onClick={() => openLogin(true)}
          className="mt-4 hidden h-12 w-full cursor-pointer items-center justify-center rounded-full bg-accent text-[15px] font-semibold text-on-accent disabled:cursor-not-allowed disabled:opacity-40 md:inline-flex"
        >
          {live ? "Купить" : "Нет в наличии"}
        </button>
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          Файл придёт в Telegram после списания с баланса. Логин на витрине не показывается.
        </p>
      </aside>
      <ShopPortal>
      <div className="shop-root shop-float">
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg p-3 text-main md:hidden" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
        <div className="flex items-center gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[18px] font-semibold leading-none">{money(total)}</div>
            <div className="mt-1 text-[11px] text-faint">{qty} шт. · USDT</div>
          </div>
          <button
            type="button"
            disabled={!live}
            onClick={() => openLogin(true)}
            className="ml-auto inline-flex h-11 min-w-36 cursor-pointer items-center justify-center rounded-full bg-accent px-4 text-[14px] font-semibold text-on-accent disabled:opacity-40"
          >
            {live ? "Купить" : "Нет в наличии"}
          </button>
        </div>
      </div>
      </div>
      </ShopPortal>
    </>
  );
}
