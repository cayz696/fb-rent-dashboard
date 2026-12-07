import type { Metadata } from "next";
import { ShopShell } from "./shell";
import "./shop.css";

export const metadata: Metadata = {
  title: "Skull Partners — аккаунты Facebook",
  description: "Магазин аккаунтов Facebook. Оплата USDT, файл заказа приходит в Telegram.",
};

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html: `try{if(localStorage.getItem("sp_shop_theme")==="light")document.documentElement.setAttribute("data-shop-theme","light")}catch(e){}`,
        }}
      />
      <ShopShell>{children}</ShopShell>
    </>
  );
}
