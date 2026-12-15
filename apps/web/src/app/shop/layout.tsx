import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { ShopShell } from "./shell";
import "./shop.css";

export const metadata: Metadata = {
  title: "Skull Partners — аккаунты Facebook",
  description: "Магазин аккаунтов Facebook. Оплата USDT, файл заказа приходит в Telegram.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      <script
        dangerouslySetInnerHTML={{
          __html: `try{if(localStorage.getItem("sp_shop_theme")==="light")document.documentElement.setAttribute("data-shop-theme","light")}catch(e){}`,
        }}
      />
      <ShopShell>{children}</ShopShell>
    </>
  );
}
