import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogView } from "../../catalog-view";
import { CATEGORIES, categoryBySlug } from "../../data";
import { loadOffers } from "../../load";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const category = categoryBySlug(slug);
  return { title: category ? `${category.title} — Skull Partners` : "Каталог" };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const category = categoryBySlug(slug);
  if (!category) notFound();
  const products = (await loadOffers()).filter((item) => item.category === slug);
  const live = products.filter((item) => item.stock > 0).length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 pb-16">
      <div className="flex gap-2 overflow-x-auto pb-2 text-[13px]">
        {CATEGORIES.map((item) => (
          <Link
            key={item.slug}
            href={`/shop/c/${item.slug}`}
            className={
              item.slug === slug
                ? "shrink-0 rounded-full bg-accent px-3 py-1.5 font-semibold text-on-accent"
                : "shrink-0 rounded-full border border-line-strong px-3 py-1.5 font-semibold text-muted"
            }
          >
            {item.title}
          </Link>
        ))}
      </div>
      <div className="mt-6">
        <h1 className="text-[34px] font-semibold tracking-tight md:text-[48px]">{category.title}</h1>
        <p className="mt-2 text-[15px] text-muted">
          {category.text}. В наличии {live} из {products.length}.
        </p>
      </div>
      <div className="mt-6">
        <CatalogView products={products} />
      </div>
    </main>
  );
}
