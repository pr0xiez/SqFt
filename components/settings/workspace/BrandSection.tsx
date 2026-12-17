"use client";

import { CheckIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { FieldRow, SectionHead } from "./_ui";
import { BrandPreview } from "./BrandPreview";
import type { WorkspaceSettingsForm } from "./types";

type Props = {
  form: WorkspaceSettingsForm;
  licenseNumber: string | null;
  onChange: (patch: Partial<WorkspaceSettingsForm>) => void;
};

const SWATCHES = [
  { hex: "#c0341a", name: "Vermilion" },
  { hex: "#3d6b4a", name: "Sage" },
  { hex: "#b07a1a", name: "Burnt gold" },
  { hex: "#1f4e6b", name: "Slate blue" },
  { hex: "#5a2a4a", name: "Plum" },
  { hex: "#1a1a17", name: "Ink" },
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function BrandSection({ form, licenseNumber, onChange }: Props) {
  const currentHex = form.brandColor.toLowerCase();

  return (
    <section className="mb-10 scroll-mt-8" id="brand">
      <SectionHead
        title="Brand & estimate style"
        kicker="The look of every customer-facing page"
      />

      <div className="@container">
        <div className="grid grid-cols-1 @[720px]:grid-cols-[minmax(0,1fr)_300px] gap-x-10 gap-y-6 items-start">
          <div className="min-w-0">
            <FieldRow label="Accent color">
              <div className="flex gap-2 flex-wrap">
                {SWATCHES.map((s) => {
                  const active = s.hex.toLowerCase() === currentHex;
                  return (
                    <button
                      key={s.hex}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChange({ brandColor: s.hex })}
                      className={cn(
                        "inline-flex items-center gap-2 h-11 md:h-9 pl-2.5 pr-3.5 rounded-full border bg-[var(--surface)] text-[14px] font-medium cursor-pointer",
                        "transition-[border-color,color,transform] duration-[160ms] ease-[var(--ease)] active:scale-[0.98]",
                        active
                          ? "border-[var(--ink)] text-[var(--ink)]"
                          : "border-[var(--line-2)] text-[var(--ink-2)] hover:border-[var(--ink-2)] hover:text-[var(--ink)]"
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="size-4 shrink-0 rounded-[4px] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--ink)_28%,transparent)]"
                        style={{ background: s.hex }}
                      />
                      {s.name}
                      {active ? (
                        <CheckIcon
                          aria-hidden="true"
                          weight="bold"
                          className="size-3.5 -mr-0.5"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 mt-3">
                <label
                  htmlFor="brand-hex"
                  className="text-[13px] leading-[18px] text-[var(--muted)]"
                >
                  Custom
                </label>
                <span
                  aria-hidden="true"
                  className="size-6 shrink-0 rounded-[6px] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--ink)_28%,transparent)]"
                  style={{ background: form.brandColor }}
                />
                <input
                  id="brand-hex"
                  value={form.brandColor}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    onChange({
                      brandColor: HEX_RE.test(v) ? v.toLowerCase() : v,
                    });
                  }}
                  className="field type-figure w-[140px]"
                />
              </div>
            </FieldRow>

            <FieldRow
              label="Tagline"
              htmlFor="ws-tagline"
              hint="Optional. Shown beneath the company name on the customer estimate page."
            >
              <input
                id="ws-tagline"
                type="text"
                value={form.tagline}
                maxLength={120}
                onChange={(e) => onChange({ tagline: e.target.value })}
                className="field"
              />
            </FieldRow>

            <FieldRow label="License footer">
              <label className="inline-flex items-center gap-3 cursor-pointer min-h-11">
                <input
                  type="checkbox"
                  checked={form.showLicenseOnEstimates}
                  onChange={(e) =>
                    onChange({ showLicenseOnEstimates: e.target.checked })
                  }
                  className="sr-only peer"
                />
                <span
                  aria-hidden="true"
                  className="relative shrink-0 w-11 h-6 rounded-full border border-[var(--field-border)] bg-[var(--surface-2)] transition-colors duration-[160ms] ease-[var(--ease)] peer-checked:bg-[var(--accent)] peer-checked:border-transparent peer-checked:[&>span]:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)]"
                >
                  <span className="absolute top-px left-px size-5 rounded-full bg-[var(--surface)] shadow-[var(--shadow-sm)] transition-transform duration-[160ms] ease-[var(--ease)]" />
                </span>
                <span className="text-[15px] leading-[22px]">
                  Print license number on every estimate
                </span>
              </label>
            </FieldRow>
          </div>

          <BrandPreview form={form} licenseNumber={licenseNumber} />
        </div>
      </div>
    </section>
  );
}
