export const CATEGORIES = [
  { slug: "facebook-ads", title: "Facebook ADS", base: "FB" },
  { slug: "autoreg", title: "Авторегі", base: "Авторег" },
  { slug: "fp", title: "Fan Page", base: "FP" },
  { slug: "bm", title: "Business Manager", base: "BM" },
  { slug: "rk", title: "Рекламні кабінети", base: "РК" },
];

export const GEOS = [
  { key: "ua", flag: "🇺🇦", geo: "Украина", label: "Україна" },
  { key: "us", flag: "🇺🇸", geo: "США", label: "США" },
  { key: "pl", flag: "🇵🇱", geo: "Польща", label: "Польща" },
  { key: "ph", flag: "🇵🇭", geo: "Филиппины", label: "Філіппіни" },
  { key: "asia", flag: "", geo: "Азия", label: "Азія" },
  { key: "eu", flag: "", geo: "Европа", label: "Європа" },
  { key: "other", flag: "", geo: "", label: "Інше" },
];

export const BASES = ["FB", "KING", "1KING", "2KING", "Авторег", "FP", "BM", "РК"];

export type NameDraft = {
  flag: string;
  base: string;
  days: string;
  sim: "" | "no" | "yes";
  fp: boolean;
  bm: string;
  rk: string;
  twofa: boolean;
  mail: boolean;
  years: string;
};

export function buildShopTitle(input: NameDraft): string {
  const parts: string[] = [];
  const base = input.base.trim();
  if (base) parts.push(base);
  if (input.fp && base.toUpperCase() !== "FP") parts.push("FP");
  const bm = Number(input.bm);
  if (bm > 0 && base.toUpperCase() !== "BM") parts.push(bm === 1 ? "BM" : `${bm}BM`);
  const rk = Number(input.rk);
  if (rk > 0) parts.push(`${rk}RK`);
  let title = parts.join(" + ");
  if (/^\d+$/.test(input.days.trim())) title += ` (${input.days.trim()}day+)`;
  if (input.years.trim()) title += ` ${input.years.trim()}`;
  if (input.sim === "no") title += " БЕЗ SIM";
  if (input.sim === "yes") title += " + SIM";
  if (input.twofa) title += " 2FA";
  if (input.mail) title += " + почта";
  const flag = input.flag ? `${input.flag} ` : "";
  return `${flag}${title}`.replace(/\s+/g, " ").trim();
}

export function normShopTitle(title: string): string {
  return title.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, "").replace(/\s+/g, " ").trim().toLocaleLowerCase("uk");
}

export function titleClash<T extends { id: string; title: string }>(title: string, offers: T[], exceptId?: string): T | null {
  const norm = normShopTitle(title);
  if (norm.length < 2) return null;
  return offers.find((item) => item.id !== exceptId && normShopTitle(item.title) === norm) ?? null;
}
