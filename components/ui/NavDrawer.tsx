"use client";

import { useEffect } from "react";
import { AccountBlock } from "@/components/ui/AccountBlock";
import { BrandMark } from "@/components/ui/BrandMark";
import { XIcon } from "@/components/ui/icons";
import { NavMenu } from "@/components/ui/NavMenu";
import { cn } from "@/lib/cn";

export function NavDrawer({
  open,
  onClose,
  role,
  pathname,
  isSuperAdmin,
}: {
  open: boolean;
  onClose: () => void;
  role: string;
  pathname: string;
  isSuperAdmin: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <div
        data-testid="nav-drawer-scrim"
        onClick={onClose}
        aria-hidden="true"
        className={cn(
          "md:hidden fixed inset-0 z-[400] bg-[var(--scrim)]",
          "transition-opacity duration-300",
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        className={cn(
          "md:hidden fixed inset-x-0 bottom-0 z-[401] max-h-[88dvh]",
          "bg-[var(--paper)] rounded-t-[var(--r-sheet)] shadow-[var(--shadow)]",
          "border-t border-[var(--card-border)]",
          // `invisible` when closed takes the sheet out of the tab order and
          // the accessibility tree; visibility flips after the slide ends.
          "flex flex-col transition-[transform,visibility] duration-[280ms] ease-[var(--ease)]",
          open ? "translate-y-0 visible" : "translate-y-full invisible"
        )}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-[var(--line-2)]"
        />
        <div className="flex items-center justify-between h-14 pl-5 pr-3 shrink-0">
          <BrandMark />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="size-11 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
          >
            <XIcon aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-3">
          <NavMenu
            role={role}
            pathname={pathname}
            onNavigate={onClose}
            isSuperAdmin={isSuperAdmin}
          />
        </div>
        <div
          className="shrink-0 p-4 border-t border-[var(--line)]"
          style={{
            paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
          }}
        >
          <AccountBlock variant="inline" />
        </div>
      </div>
    </>
  );
}
