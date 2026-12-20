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

const title = "Tedalink · Hat durmasın";
const description = "Tedarikçin geciktiğinde malzemeyi kimin, ne zaman ve kaça getirebileceğini gör.";
const images = [{ url: "/tedalink.png", width: 1200, height: 630, alt: "Tedalink" }];

export const metadata: Metadata = {
  metadataBase: new URL("https://tedalink.vercel.app"),
  title,
  description,
  openGraph: { type: "website", locale: "tr_TR", title, description, images },
  twitter: { card: "summary_large_image", title, description, images },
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
