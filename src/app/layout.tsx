import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

// Poppins ships in the repo (src/app/fonts, OFL licence): no network fetch at build time.
const poppins = localFont({
  src: [
    { path: "./fonts/Poppins-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/Poppins-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-poppins",
  display: "swap",
});

// Headings and the wordmark always render in Poppins Bold, whatever weight a class asks for.
const poppinsBold = localFont({
  src: "./fonts/Poppins-Bold.ttf",
  weight: "700",
  variable: "--font-poppins-bold",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tedalink",
  description: "Tedalink — Üretici ve tedarikçi için B planı, talep ve ölçülen tedarikçi puanı.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" className={`${poppins.variable} ${poppinsBold.variable}`}>
      <body className="min-h-screen bg-white font-sans text-ink antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-white focus:p-3"
        >
          İçeriğe geç
        </a>
        {children}
      </body>
    </html>
  );
}
