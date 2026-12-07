import type { Metadata } from "next";

export const metadata: Metadata = { title: "Политика — Skull Partners" };

export default function PolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-[36px] font-semibold tracking-tight">Политика</h1>
      <div className="mt-6 space-y-4 text-[15px] leading-relaxed text-muted">
        <p>Для входа магазин берёт Telegram ID. Это идентификатор покупателя, к нему привязан баланс и история заказов.</p>
        <p>Пароли аккаунтов хранятся отдельно от витрины и отдаются только в файл заказа после оплаты. В каталоге их нет.</p>
        <p>Платёж принимается от кассы, а не со страницы браузера. Сообщение «я оплатил» баланс не меняет.</p>
      </div>
    </main>
  );
}
