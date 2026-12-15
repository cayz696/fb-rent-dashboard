import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyPanel } from "../../buy-panel";
import { ProductCard } from "../../cards";
import { categoryBySlug, money, productStory } from "../../data";
import { loadOffers } from "../../load";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = (await loadOffers()).find((item) => item.slug === slug);
  return { title: product ? `${product.title} — Skull Partners` : "Позиция" };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const offers = await loadOffers();
  const product = offers.find((item) => item.slug === slug);
  if (!product) notFound();
  const category = categoryBySlug(product.category);
  const related = offers.filter((item) => item.category === product.category && item.slug !== product.slug && item.stock > 0).slice(0, 3);
  const story = productStory(product);

  return (
    <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:pb-16 md:pt-10">
      <nav className="flex flex-wrap items-center gap-2 text-[13px] text-faint">
        <Link href="/shop" className="hover:text-main">Магазин</Link>
        <span>/</span>
        <Link href={`/shop/c/${product.category}`} className="hover:text-main">{category?.title}</Link>
      </nav>
      <div className="mt-5 grid items-start gap-6 md:grid-cols-[1.2fr_0.8fr]">
        <article className="min-w-0">
          <p className="text-[12px] uppercase tracking-[0.16em] text-faint">{product.geo}</p>
          <h1 className="mt-2 text-balance text-[30px] font-semibold leading-tight tracking-tight md:text-[42px]">{product.title}</h1>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {product.tags.map((tag) => (
              <span key={tag} className="rounded-full border border-line px-2.5 py-1 text-[12px] text-muted">{tag}</span>
            ))}
          </div>
          <ul className="mt-6 space-y-2.5">
            {story.map((line) => (
              <li key={line} className="flex gap-3 text-[14px] leading-relaxed text-muted">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[13px] text-faint">От {money(product.price)} USDT за штуку. Количество выбирается справа.</p>
        </article>
        <div className="md:sticky md:top-24">
          <BuyPanel product={product} />
        </div>
      </div>
      {related.length > 0 ? (
        <section className="mt-14">
          <h2 className="text-[22px] font-semibold tracking-tight">Рядом в разделе</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <ProductCard key={item.slug} product={item} />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
