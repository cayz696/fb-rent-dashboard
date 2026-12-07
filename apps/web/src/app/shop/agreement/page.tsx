import type { Metadata } from "next";

export const metadata: Metadata = { title: "Соглашение — Skull Partners" };

export default function AgreementPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-[36px] font-semibold tracking-tight">Соглашение</h1>
      <div className="mt-6 space-y-4 text-[15px] leading-relaxed text-muted">
        <p>Магазин продаёт только аккаунты Facebook. Оплата идёт в USDT с баланса Telegram ID, с которого вы вошли.</p>
        <p>После оплаты бот отправляет файл заказа. В файле по одной строке на аккаунт. Эти данные не показываются в каталоге.</p>
        <p>Проверьте вход в течение 24 часов. Если аккаунт не открылся по вине магазина, сумма возвращается на тот же баланс.</p>
        <p>Повторное уведомление об одном платеже не зачисляет деньги второй раз. Заказ не создаётся, если на балансе меньше цены или позиция закончилась.</p>
      </div>
    </main>
  );
}
