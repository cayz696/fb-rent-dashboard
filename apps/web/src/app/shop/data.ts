export type ShopCategory = {
  slug: string;
  title: string;
  text: string;
};

export type ShopProduct = {
  id?: string;
  slug: string;
  category: string;
  title: string;
  geo: string;
  price: number;
  stock: number;
  tags: string[];
};

export const CATEGORIES: ShopCategory[] = [
  { slug: "facebook-ads", title: "Facebook ADS", text: "Фарм, страницы и БМ" },
  { slug: "autoreg", title: "Автореги", text: "Свежая регистрация" },
  { slug: "fp", title: "Fan Page", text: "Страницы под залив" },
  { slug: "bm", title: "Business Manager", text: "БМ и лимит" },
  { slug: "rk", title: "Рекламные кабинеты", text: "Личные кабинеты" },
];

export const PRODUCTS: ShopProduct[] = [
  { slug: "us-fp-bm-2008", category: "facebook-ads", title: "🇺🇸 FB + FP + BM (30day+) 2008–2016", geo: "США", price: 25.99, stock: 0, tags: ["KING", "FP", "1 BM", "без сим", "2008–2016"] },
  { slug: "ua-fp-14", category: "facebook-ads", title: "🇺🇦 FB + FP (14day+) БЕЗ SIM", geo: "Украина", price: 14.5, stock: 16, tags: ["KING", "FP", "без сим"] },
  { slug: "pl-fp-14", category: "facebook-ads", title: "🇵🇱 FB + FP (14day+) БЕЗ SIM", geo: "Польша", price: 15.99, stock: 27, tags: ["KING", "FP", "без сим"] },
  { slug: "asia-king", category: "facebook-ads", title: "Asia King 2024–2026", geo: "Азия", price: 8, stock: 64, tags: ["KING", "без сим", "почта"] },
  { slug: "us-fp-14", category: "facebook-ads", title: "🇺🇸 FB + FP (14day+) БЕЗ SIM", geo: "США", price: 15.99, stock: 0, tags: ["KING", "FP", "без сим"] },
  { slug: "ua-fp-21", category: "facebook-ads", title: "🇺🇦 FB + FP (21day+) БЕЗ SIM", geo: "Украина", price: 15.99, stock: 41, tags: ["KING", "FP", "без сим"] },
  { slug: "ua-king-100-8rk", category: "facebook-ads", title: "🇺🇦 1KING (100day) + FP + 8 RK", geo: "Украина", price: 70, stock: 10, tags: ["1 KING", "100 day", "FP", "8 RK"] },
  { slug: "us-king-7", category: "facebook-ads", title: "🇺🇸 KING FB (7day+)", geo: "США", price: 3, stock: 0, tags: ["KING", "без сим", "почта"] },
  { slug: "ua-fp-bm-sim", category: "facebook-ads", title: "🇺🇦 FB + FP + BM (14day+) + SIM", geo: "Украина", price: 19.99, stock: 0, tags: ["KING", "FP", "SIM", "BM"] },
  { slug: "ph-king-9old", category: "facebook-ads", title: "🇵🇭 KING OLD (2FA) + 9 accs Old", geo: "Филиппины", price: 70, stock: 0, tags: ["OLD", "2FA", "9 accs"] },
  { slug: "ph-2king-9old", category: "facebook-ads", title: "🇵🇭 2 KING OLD (2FA) + 9 accs OLD", geo: "Филиппины", price: 80, stock: 0, tags: ["2 KING", "2FA", "2022"] },
  { slug: "ua-fp-bm-60", category: "facebook-ads", title: "🇺🇦 FB + FP + 1/2 BM (60day+) БЕЗ SIM", geo: "Украина", price: 31, stock: 0, tags: ["KING", "FP", "BM", "60 day"] },
  { slug: "ua-2king", category: "facebook-ads", title: "🇺🇦 2KING (100day) + 2FP + 5BM + 5RK", geo: "Украина", price: 130, stock: 17, tags: ["2 KING", "2 FP", "5 BM", "5 RK"] },
  { slug: "ph-king-250", category: "facebook-ads", title: "🇵🇭 KING OLD 250$ (2025)", geo: "Филиппины", price: 45, stock: 9, tags: ["OLD", "2FA", "лимит 250"] },
  { slug: "us-old-bm-2024", category: "facebook-ads", title: "🇺🇸 FB OLD + BM (30day+) 2024–2025", geo: "США", price: 18.99, stock: 0, tags: ["KING", "1 BM", "без сим", "почта"] },
  { slug: "ua-fp-bm-30", category: "facebook-ads", title: "🇺🇦 FB + FP + 1/2 BM (30day+) БЕЗ SIM", geo: "Украина", price: 21.99, stock: 0, tags: ["KING", "FP", "BM", "почта"] },
  { slug: "us-king-2025", category: "facebook-ads", title: "🇺🇸 1KING 2025 + 1FP 5000 + 2BM", geo: "США", price: 38, stock: 0, tags: ["1 KING", "FP", "2 BM"] },
  { slug: "ph-king-9new", category: "facebook-ads", title: "🇵🇭 KING OLD (2FA) + 9 accs new", geo: "Филиппины", price: 30, stock: 0, tags: ["OLD", "2FA", "9 new"] },
  { slug: "ua-fp-2bm", category: "facebook-ads", title: "🇺🇦 FB + FP + 2BM (14day+) БЕЗ SIM", geo: "Украина", price: 17.99, stock: 0, tags: ["KING", "FP", "2 BM"] },
  { slug: "ua-fp-sim", category: "facebook-ads", title: "🇺🇦 FB + FP (14day+) + SIM", geo: "Украина", price: 17.99, stock: 0, tags: ["KING", "FP", "SIM"] },
  { slug: "us-2king-9rk", category: "facebook-ads", title: "🇺🇸 2KING USA OLD + 9 RK OLD", geo: "США", price: 60, stock: 0, tags: ["2 KING", "9 RK", "2008–2023"] },
  { slug: "us-king-5rk", category: "facebook-ads", title: "🇺🇸 KING USA OLD + 5 RK OLD", geo: "США", price: 30, stock: 0, tags: ["KING", "5 RK", "2009–2023"] },
  { slug: "us-fp-2bm", category: "facebook-ads", title: "🇺🇸 FB + FP + 2BM (14day+) БЕЗ SIM", geo: "США", price: 17.99, stock: 0, tags: ["KING", "FP", "2 BM"] },
  { slug: "pl-fp-2bm", category: "facebook-ads", title: "🇵🇱 FB + FP + 2BM (14day+) БЕЗ SIM", geo: "Польша", price: 17.99, stock: 0, tags: ["KING", "FP", "2 BM"] },
  { slug: "ua-king-100-5", category: "facebook-ads", title: "🇺🇦 1KING (100day) + 1FP + 5BM + 5RK", geo: "Украина", price: 110, stock: 9, tags: ["1 KING", "FP", "5 BM", "5 RK"] },
  { slug: "us-king-fp-7", category: "facebook-ads", title: "🇺🇸 KING FB + FP (7day+)", geo: "США", price: 4, stock: 0, tags: ["KING", "FP", "без сим"] },
  { slug: "us-autoreg", category: "autoreg", title: "🇺🇸 Авторег FB + почта с доступом", geo: "США", price: 1.8, stock: 120, tags: ["авторег", "почта", "без сим"] },
  { slug: "ua-autoreg", category: "autoreg", title: "🇺🇦 Авторег FB без сим", geo: "Украина", price: 1.4, stock: 80, tags: ["авторег", "без сим"] },
  { slug: "pl-autoreg", category: "autoreg", title: "🇵🇱 Авторег FB + 2FA", geo: "Польша", price: 2.1, stock: 40, tags: ["авторег", "2FA", "почта"] },
  { slug: "us-fp", category: "fp", title: "🇺🇸 FP (New Type)", geo: "США", price: 6.5, stock: 30, tags: ["FP", "new"] },
  { slug: "ua-fp-5k", category: "fp", title: "🇺🇦 FP 5 000 подписчиков", geo: "Украина", price: 12, stock: 14, tags: ["FP", "5k"] },
  { slug: "ph-fp-old", category: "fp", title: "🇵🇭 FP OLD", geo: "Филиппины", price: 9, stock: 8, tags: ["FP", "OLD"] },
  { slug: "bm-250", category: "bm", title: "BM лимит 250", geo: "США", price: 22, stock: 11, tags: ["BM", "лимит 250"] },
  { slug: "bm-native", category: "bm", title: "2 родных BM + почта", geo: "Украина", price: 18, stock: 6, tags: ["2 BM", "почта"] },
  { slug: "bm-mail", category: "bm", title: "BM + почта с доступом", geo: "Польша", price: 15, stock: 20, tags: ["BM", "почта"] },
  { slug: "rk-us", category: "rk", title: "🇺🇸 Рекламный кабинет, лимит от 50", geo: "США", price: 19, stock: 7, tags: ["РК", "лимит"] },
  { slug: "rk-ua", category: "rk", title: "🇺🇦 Рекламный кабинет после селфи", geo: "Украина", price: 24, stock: 4, tags: ["РК", "селфи"] },
];

export function categoryBySlug(slug: string) {
  return CATEGORIES.find((item) => item.slug === slug);
}

export function productBySlug(slug: string) {
  return PRODUCTS.find((item) => item.slug === slug);
}

export function productsIn(slug: string) {
  return PRODUCTS.filter((item) => item.category === slug);
}

export function money(value: number) {
  return value.toFixed(2);
}

export function productStory(product: ShopProduct) {
  const lines: string[] = [];
  const day = product.title.match(/(\d+)\s*day/i);
  if (day) lines.push(`Ручной фарм от ${day[1]} дней`);
  const years = product.title.match(/20\d{2}(?:\s*[–-]\s*20\d{2})?/);
  if (years) lines.push(`Годы регистрации: ${years[0]}`);
  if (/без\s*sim/i.test(product.title)) lines.push("Телефон отвязан, коды приходят на почту");
  if (/\+\s*sim/i.test(product.title) && !/без\s*sim/i.test(product.title)) {
    lines.push("На аккаунте есть SIM, вход после видеоселфи");
  }
  if (/fp/i.test(product.title)) lines.push("Fan Page уже заведена");
  if (/bm/i.test(product.title)) lines.push("Business Manager входит в позицию");
  if (/2fa/i.test(product.title)) lines.push("Двухфакторная защита включена");
  if (/rk|рекламн/i.test(product.title)) lines.push("Рекламные кабинеты в комплекте");
  if (product.tags.some((tag) => /почта/i.test(tag))) lines.push("Почта отдаётся с доступом");
  lines.push("После оплаты в Telegram приходит файл order_номер.txt");
  lines.push("Строка файла: логин, пароль, почта, пароль почты, ID профиля, секрет 2FA");
  lines.push("Вход нужно проверить в течение 24 часов");
  return lines;
}
