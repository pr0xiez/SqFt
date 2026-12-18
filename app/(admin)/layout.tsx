import type { ReactNode } from "react";
import { AppNav } from "@/components/ui/AppNav";
import { LockSimpleIcon } from "@/components/ui/icons";
import { Providers } from "@/components/ui/Providers";
import { requireSession } from "@/lib/tenant";

export const metadata = { title: "Admin · SqFt" };

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireSession();
  const allowed = session.user.isSuperAdmin;

  return (
    <Providers>
      {/* `md:flex-row` is load-bearing: AppNav renders the full-height SideNav
          on md+, which must sit beside <main> (a row), not stacked above it. */}
      <div className="flex flex-col md:flex-row h-[100dvh] overflow-hidden">
        <AppNav />
        <main className="order-2 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:thin]">
          <div className="max-w-[1280px] mx-auto px-4 md:px-8 pt-5 pb-16 md:pt-8">
            {allowed ? children : <ForbiddenPanel />}
          </div>
        </main>
      </div>
    </Providers>
  );
}

function ForbiddenPanel() {
  return (
    <div className="card max-w-[520px] mx-auto mt-16 p-6 md:p-8 text-center">
      <span className="mx-auto mb-4 flex items-center justify-center size-12 rounded-full bg-[var(--bad-wash)] text-[var(--bad)]">
        <LockSimpleIcon aria-hidden="true" className="size-5" />
      </span>
      <div className="type-label mb-1.5">403 · Forbidden</div>
      <h1 className="type-title mb-2">Super-admin only</h1>
      <p className="text-[15px] leading-[22px] text-[var(--ink-2)]">
        This page is reserved for SqFt operators. Contact your platform
        administrator if you need access.
      </p>
    </div>
  );
}
