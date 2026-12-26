"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { CELL } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { useUpdateMember } from "@/lib/hooks/useMembers";
import type { MemberRole, MemberRow as Row } from "./types";

const ROLES: MemberRole[] = ["admin", "lead", "crew"];

/** Column template shared by the members table header and its rows. Both sit
 *  in a `@container` shell; narrower than 620px each row stacks. */
export const MEMBER_GRID =
  "@[620px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_150px_112px]";

export function MemberRow({
  row,
  isSelf,
  onUpdated,
}: {
  row: Row;
  isSelf: boolean;
  onUpdated: (next: Row) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const mutation = useUpdateMember();

  function patch(input: Parameters<typeof mutation.mutate>[0]) {
    setError(null);
    mutation.mutate(input, {
      onSuccess: (updated) => onUpdated(updated),
      onError: (err: unknown) => {
        const msg =
          typeof err === "object" && err && "message" in err
            ? String((err as { message: string }).message)
            : "Failed to update member";
        setError(msg);
      },
    });
  }

  const initials =
    row.name
      .split(/\s+/)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .slice(0, 2)
      .join("") ||
    row.email[0]?.toUpperCase() ||
    "·";

  return (
    <div
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-2 py-4 @[620px]:py-2.5 border-b border-[var(--line)] last:border-b-0",
        MEMBER_GRID,
        row.archived && "text-[var(--ink-2)]"
      )}
    >
      <div
        className={cn(
          CELL,
          "col-span-2 @[620px]:col-span-1 flex items-center gap-3 min-w-0"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-8 shrink-0 rounded-full flex items-center justify-center bg-[var(--surface-2)] text-[13px] font-semibold leading-none",
            row.archived ? "text-[var(--muted)]" : "text-[var(--ink-2)]"
          )}
        >
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] leading-[22px] @[620px]:text-[15px] @[620px]:leading-5 font-semibold truncate">
            {row.name}
          </div>
          <input
            defaultValue={row.title ?? ""}
            placeholder="Add title"
            onBlur={(e) => {
              const next = e.target.value.trim();
              if (next !== (row.title ?? "")) {
                patch({ id: row.id, title: next || null });
              }
            }}
            className="-ml-1.5 mt-0.5 w-full max-w-[260px] h-11 md:h-7 px-1.5 text-[16px] md:text-[13px] text-[var(--muted)] placeholder:text-[var(--muted)] bg-transparent border border-transparent rounded-[var(--r-in)] hover:border-[var(--field-border)] focus:border-[var(--focus)] focus:text-[var(--ink)] focus:outline-none transition-colors duration-[160ms] ease-[var(--ease)]"
            aria-label={`Title for ${row.name}`}
          />
        </div>
      </div>
      <div
        className={cn(
          CELL,
          "col-span-2 @[620px]:col-span-1 pl-[60px] @[620px]:pl-4 text-[14px] leading-5 text-[var(--muted)] @[620px]:text-[var(--ink-2)] break-all @[620px]:truncate"
        )}
      >
        {row.email}
      </div>
      <div className={cn(CELL, "pl-[60px] @[620px]:pl-4")}>
        <select
          value={row.role}
          onChange={(e) =>
            patch({ id: row.id, role: e.target.value as MemberRole })
          }
          disabled={isSelf || row.archived || mutation.isPending}
          className="field @[620px]:min-h-9 @[620px]:h-9 max-w-[160px] @[620px]:max-w-none"
          aria-label={`Role for ${row.name}`}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r[0]?.toUpperCase() + r.slice(1)}
            </option>
          ))}
        </select>
        {error && (
          <div className="field-error mt-1.5" role="alert">
            {error}
          </div>
        )}
      </div>
      <div className={cn(CELL, "text-right")}>
        {!isSelf && (
          <Button
            type="button"
            size="sm"
            variant={row.archived ? "default" : "ghost"}
            onClick={() => patch({ id: row.id, archived: !row.archived })}
            disabled={mutation.isPending}
          >
            {row.archived ? "Restore" : "Archive"}
          </Button>
        )}
      </div>
    </div>
  );
}
