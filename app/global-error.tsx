"use client";

import { useEffect } from "react";
import "./globals.css";

/**
 * Last resort: the root layout itself failed. This replaces it, so it brings
 * its own <html>/<body> and uses plain elements (no providers or fonts).
 * Every colour carries its Studio light value as a fallback, so the page
 * still reads if globals.css never arrives (the one place hex is allowed).
 */
export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        className="min-h-full"
        style={{
          margin: 0,
          background: "var(--bg, #F7F7F5)",
          color: "var(--ink, #17181A)",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <main
          role="alert"
          className="min-h-[100dvh] flex items-center px-4 sm:px-10"
        >
          <div className="max-w-[540px]">
            <h1 className="type-display">Something went wrong.</h1>
            <p className="mt-3 text-[16px] leading-6 text-[var(--ink-2,#3F4247)]">
              SqFt hit an unexpected problem. Your data is safe. Try again.
            </p>
            {error.digest ? (
              <p className="mt-3 type-figure text-[13px] text-[var(--muted,#686C73)]">
                Reference: {error.digest}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => unstable_retry()}
              className="mt-8 h-11 px-5 rounded-full border-0 bg-[var(--accent,#2347D1)] text-[var(--on-accent,#FFFFFF)] text-[15px] font-semibold cursor-pointer transition-transform duration-[160ms] active:scale-[0.98]"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
