import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { Wordmark } from "@/components/shell/parts";
import { Spinner } from "@/components/ui";
import { BrandPanel } from "@/features/auth/BrandPanel";

const help = "Yardım";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-sm motion-reduce:[&_*]:animate-none! motion-reduce:[&_*]:transition-none!">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6 sm:px-10">
        <Link href="/"><Wordmark /></Link>
        <Link href="/yardim" className="flex items-center gap-2 text-muted hover:text-ink">
          <CircleHelp size={17} aria-hidden /> {help}
        </Link>
      </header>
      <main id="main" className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-12 px-4 pb-12 sm:px-10 lg:grid-cols-2 xl:gap-20">
        <BrandPanel />
        <div className="mx-auto w-full min-w-0 max-w-[496px] space-y-4">
          <Suspense fallback={<div className="flex justify-center py-12"><Spinner /></div>}>
            {children}
          </Suspense>
        </div>
      </main>
    </div>
  );
}
