import { ArrowRight, ChevronDown, FileText, ShieldCheck, Sparkles, Zap } from "lucide-react";
import Link from "next/link";
import { PriceTape, ProductCard } from "./cards";
import { CATEGORIES } from "./data";
import { loadOffers } from "./load";

export const dynamic = "force-dynamic";

const FAQ = [
  {
    q: "Что приходит после оплаты?",
    a: "Файл order_номер.txt в чат Telegram и в личный кабинет. В каждой строке один аккаунт: логин, пароль, почта, пароль почты, ID профиля и секрет 2FA.",
  },
  {
    q: "Чем платить?",
    a: "USDT с баланса, привязанного к вашему Telegram ID. Пополнение идёт напрямую на кошелёк (TRC-20 / TON / BEP-20) по уникальной сумме с автоматическим зачислением.",
  },
  {
    q: "Сколько ждать файл?",
    a: "Позиция в наличии списывается атомарно за секунду, и файл сразу уходит в чат с ботом. Если штук не хватает, баланс не списывается.",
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
  const totalReady = offers.reduce((acc, item) => acc + Math.max(0, item.stock), 0);

  return (
    <main>
      <section className="shop-hero mx-auto max-w-6xl px-4 pb-10 pt-8 md:pb-16 md:pt-14">
        <div className="shop-hero-bg" aria-hidden>
          <div className="shop-grid-overlay" />
          <div className="shop-orb shop-orb-1" />
          <div className="shop-orb shop-orb-2" />
        </div>

        <div className="relative z-10 grid items-end gap-8 md:grid-cols-[1.15fr_0.85fr]">
          <div className="shop-rise min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-light">
              <span className="shop-pulse-dot !size-1.5" />
              Только Facebook · {totalReady} шт. на складе
            </div>
            <h1 className="shop-gradient-text mt-4 max-w-xl text-[38px] font-semibold leading-[1.0] tracking-tight md:text-[66px]">
              Аккаунт приходит файлом за секунду
            </h1>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted md:text-[16px]">
              Выбираете позицию, платите USDT с баланса и мгновенно забираете <span className="font-mono text-main">order_номер.txt</span> в Telegram. Логины до оплаты скрыты.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/shop/c/facebook-ads"
                className="shop-btn-primary inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold"
              >
                Открыть каталог
                <ArrowRight size={16} />
              </Link>
              <Link
                href="#delivery"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-line-strong bg-surface/60 px-6 text-[15px] font-semibold backdrop-blur-md transition-colors hover:border-accent"
              >
                <FileText size={16} className="text-accent" />
                Как выглядит файл
              </Link>
            </div>

            <div className="mt-7 grid grid-cols-3 gap-2.5 sm:max-w-md">
              <div className="rounded-2xl border border-line bg-surface/70 px-3 py-2.5 backdrop-blur-md">
                <div className="flex items-center gap-1.5 text-[11px] text-faint">
                  <Zap size={12} className="text-accent" /> Выдача
                </div>
                <div className="mt-1 font-mono text-[14px] font-semibold">~1 сек</div>
              </div>
              <div className="rounded-2xl border border-line bg-surface/70 px-3 py-2.5 backdrop-blur-md">
                <div className="flex items-center gap-1.5 text-[11px] text-faint">
                  <Sparkles size={12} className="text-accent" /> Оплата
                </div>
                <div className="mt-1 font-mono text-[14px] font-semibold">USDT</div>
              </div>
              <div className="rounded-2xl border border-line bg-surface/70 px-3 py-2.5 backdrop-blur-md">
                <div className="flex items-center gap-1.5 text-[11px] text-faint">
                  <ShieldCheck size={12} className="text-success" /> Гарантия
                </div>
                <div className="mt-1 font-mono text-[14px] font-semibold">24 часа</div>
              </div>
            </div>
          </div>

          {featured ? (
            <Link
              href={`/shop/p/${featured.slug}`}
              className="shop-card shop-rise relative block min-h-0"
              style={{ animationDelay: "90ms" }}
            >
              <div className="relative z-10 flex items-center justify-between text-[12px]">
                <span className="text-faint">{featured.stock > 0 ? "Хит в наличии" : "Позиция каталога"}</span>
                <span className={`inline-flex items-center gap-1.5 font-semibold ${featured.stock > 0 ? "text-success" : "text-faint"}`}>
                  {featured.stock > 0 ? <span className="shop-pulse-dot !size-1.5" /> : null}
                  {featured.stock > 0 ? `${featured.stock} шт.` : "нет в наличии"}
                </span>
              </div>
              <h2 className="relative z-10 mt-4 text-[24px] font-semibold leading-tight tracking-tight md:text-[26px]">
                {featured.title}
              </h2>
              <div className="relative z-10 mt-4 flex flex-wrap gap-1.5">
                {featured.tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-line bg-inset/70 px-2.5 py-0.5 text-[11px] text-muted">
                    {tag}
                  </span>
                ))}
              </div>
              <div className="relative z-10 mt-6 flex items-baseline justify-between">
                <span className="font-mono text-[28px] font-semibold text-accent-light">{featured.price.toFixed(2)} USDT</span>
                <span className="text-[12px] text-faint">за 1 шт.</span>
              </div>
              <div className="relative z-10 mt-5 rounded-2xl border border-line bg-inset/90 px-3.5 py-3">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-faint">
                  <span>Файл после оплаты</span>
                  <span className="text-success">Telegram Bot</span>
                </div>
                <div className="mt-1 font-mono text-[13px] text-accent-light">order_18421.txt</div>
              </div>
            </Link>
          ) : null}
        </div>
      </section>

      <PriceTape products={ads} />

      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-[26px] font-semibold tracking-tight md:text-[28px]">Разделы</h2>
          <Link href="/shop/c/facebook-ads" className="text-[13px] font-medium text-accent-light hover:underline">
            Все позиции →
          </Link>
        </div>
        <div className="mt-5 flex gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-5 md:overflow-visible">
          {CATEGORIES.map((category, index) => {
            const rows = offers.filter((item) => item.category === category.slug);
            const ready = rows.filter((item) => item.stock > 0).length;
            return (
              <Link
                key={category.slug}
                href={`/shop/c/${category.slug}`}
                className="shop-cat-card shop-rise min-w-[185px] px-4 py-4 md:min-w-0"
                style={{ animationDelay: `${index * 55}ms` }}
              >
                <div className="text-[17px] font-semibold tracking-tight">{category.title}</div>
                <p className="mt-1 text-[13px] text-muted">{category.text}</p>
                <p className="mt-4 font-mono text-[12px] text-accent-light">
                  {rows.length} поз.{ready ? ` · ${ready} в наличии` : ""}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-14">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-[26px] font-semibold tracking-tight md:text-[28px]">Витрина Facebook ADS</h2>
            <p className="mt-1 text-[14px] text-muted">Актуальные остатки обновляются в реальном времени.</p>
          </div>
          <Link href="/shop/c/facebook-ads" className="hidden text-[13px] font-semibold text-accent-light hover:underline sm:inline">
            Открыть весь раздел →
          </Link>
        </div>
        <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {shelf.map((item, idx) => (
            <ProductCard key={item.slug} product={item} index={idx} />
          ))}
        </div>
      </section>

      <section id="delivery" className="mx-auto max-w-6xl px-4 pb-14">
        <div className="shop-file p-4 sm:p-6 md:p-8">
          <div className="grid gap-5 md:grid-cols-[0.9fr_1.1fr] md:items-center md:gap-6">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Автовыдача в Telegram</p>
              <h2 className="mt-2 text-[22px] font-semibold tracking-tight sm:text-[26px] md:text-[30px]">Как выглядит файл заказа</h2>
              <p className="mt-2.5 text-[14px] leading-relaxed text-muted">
                После списания с баланса бот мгновенно присылает <span className="font-mono text-main">order_номер.txt</span>. Каждая строка — один аккаунт, поля разделены двоеточием.
              </p>
            </div>
            <div className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-line bg-bg/90 p-3.5 font-mono text-[12px] leading-relaxed sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-divider pb-2 text-[11px] text-faint">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="size-2.5 shrink-0 rounded-full bg-red-400/80" />
                  <span className="size-2.5 shrink-0 rounded-full bg-amber-400/80" />
                  <span className="size-2.5 shrink-0 rounded-full bg-emerald-400/80" />
                  <span className="ml-1 truncate text-accent-light">order_18421.txt</span>
                </span>
                <span className="shrink-0">UTF-8</span>
              </div>
              <div className="break-all text-muted">
                <span className="text-main">fb_user_01</span>:
                <span className="text-accent-light">P@ss9921</span>:
                <span className="shop-code-blue">mail01@gmx.net</span>:
                <span className="shop-code-cyan">MailPass7</span>:
                <span className="text-success">100084920194821</span>:
                <span className="shop-code-purple">JBSWY3DPEHPK3PXP</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 font-sans text-[11px] font-medium">
                <span className="rounded-full border border-line px-2 py-0.5 text-main">1. логин</span>
                <span className="rounded-full border border-line px-2 py-0.5 text-accent-light">2. пароль</span>
                <span className="rounded-full border border-line px-2 py-0.5 shop-code-blue">3. почта</span>
                <span className="rounded-full border border-line px-2 py-0.5 shop-code-cyan">4. пароль почты</span>
                <span className="rounded-full border border-line px-2 py-0.5 text-success">5. FB ID</span>
                <span className="rounded-full border border-line px-2 py-0.5 shop-code-purple">6. 2FA секрет</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="text-[26px] font-semibold tracking-tight md:text-[28px]">Частые вопросы</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {FAQ.map((item) => (
            <details key={item.q} className="group rounded-2xl border border-line bg-surface p-5 transition-colors open:border-accent/40">
              <summary className="flex cursor-pointer items-center justify-between gap-3 text-[15px] font-semibold">
                <span>{item.q}</span>
                <ChevronDown size={16} className="shrink-0 text-faint transition-transform duration-200 group-open:rotate-180 group-open:text-accent" />
              </summary>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
