import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { money, type ShopProduct } from "./data";

export function ProductCard({ product, index = 0 }: { product: ShopProduct; index?: number }) {
  const live = product.stock > 0;
  return (
    <Link
      href={`/shop/p/${product.slug}`}
      className="shop-card shop-rise group"
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      <div className="relative z-10 flex items-center justify-between gap-3 text-[12px]">
        <span className="rounded-full border border-line bg-inset/80 px-2.5 py-0.5 text-[11px] font-medium text-muted">
          {product.geo}
        </span>
        <span className={`inline-flex items-center gap-1.5 ${live ? "font-semibold text-success" : "text-faint"}`}>
          {live ? <span className="shop-pulse-dot !size-1.5" /> : null}
          {live ? `${product.stock} шт.` : "нет в наличии"}
        </span>
      </div>

      <h3 className="relative z-10 mt-3.5 text-[16px] font-semibold leading-snug tracking-tight transition-colors group-hover:text-accent-light">
        {product.title}
      </h3>

      <div className="relative z-10 mt-3 flex flex-wrap gap-1.5">
        {product.tags.slice(0, 4).map((tag) => (
          <span
            key={tag}
            className="rounded-full border border-line bg-inset/60 px-2.5 py-0.5 text-[11px] text-muted"
          >
            {tag}
          </span>
        ))}
      </div>

      <div className="relative z-10 mt-auto flex items-end justify-between gap-3 pt-6">
        <div>
          <div className="font-mono text-[26px] font-semibold leading-none tracking-tight">{money(product.price)}</div>
          <div className="mt-1 text-[10px] font-medium uppercase tracking-[0.16em] text-faint">USDT за шт.</div>
        </div>
        <span className="inline-flex h-9 items-center gap-1 rounded-full border border-line-strong bg-inset/70 px-3.5 text-[12px] font-semibold transition-all group-hover:border-accent group-hover:bg-accent group-hover:text-on-accent">
          Открыть
          <ArrowUpRight size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </span>
      </div>
    </Link>
  );
}

export function PriceTape({ products }: { products: ShopProduct[] }) {
  const row = products.length ? products : [];
  const loop = [...row, ...row];
  return (
    <div className="shop-tape-clip" aria-hidden>
      <div className="shop-tape">
        {loop.map((item, index) => (
          <Link
            key={`${item.slug}-${index}`}
            href={`/shop/p/${item.slug}`}
            className="shop-tape-item inline-flex items-center gap-2.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[12px] transition-colors hover:border-accent/50"
          >
            {item.stock > 0 ? <span className="size-1.5 rounded-full bg-success" /> : null}
            <span className="max-w-[220px] truncate text-muted">{item.title}</span>
            <span className="font-mono font-semibold text-accent-light">{money(item.price)} $</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
