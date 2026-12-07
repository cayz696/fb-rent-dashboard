import Link from "next/link";
import { PriceTape, ProductCard } from "./cards";
import { CATEGORIES } from "./data";
import { loadOffers } from "./load";

export const dynamic = "force-dynamic";

const FAQ = [
  {
    q: "Что приходит после оплаты?",
    a: "Файл order_номер.txt в чат Telegram. В каждой строке один аккаунт: логин, пароль, почта, пароль почты, ID профиля и секрет 2FA.",
  },
  {
    q: "Чем платить?",
    a: "USDT с баланса, привязанного к вашему Telegram ID. Счёт создаёт касса, повтор одного и того же платежа баланс не удваивает.",
  },
  {
    q: "Сколько ждать файл?",
    a: "Позиция в наличии списывается сразу, и файл уходит в тот же чат. Если штук не хватает, заказ не создаётся.",
  },
  {
    q: "Что с заменой?",
    a: "Проверьте вход в течение 24 часов. Если аккаунт не открылся по нашей вине, сумму возвращаем на баланс.",
  },
];

export default async function ShopHome() {
  const offers = await loadOffers();
  const ads = offers.filter((item) => item.category === "facebook-ads");
  const featured = ads.find((item) => item.stock > 0) ?? ads[0];
  const shelf = [...ads].sort((a, b) => b.stock - a.stock).slice(0, 6);
  return (
    <main>
      <section className="shop-hero mx-auto grid max-w-6xl items-end gap-10 px-4 pb-8 pt-10 md:grid-cols-[1.15fr_0.85fr] md:pb-14 md:pt-16">
        <div className="shop-hero-glow" aria-hidden />
        <div className="shop-rise relative">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-accent">Только Facebook</p>
          <h1 className="mt-3 max-w-xl text-[40px] font-semibold leading-[0.98] tracking-tight md:text-[68px]">
            Аккаунт приходит файлом
          </h1>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-muted">
            Выбираете позицию, платите USDT и забираете order_номер.txt в Telegram. На витрине гео, фарм и остаток. Логина до оплаты нет.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/shop/c/facebook-ads" className="inline-flex h-12 items-center justify-center rounded-full bg-accent px-5 text-[15px] font-semibold text-on-accent">
              Открыть каталог
            </Link>
            <Link href="#delivery" className="inline-flex h-12 items-center justify-center rounded-full border border-line-strong px-5 text-[15px] font-semibold">
              Как выглядит файл
            </Link>
          </div>
        </div>
        {featured ? (
        <Link href={`/shop/p/${featured.slug}`} className="shop-card shop-rise relative block min-h-0" style={{ animationDelay: "80ms" }}>
          <div className="flex items-center justify-between text-[12px] text-faint">
            <span>{featured.stock > 0 ? "Сейчас в наличии" : "Позиция каталога"}</span>
            <span className={featured.stock > 0 ? "text-success" : "text-faint"}>{featured.stock > 0 ? `${featured.stock} шт.` : "нет в наличии"}</span>
          </div>
          <h2 className="mt-4 text-[26px] font-semibold leading-tight tracking-tight">{featured.title}</h2>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {featured.tags.map((tag) => (
              <span key={tag} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">{tag}</span>
            ))}
          </div>
          <div className="mt-8 rounded-2xl border border-line bg-inset px-3 py-3">
            <div className="text-[11px] uppercase tracking-[0.14em] text-faint">Файл после оплаты</div>
            <div className="mt-1 font-mono text-[13px] text-accent-light">order_18421.txt</div>
          </div>
        </Link>
        ) : null}
      </section>

      <PriceTape products={ads} />

      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-[28px] font-semibold tracking-tight">Разделы</h2>
        </div>
        <div className="mt-5 flex gap-3 overflow-x-auto pb-1 md:grid md:grid-cols-5 md:overflow-visible">
          {CATEGORIES.map((category) => {
            const rows = offers.filter((item) => item.category === category.slug);
            const ready = rows.filter((item) => item.stock > 0).length;
            return (
              <Link
                key={category.slug}
                href={`/shop/c/${category.slug}`}
                className="min-w-[180px] rounded-2xl border border-line bg-surface px-4 py-4 md:min-w-0"
              >
                <div className="text-[18px] font-semibold tracking-tight">{category.title}</div>
                <p className="mt-1 text-[13px] text-muted">{category.text}</p>
                <p className="mt-4 font-mono text-[12px] text-accent-light">{rows.length} позиций{ready ? ` · ${ready} в наличии` : ""}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-14">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-[28px] font-semibold tracking-tight">Facebook ADS</h2>
            <p className="mt-1 text-[14px] text-muted">Гео, цена и состав. Остаток обновляется из дашборда.</p>
          </div>
          <Link href="/shop/c/facebook-ads" className="shrink-0 text-[13px] font-semibold text-accent">
            Все
          </Link>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shelf.map((product) => (
            <ProductCard key={product.slug} product={product} />
          ))}
        </div>
      </section>

      <section id="delivery" className="border-t border-divider">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-2 md:items-center">
          <div>
            <h2 className="text-[32px] font-semibold leading-tight tracking-tight">Один файл на заказ</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">
              Сколько штук купили, столько строк в файле. Пароли не лежат на странице и не светятся в каталоге.
            </p>
            <ol className="mt-6 space-y-3 text-[14px]">
              {[
                "Входите через Telegram, баланс сидит на вашем ID.",
                "Пополняете USDT. Касса сама видит платёж.",
                "Берёте позицию и количество. Остаток списывается сразу.",
                "Бот присылает order_номер.txt документом.",
              ].map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="font-mono text-[12px] text-accent">{String(index + 1).padStart(2, "0")}</span>
                  <span className="text-muted">{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="shop-file p-4">
            <div className="flex items-center gap-2 border-b border-divider pb-3">
              <span className="size-2.5 rounded-full bg-[#ef6b5a]" />
              <span className="size-2.5 rounded-full bg-[#e8a23a]" />
              <span className="size-2.5 rounded-full bg-[#3dd68c]" />
              <span className="ml-2 font-mono text-[12px] text-faint">order_18421.txt</span>
            </div>
            <div className="mt-4 space-y-2 font-mono text-[12px] leading-relaxed text-muted sm:text-[13px]">
              {[
                "login:••••••:mail:••••••:6159••••:••••",
                "login:••••••:mail:••••••:6158••••:••••",
                "login:••••••:mail:••••••:6157••••:••••",
              ].map((line) => (
                <p key={line} className="truncate">
                  {line}
                </p>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="faq" className="border-t border-divider">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-[28px] font-semibold tracking-tight">Вопросы</h2>
          <div className="mt-4 divide-y divide-divider border-y border-divider">
            {FAQ.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold">
                  {item.q}
                  <span className="text-faint transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
