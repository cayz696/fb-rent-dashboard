import { PRODUCTS, type ShopProduct } from "./data";

const API = process.env.API_URL ?? "http://localhost:8010";

export async function loadOffers(): Promise<ShopProduct[]> {
  try {
    const res = await fetch(`${API}/api/shop/offers`, { cache: "no-store" });
    if (!res.ok) return PRODUCTS;
    const rows: unknown = await res.json();
    if (!Array.isArray(rows)) return PRODUCTS;
    return rows.map((row) => {
      const item = row as Partial<ShopProduct>;
      return {
        id: item.id ? String(item.id) : undefined,
        slug: String(item.slug ?? ""),
        category: String(item.category ?? ""),
        title: String(item.title ?? ""),
        geo: String(item.geo ?? ""),
        price: Number(item.price ?? 0),
        stock: Number(item.stock ?? 0),
        tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
      };
    }).filter((item) => item.slug && item.title);
  } catch {
    return PRODUCTS;
  }
}
