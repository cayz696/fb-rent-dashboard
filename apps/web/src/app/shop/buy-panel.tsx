"use client";

import { Check, Download, Loader2, Send, ShieldCheck, Sparkles, Wallet, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { money, type ShopProduct } from "./data";
import { ShopPortal, useShop, type ShopOrderItem } from "./shell";

export function BuyPanel({ product }: { product: ShopProduct }) {
  const router = useRouter();
  const { customer, isMiniApp, openLogin, openTopup, closeMiniApp, refreshCustomer, haptic } = useShop();
  const live = product.stock > 0;
  const [qty, setQty] = useState(1);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState("");
  const [doneOrder, setDoneOrder] = useState<ShopOrderItem | null>(null);
  const total = product.price * qty;

  function setSafe(next: number) {
    if (!live) return;
    haptic("light");
    setQty(Math.min(product.stock, Math.max(1, next)));
  }

  async function handleBuy() {
    setError("");
    if (!live) return;
    if (!customer) {
      openLogin();
      return;
    }
    if (!product.id) {
      setError("Эта позиция работает в демо-режиме (БД не подключена).");
      return;
    }
    if (customer.balance < total) {
      haptic("error");
      openTopup(Math.max(5, Math.ceil(total - customer.balance)));
      return;
    }

    setBuying(true);
    haptic("medium");
    try {
      const res = await fetch("/api/shop/checkout", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offer_id: product.id, qty }),
      });
      const data = await res.json();
      if (!res.ok) {
        haptic("error");
        if (res.status === 402) {
          openTopup(Math.max(5, Math.ceil(total - customer.balance)));
          return;
        }
        throw new Error(data.detail || "Не удалось оформить заказ");
      }
      setDoneOrder(data.order as ShopOrderItem);
      haptic("success");
      await refreshCustomer();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBuying(false);
    }
  }

  const missing = customer && customer.balance < total ? total - customer.balance : 0;

  return (
    <>
      <aside className="rounded-[24px] border border-line-strong bg-surface p-5 shadow-xl">
        <div className="flex items-center justify-between text-[12px]">
          <span className="uppercase tracking-[0.16em] text-faint">Цена за 1 шт.</span>
          <span className={`inline-flex items-center gap-1.5 font-medium ${live ? "text-success" : "text-faint"}`}>
            {live ? <span className="shop-pulse-dot !size-1.5" /> : null}
            {live ? `В наличии ${product.stock} шт.` : "Нет в наличии"}
          </span>
        </div>

        <div className="mt-2.5 flex items-baseline gap-2">
          <div className="font-mono text-[44px] font-semibold leading-none tracking-tight">{money(product.price)}</div>
          <span className="text-[14px] font-medium text-accent-light">USDT</span>
        </div>

        <div className="mt-5 flex items-center justify-between rounded-full border border-line-strong bg-inset px-2 py-1.5">
          <button
            type="button"
            className="size-10 cursor-pointer rounded-full text-[20px] transition-colors hover:bg-surface active:scale-90"
            onClick={() => setSafe(qty - 1)}
            aria-label="Меньше"
          >
            −
          </button>
          <span className="font-mono text-[17px] font-semibold">{qty} шт.</span>
          <button
            type="button"
            className="size-10 cursor-pointer rounded-full text-[20px] transition-colors hover:bg-surface active:scale-90"
            onClick={() => setSafe(qty + 1)}
            aria-label="Больше"
          >
            +
          </button>
        </div>

        <div className="mt-4 flex items-baseline justify-between">
          <span className="text-[13px] text-muted">К оплате</span>
          <span className="font-mono text-[22px] font-semibold">{money(total)} USDT</span>
        </div>

        {customer ? (
          <div className="mt-2 flex items-center justify-between text-[12px]">
            <span className="text-faint">Ваш баланс</span>
            <span className={missing > 0 ? "font-mono text-accent-light" : "font-mono text-success"}>
              {customer.balance.toFixed(2)} USDT
            </span>
          </div>
        ) : null}

        {error ? <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">{error}</p> : null}

        <button
          type="button"
          disabled={!live || buying}
          onClick={handleBuy}
          className="shop-btn-primary mt-5 hidden h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 md:inline-flex"
        >
          {buying ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Выдаём аккаунты…
            </>
          ) : !live ? (
            "Нет в наличии"
          ) : missing > 0 ? (
            <>
              <Wallet size={16} /> Пополнить на {missing.toFixed(2)} USDT
            </>
          ) : (
            <>
              <Sparkles size={16} /> Купить за {money(total)} USDT
            </>
          )}
        </button>

        <div className="mt-4 flex items-start gap-2 text-[12px] leading-relaxed text-faint">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-accent" />
          <span>Файл order_номер.txt сразу придёт в Telegram и будет доступен для скачивания в «Моих заказах».</span>
        </div>
      </aside>

      {/* Mobile sticky buy bar (above bottom tab bar) */}
      <ShopPortal>
        <div className="shop-root shop-float">
          <div
            className="fixed inset-x-3 z-30 rounded-2xl border border-line-strong bg-surface/95 p-3 text-main shadow-2xl backdrop-blur-xl md:hidden"
            style={{ bottom: "calc(78px + env(safe-area-inset-bottom))" }}
          >
            <div className="flex items-center gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[19px] font-semibold leading-none">{money(total)} USDT</div>
                <div className="mt-1 text-[11px] text-faint">
                  {qty} шт.{missing > 0 ? ` · не хватает ${missing.toFixed(2)}$` : ""}
                </div>
              </div>
              <button
                type="button"
                disabled={!live || buying}
                onClick={handleBuy}
                className="shop-btn-primary ml-auto inline-flex h-11 min-w-36 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold disabled:opacity-40"
              >
                {buying ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : !live ? (
                  "Нет в наличии"
                ) : missing > 0 ? (
                  "Пополнить"
                ) : (
                  "Купить"
                )}
              </button>
            </div>
          </div>
        </div>
      </ShopPortal>

      {/* Order success modal */}
      {doneOrder ? (
        <ShopPortal>
          <div className="shop-root shop-float">
            <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
              <button type="button" aria-label="Закрыть" className="absolute inset-0 cursor-pointer bg-black/75 backdrop-blur-sm" onClick={() => setDoneOrder(null)} />
              <div className="shop-modal relative w-full max-w-md rounded-t-3xl border border-line-strong bg-surface p-6 text-center sm:rounded-3xl">
                <button
                  type="button"
                  onClick={() => setDoneOrder(null)}
                  className="absolute right-4 top-4 inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-line text-muted"
                >
                  <X size={15} />
                </button>
                <div className="shop-success-ring mx-auto flex size-16 items-center justify-center rounded-full bg-success/15 text-success">
                  <Check size={32} />
                </div>
                <p className="mt-4 font-mono text-[12px] uppercase tracking-[0.16em] text-accent">
                  Заказ #{doneOrder.order_number ?? doneOrder.id.slice(0, 6)}
                </p>
                <h3 className="mt-1 text-[22px] font-semibold">Аккаунты выданы!</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-muted">
                  {doneOrder.delivery_status === "sent"
                    ? `Файл order_${doneOrder.order_number ?? "file"}.txt уже отправлен в чат с ботом.`
                    : isMiniApp
                      ? "Заказ оплачен. Нажмите «Мои заказы», чтобы повторно отправить файл в чат с ботом."
                      : "Заказ оплачен. Вы можете скачать файл прямо сейчас кнопкой ниже."}
                </p>
                <div className="mt-5 flex flex-col gap-2.5">
                  {isMiniApp ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDoneOrder(null);
                        closeMiniApp();
                      }}
                      className="shop-btn-primary inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-[15px] font-semibold"
                    >
                      <Send size={16} /> Перейти в чат к файлу
                    </button>
                  ) : (
                    <a
                      href={`/api/shop/me/orders/${doneOrder.id}/file`}
                      download={`order_${doneOrder.order_number ?? "file"}.txt`}
                      className="shop-btn-primary inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold"
                    >
                      <Download size={16} /> Скачать order_{doneOrder.order_number ?? "file"}.txt
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setDoneOrder(null)}
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center text-[13px] text-faint hover:text-main"
                  >
                    Продолжить покупки
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ShopPortal>
      ) : null}
    </>
  );
}
