import Link from "next/link";
import { money, type ShopProduct } from "./data";

export function ProductCard({ product }: { product: ShopProduct }) {
  const live = product.stock > 0;
  return (
    <Link
      href={`/shop/p/${product.slug}`}
      className="shop-card"
    >
      <div className="flex items-center justify-between gap-3 text-[12px]">
        <span className="text-faint">{product.geo}</span>
        <span className={live ? "font-medium text-success" : "text-faint"}>
          {live ? `${product.stock} шт.` : "нет в наличии"}
        </span>
      </div>
      <h3 className="mt-3 text-[16px] font-semibold leading-snug tracking-tight">{product.title}</h3>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {product.tags.slice(0, 4).map((tag) => (
          <span key={tag} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
            {tag}
          </span>
        ))}
      </div>
      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        <div>
          <div className="font-mono text-[26px] font-semibold leading-none tracking-tight">{money(product.price)}</div>
          <div className="mt-1 text-[11px] uppercase tracking-[0.14em] text-faint">USDT за шт.</div>
        </div>
        <span className="inline-flex h-9 items-center rounded-full border border-line-strong px-3 text-[13px] font-semibold">
          Открыть
        </span>
      </div>
    </Link>
  );
}

export function PriceTape({ products }: { products: ShopProduct[] }) {
  const row = products.filter((item) => item.stock > 0);
  const loop = [...row, ...row];
  return (
    <div className="shop-tape-clip" aria-hidden>
      <div className="shop-tape">
        {loop.map((item, index) => (
          <span key={`${item.slug}-${index}`} className="shop-tape-item inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[12px]">
            <span className="max-w-[220px] truncate text-muted">{item.title}</span>
            <span className="font-mono text-accent">{money(item.price)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

