import Link from "next/link";
import { BrandMark } from "@/components/ui/BrandMark";
import { buttonClasses } from "@/components/ui/Button";
import { ArrowRightIcon } from "@/components/ui/icons";

/**
 * Shared 404. App users land here from a mistyped URL; customers land here
 * from a dead estimate or invoice link (`notFound()` on a bad token), so the
 * copy speaks to both.
 */
export default function NotFound() {
  return (
    <div className="min-h-[100dvh] flex flex-col px-4 sm:px-10 bg-[var(--bg)] bg-grid">
      <header className="h-20 flex items-center shrink-0">
        <BrandMark size="lg" />
      </header>
      <main className="flex-1 flex items-center pb-20">
        <div className="card max-w-[540px] p-6 md:p-8">
          <p className="type-figure text-[14px] text-[var(--muted)] mb-3">
            404
          </p>
          <h1 className="type-display">This page doesn&rsquo;t exist.</h1>
          <p className="mt-3 text-[16px] leading-6 text-[var(--ink-2)] max-w-[46ch]">
            The link may be mistyped, or the estimate or invoice it pointed to
            has been replaced. If a contractor sent it to you, ask them for a
            new link.
          </p>
          <Link
            href="/"
            className={buttonClasses({
              variant: "default",
              className: "group mt-6",
            })}
          >
            Go to SqFt
            <ArrowRightIcon
              aria-hidden="true"
              className="transition-transform duration-[160ms] ease-[var(--ease)] group-hover:translate-x-[3px]"
            />
          </Link>
        </div>
      </main>
    </div>
  );
}
