"use client";

import type { CSSProperties } from "react";
import { fmtDollar } from "@/lib/utils";
import type { WorkspaceSettingsForm } from "./types";

type Props = {
  form: WorkspaceSettingsForm;
  licenseNumber: string | null;
};

/** Up to two initials for the brand disc, from the company name. */
function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .slice(0, 2)
      .join("") || "W"
  );
}

/**
 * Text on the brand disc: white when the colour is dark enough for it,
 * near-black otherwise. A preview-only approximation of the customer pages' rule.
 */
function onBrand(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "white";
  const n = Number.parseInt(m[1], 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const l =
    0.2126 * lin((n >> 16) & 255) +
    0.7152 * lin((n >> 8) & 255) +
    0.0722 * lin(n & 255);
  // Contrast against white is (1.05) / (l + 0.05); 4.5:1 needs l <= 0.183.
  // Fixed keywords, not tokens: the brand colour doesn't change with theme.
  return l <= 0.183 ? "white" : "black";
}

export function BrandPreview({ form, licenseNumber }: Props) {
  const previewStyle = {
    "--brand": form.brandColor,
    "--on-brand": onBrand(form.brandColor),
  } as CSSProperties;
  return (
    <div className="xl:sticky xl:top-8" style={previewStyle}>
      <div className="flex justify-between gap-3 mb-2 text-[13px] leading-[18px] text-[var(--muted)]">
        <span className="font-semibold text-[var(--ink-2)]">Live preview</span>
        <span>Estimate · sample</span>
      </div>
      <div className="card p-4 md:p-5">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--line)]">
          <div className="flex items-center gap-3 min-w-0">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-[13px] leading-[18px] font-semibold"
              style={{ background: "var(--brand)", color: "var(--on-brand)" }}
            >
              {initialsOf(form.name)}
            </span>
            <div className="min-w-0">
              <div className="text-[16px] leading-[22px] font-semibold break-words">
                {form.name || "Workspace"}
              </div>
              {form.tagline && (
                <div className="mt-0.5 max-w-[200px] text-[13px] leading-[18px] text-[var(--muted)]">
                  {form.tagline}
                </div>
              )}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[12px] leading-4 text-[var(--muted)]">
              Estimate
            </div>
            <div className="type-figure text-[13px]">#Q-1047</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 py-4">
          <PreviewLine name="Sand & refinish, red oak" amt="$2,940.00" />
          <PreviewLine name="LVP install, Tahoe collection" amt="$3,720.00" />
          <PreviewLine name="Underlayment & trim" amt="$485.00" />
        </div>

        <div className="flex flex-col gap-1.5 pt-3 border-t border-[var(--line)]">
          <div className="flex items-baseline justify-between text-[15px] font-semibold">
            <span>Total</span>
            <span
              className="type-figure text-[16px] font-semibold"
              style={{ color: "var(--brand)" }}
            >
              $7,145.00
            </span>
          </div>
          <div className="flex items-baseline justify-between text-[13px] text-[var(--muted)]">
            <span>
              Deposit ·{" "}
              <span className="type-figure">
                {Math.round(form.defaultDepositPct * 100)}%
              </span>
            </span>
            <span className="type-figure">
              {fmtDollar(7145 * form.defaultDepositPct)}
            </span>
          </div>
        </div>

        <div className="flex justify-between gap-3 mt-4 pt-3 border-t border-[var(--line)] text-[12px] leading-4 text-[var(--muted)]">
          <span>
            Valid{" "}
            <span className="type-figure">{form.defaultValidityDays}</span> days
          </span>
          {form.showLicenseOnEstimates && licenseNumber && (
            <span className="type-figure">{licenseNumber}</span>
          )}
        </div>
      </div>
      <p className="mt-2 text-center text-[13px] leading-[18px] text-[var(--muted)]">
        Sample numbers. Your saved settings apply to new estimates.
      </p>
    </div>
  );
}

function PreviewLine({ name, amt }: { name: string; amt: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2.5 text-[14px]">
      <div className="min-w-0 flex-1 truncate">{name}</div>
      <div className="type-figure text-right">{amt}</div>
    </div>
  );
}
