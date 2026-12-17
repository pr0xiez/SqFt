"use client";

import type { ReactNode } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { DecimalInput } from "@/components/ui/DecimalInput";
import {
  CaretDownIcon,
  LinkSimpleIcon,
  WarningIcon,
  XIcon,
} from "@/components/ui/icons";
import { Tag } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";
import type { LineItemTemplate } from "@/lib/hooks/useLineItemTemplates";
import type { LineItemCalc, RoomItem } from "@/lib/utils";
import { fmtDollar, isLinkedQtyMode, QtyMode, roomSqft } from "@/lib/utils";

/**
 * Column template shared by the line-item header, rows and totals. The grid
 * only kicks in at xl; below that each line item is its own card with its
 * controls stacked.
 */
export const LINE_GRID =
  "xl:grid-cols-[minmax(0,1fr)_160px_180px_120px_128px_44px] xl:gap-x-3";

/**
 * A card below xl. At xl the rows share one card (LineItemSection), so this
 * falls back to a hairline-separated table row.
 */
export const LINE_CARD =
  "border border-[var(--card-border)] rounded-[var(--r-card)] shadow-[var(--shadow-sm)] xl:rounded-none xl:shadow-none xl:border-x-0 xl:border-t-0 xl:border-b-[var(--line)]";

/** Builder field: 48 on phones, 44 at md+ (the `.field` heights). */
const FIELD = "field px-3";

/** Locked estimates read as plain text rather than disabled boxes. */
const READ_ONLY_FIELD =
  "disabled:min-h-0 disabled:h-auto disabled:bg-transparent disabled:border-transparent disabled:text-[var(--ink)] disabled:cursor-default";

/** The `$` drawn inside the money fields. */
const DOLLAR =
  "type-figure absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-[var(--muted)] pointer-events-none z-[1]";

/** Plain-text figures (locked lines, linked quantities) keep the row height. */
function figureRowHeight(readOnly: boolean) {
  return readOnly ? "min-h-7 xl:min-h-11" : "min-h-11";
}

/** Normalize legacy "ft²" unit label to "sqft" for toggle UI. */
function normalizeUnit(label: string): "sqft" | "lf" | "other" {
  if (label === "sqft" || label === "ft²") return "sqft";
  if (label === "lf") return "lf";
  return "other";
}

/** One grid cell; below xl it carries its own label above the control. */
function Cell({
  label,
  align = "left",
  children,
}: {
  label: string;
  align?: "left" | "right";
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", align === "right" && "xl:text-right")}>
      <div className="type-label mb-1 xl:hidden">{label}</div>
      {children}
    </div>
  );
}

interface Props {
  li: LineItemCalc;
  effectiveQty: number | null;
  subtotal: number | null;
  rooms: RoomItem[];
  templates: LineItemTemplate[];
  readOnly: boolean;
  /** Committed structured-field edits (qty, rate, unitLabel) — persist now. */
  onUpdate: (patch: Partial<LineItemCalc>) => void;
  /** In-progress text edits (name, description) — local until blur. */
  onEditText: (patch: Partial<LineItemCalc>) => void;
  onRemove: () => void;
  onCommitSubtotal: (next: number | null) => void;
  onSaveBlur: () => void; // flush pending text edits
  onOpenPicker: (rect: DOMRect) => void;
  onApplyTemplate: (templateId: number) => void;
}

export function LineItemRow({
  li,
  effectiveQty,
  subtotal: sub,
  rooms,
  templates,
  readOnly,
  onUpdate,
  onEditText,
  onRemove,
  onCommitSubtotal,
  onSaveBlur,
  onOpenPicker,
  onApplyTemplate,
}: Props) {
  const linked = isLinkedQtyMode(li.qtyMode) && li.linkedRoomIds.length > 0;
  const linkedUnit = li.qtyMode === QtyMode.LinkedPerimeter ? "lf" : "sqft";
  const linkedRooms = rooms.filter((r) => li.linkedRoomIds.includes(r.id));
  const unitKind = normalizeUnit(li.unitLabel);
  const canEditSubtotal =
    !readOnly && effectiveQty !== null && effectiveQty > 0;
  // A null subtotal means the quantity can't be resolved (manual line with no
  // qty, or a room-linked line whose rooms were deleted) — it won't be billed.
  const unresolved = sub === null;

  return (
    <div
      className={cn(
        "relative p-4 xl:px-5 xl:py-3 xl:last:border-b-0",
        LINE_CARD,
        // The "Quantity unset" tag (icon + word) carries the status; the
        // warm wash points the eye at the line.
        unresolved ? "bg-[var(--warn-wash)]" : "bg-[var(--surface)]"
      )}
    >
      {/* Main row: a grid at xl, stacked label/control pairs below it */}
      <div
        className={cn(
          "grid grid-cols-2 gap-x-3 gap-y-3 items-start xl:gap-y-0",
          LINE_GRID
        )}
      >
        <div className="col-span-2 xl:col-span-1 min-w-0 space-y-1.5">
          <div className="flex flex-col gap-1.5 xl:flex-row xl:flex-wrap xl:items-center xl:gap-2">
            <input
              type="text"
              value={li.name}
              onChange={(e) => onEditText({ name: e.target.value })}
              onBlur={onSaveBlur}
              disabled={readOnly}
              className={cn(
                FIELD,
                READ_ONLY_FIELD,
                "font-semibold disabled:px-0 disabled:text-[16px] disabled:leading-[22px]",
                // Leave room for the remove button in the card's corner.
                !readOnly &&
                  "w-[calc(100%-52px)] xl:w-auto xl:flex-[2] xl:min-w-[160px]"
              )}
            />
            {!readOnly && templates.length > 0 && (
              <select
                aria-label="Apply template"
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) onApplyTemplate(Number(val));
                  e.target.value = "";
                }}
                className={cn(
                  FIELD,
                  "pr-9 bg-[position:right_12px_center] text-[var(--ink-2)] xl:flex-1 xl:min-w-[130px] xl:w-auto"
                )}
              >
                <option value="">Use template…</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {(!readOnly || li.description) && (
            <textarea
              value={li.description ?? ""}
              onChange={(e) =>
                onEditText({
                  description: e.target.value || null,
                })
              }
              onBlur={onSaveBlur}
              disabled={readOnly}
              placeholder={readOnly ? "" : "Description (optional)"}
              rows={1}
              className={cn(
                "field min-h-11 md:min-h-9 px-3 py-2 md:text-[14px] text-[var(--ink-2)]",
                READ_ONLY_FIELD,
                "disabled:p-0 disabled:text-[var(--ink-2)]"
              )}
            />
          )}
        </div>

        <Cell label="Scope">
          <button
            type="button"
            onClick={(e) =>
              !readOnly && onOpenPicker(e.currentTarget.getBoundingClientRect())
            }
            disabled={readOnly}
            className={cn(
              "inline-flex items-center gap-1.5 max-w-full border font-medium whitespace-nowrap transition-colors duration-[160ms] ease-[var(--ease)]",
              readOnly
                ? "h-7 rounded-full text-[13px] cursor-default"
                : "h-11 w-full justify-between px-3 rounded-[var(--r)] text-[14px] cursor-pointer",
              linked
                ? cn(
                    "border-transparent bg-[var(--surface-2)] text-[var(--ink-2)]",
                    readOnly ? "px-2.5" : "hover:text-[var(--ink)]"
                  )
                : readOnly
                  ? "border-transparent text-[var(--ink-2)]"
                  : "border-[var(--field-border)] bg-[var(--surface)] text-[var(--ink-2)] hover:border-[var(--ink)] hover:text-[var(--ink)]"
            )}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              {linked && (
                <LinkSimpleIcon
                  aria-hidden="true"
                  className="size-4 shrink-0"
                />
              )}
              <span className="truncate">
                {linked ? (
                  <>
                    {/* The visible mark is the icon; this keeps the
                        button's accessible name as it was. */}
                    <span className="sr-only">🔗 </span>
                    {`${linkedRooms.length} room${linkedRooms.length === 1 ? "" : "s"} · ${linkedUnit}`}
                  </>
                ) : li.qtyMode === QtyMode.Manual ? (
                  `Manual · ${li.unitLabel || ""}`
                ) : (
                  "Set scope…"
                )}
              </span>
            </span>
            {!readOnly && (
              <CaretDownIcon
                aria-hidden="true"
                className="size-3.5 shrink-0 opacity-70"
              />
            )}
          </button>
        </Cell>

        <Cell label="Quantity">
          {linked ? (
            <div
              className={cn(
                "flex items-center gap-1.5 type-figure text-[15px]",
                figureRowHeight(readOnly),
                unresolved ? "text-[var(--muted)]" : "text-[var(--ink)]"
              )}
            >
              <span>
                {effectiveQty !== null ? effectiveQty.toFixed(1) : "-"}
              </span>
              <span>{linkedUnit}</span>
            </div>
          ) : (
            <div
              className={cn(
                "flex items-center",
                readOnly ? cn("gap-[1ch]", figureRowHeight(true)) : "gap-1.5"
              )}
            >
              <DecimalInput
                value={li.qty}
                onCommit={(next) => onUpdate({ qty: next })}
                allowEmpty
                disabled={readOnly}
                className={cn(
                  FIELD,
                  READ_ONLY_FIELD,
                  "type-figure",
                  readOnly
                    ? "px-0 text-left text-[15px] flex-none w-auto field-sizing-content"
                    : "text-right flex-1 min-w-0"
                )}
              />
              {unitKind === "other" ? (
                <span
                  className={cn(
                    "text-[14px]",
                    readOnly
                      ? "type-figure text-[15px] text-[var(--ink)]"
                      : "text-[var(--muted)]"
                  )}
                >
                  {li.unitLabel}
                </span>
              ) : (
                <select
                  value={unitKind}
                  onChange={(e) => onUpdate({ unitLabel: e.target.value })}
                  disabled={readOnly}
                  aria-label="Unit"
                  className={cn(
                    FIELD,
                    READ_ONLY_FIELD,
                    "w-[76px] shrink-0 pl-3 pr-7 bg-[position:right_10px_center]",
                    "disabled:bg-none disabled:w-auto disabled:p-0 disabled:font-mono disabled:text-[15px]"
                  )}
                >
                  <option value="sqft">sqft</option>
                  <option value="lf">lf</option>
                </select>
              )}
            </div>
          )}
        </Cell>

        <Cell label="Rate" align="right">
          <div className="relative">
            <span
              aria-hidden="true"
              className={cn(
                DOLLAR,
                // Locked: the "$" sits flush against the figure as text.
                readOnly && "left-0 text-[15px] text-[var(--ink)]"
              )}
            >
              $
            </span>
            <DecimalInput
              value={li.rate}
              onCommit={(next) => onUpdate({ rate: next ?? 0 })}
              formatOnBlur
              disabled={readOnly}
              className={cn(
                FIELD,
                READ_ONLY_FIELD,
                "type-figure text-right pl-7",
                readOnly && "text-[15px] text-left pl-[1ch] pr-0 xl:text-right"
              )}
            />
          </div>
        </Cell>

        <Cell label="Subtotal" align="right">
          {canEditSubtotal ? (
            <div className="relative">
              <span aria-hidden="true" className={DOLLAR}>
                $
              </span>
              <DecimalInput
                value={sub ?? 0}
                onCommit={(next) => onCommitSubtotal(next)}
                formatOnBlur
                title="Edit subtotal: rate will be recalculated from quantity"
                className={cn(
                  FIELD,
                  "type-figure text-right font-semibold pl-7"
                )}
              />
            </div>
          ) : unresolved ? (
            <div
              className={cn(
                "flex xl:justify-end items-center",
                figureRowHeight(readOnly)
              )}
            >
              <Tag
                tone="pending"
                icon={WarningIcon}
                title="This line has no quantity, so it won't be billed"
              >
                Quantity unset
              </Tag>
            </div>
          ) : (
            <div
              className={cn(
                "flex items-center xl:justify-end",
                figureRowHeight(readOnly),
                !readOnly && "xl:pr-3"
              )}
            >
              <span className="type-figure text-[16px] font-semibold">
                {fmtDollar(sub ?? 0)}
              </span>
            </div>
          )}
        </Cell>

        {!readOnly ? (
          <div className="absolute top-4 right-3 xl:static xl:flex xl:justify-center">
            <button
              type="button"
              onClick={onRemove}
              aria-label="Remove line item"
              className={buttonClasses({
                variant: "ghost",
                size: "icon",
                className:
                  "text-[var(--ink-2)] hover:text-[var(--bad)] hover:bg-[var(--bad-wash)]",
              })}
            >
              <XIcon aria-hidden="true" weight="bold" />
            </button>
          </div>
        ) : (
          <div className="hidden xl:block" />
        )}
      </div>

      {/* Linked rooms */}
      {linked && linkedRooms.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mt-3 xl:mt-2">
          {/* Rooms and waste are facts, not statuses: neutral chips. */}
          {linkedRooms.map((r) => (
            <Tag key={r.id} tone="neutral">
              {r.name}{" "}
              <span className="type-figure opacity-80">
                ({Math.round(roomSqft(r))})
              </span>
            </Tag>
          ))}
          {li.wastePct > 0 && <Tag tone="neutral">+{li.wastePct}% waste</Tag>}
        </div>
      )}
    </div>
  );
}
