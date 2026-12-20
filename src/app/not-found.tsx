import Link from "next/link";
import { buttonClass, PageHeader } from "@/components/ui";

const copy = {
  title: "Sayfa bulunamadı",
  message: "Aradığın sayfa taşınmış veya kaldırılmış olabilir.",
  home: "Ana sayfaya dön",
};

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-screen place-items-center bg-paper px-4">
      <div className="w-full max-w-lg rounded-xl border border-line bg-white p-6 sm:p-10">
        <PageHeader title={copy.title} subtitle={copy.message} trail={<span className="text-sm text-muted">404</span>} />
        <Link href="/" className={buttonClass()}>{copy.home}</Link>
      </div>
    </main>
  );
}
