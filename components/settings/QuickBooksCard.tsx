"use client";

import { Button } from "@/components/ui/Button";
import {
  CheckCircleIcon,
  CircleDashedIcon,
  WarningCircleIcon,
} from "@/components/ui/icons";
import { Tag } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";
import type { QboStatus } from "@/lib/hooks/useQbo";
import { useQboConnect, useQboDisconnect } from "@/lib/hooks/useQbo";

/**
 * Connection card for Settings → Integrations. States:
 *   unconfigured (env absent)      → card hidden entirely
 *   no connection                  → Connect to QuickBooks
 *   connected + active             → company name, health counts, disconnect
 *   connected + disconnected      → reconnect banner
 */
export function QuickBooksCard({ status }: { status: QboStatus }) {
  const connect = useQboConnect();
  const disconnect = useQboDisconnect();

  if (!status.configured) return null;

  const { connection, health } = status;
  const needsReauth =
    connection !== null && connection.status === "disconnected";

  return (
    <section className="card p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
            <h2 className="type-heading">QuickBooks Online</h2>
            {connection === null ? (
              <Tag icon={CircleDashedIcon}>Not connected</Tag>
            ) : needsReauth ? (
              <Tag tone="bad" icon={WarningCircleIcon}>
                Needs reconnect
              </Tag>
            ) : (
              <Tag tone="ok" icon={CheckCircleIcon}>
                Connected
              </Tag>
            )}
          </div>
          {connection === null ? (
            <p className="text-[16px] leading-6 sm:text-[15px] sm:leading-[22px] text-[var(--ink-2)] max-w-[60ch]">
              Push customers, sent invoices, and payments into your QuickBooks
              company. Included, no extra fee. SqFt stays the source of truth;
              changes in QuickBooks never change SqFt records. Sent invoices,
              payments, and voids sync right away. Customer edits sync in an
              automatic sync that runs once a day.
            </p>
          ) : (
            <p className="text-[16px] leading-6 sm:text-[15px] sm:leading-[22px] text-[var(--ink-2)]">
              Connected to{" "}
              <strong className="font-semibold text-[var(--ink)]">
                {connection.companyName ?? "your company"}
              </strong>
              {connection.lastSyncedAt ? (
                <>
                  {" · last synced "}
                  <span className="type-figure text-[14px]">
                    {new Date(connection.lastSyncedAt).toLocaleString("en-US")}
                  </span>
                </>
              ) : null}
            </p>
          )}
        </div>
        {connection !== null && !needsReauth ? (
          <Button
            variant="danger"
            size="sm"
            type="button"
            onClick={() => disconnect.mutate()}
            disabled={disconnect.isPending}
          >
            {disconnect.isPending ? "Disconnecting…" : "Disconnect"}
          </Button>
        ) : null}
      </div>

      {needsReauth ? (
        <div
          className="mt-5 flex gap-3 rounded-[var(--r)] bg-[var(--bad-wash)] px-4 py-3.5"
          role="alert"
        >
          <WarningCircleIcon
            aria-hidden="true"
            className="size-5 shrink-0 mt-px text-[var(--bad)]"
          />
          <div className="min-w-0">
            <p className="text-[15px] leading-[22px] font-semibold text-[var(--ink)]">
              QuickBooks needs to be reconnected
            </p>
            <p className="mt-1 mb-3 text-[14px] leading-5 text-[var(--ink-2)]">
              The authorization expired or was revoked. Pending syncs are held
              (nothing is lost) and resume as soon as you reconnect.
            </p>
            <Button
              variant="primary"
              size="sm"
              type="button"
              onClick={() => connect.mutate()}
              disabled={connect.isPending}
            >
              {connect.isPending ? "Redirecting…" : "Reconnect"}
            </Button>
          </div>
        </div>
      ) : null}

      {connection === null ? (
        <Button
          variant="primary"
          type="button"
          className="mt-5 max-sm:w-full max-sm:h-[52px] max-sm:text-[16px]"
          onClick={() => connect.mutate()}
          disabled={connect.isPending}
        >
          {connect.isPending ? "Redirecting…" : "Connect to QuickBooks"}
        </Button>
      ) : null}

      {connection !== null && health !== null ? (
        <dl className="mt-5 pt-5 border-t border-[var(--line)] grid grid-cols-3 gap-4 max-w-[420px]">
          <div>
            <dt className="type-label">Synced</dt>
            <dd className="type-stat mt-1.5 text-[22px]">{health.done}</dd>
          </div>
          <div>
            <dt className="type-label">Pending</dt>
            <dd className="type-stat mt-1.5 text-[22px]">
              {health.pending + health.pausedAuth}
            </dd>
          </div>
          <div>
            <dt className="type-label">Failed</dt>
            <dd
              className={cn(
                "type-stat mt-1.5 text-[22px]",
                health.failed > 0 && "text-[var(--bad)]"
              )}
            >
              {health.failed}
            </dd>
          </div>
        </dl>
      ) : null}

      {connection !== null && !needsReauth ? (
        <div className="mt-5 pt-5 border-t border-[var(--line)] max-w-[60ch]">
          <h3 className="text-[16px] leading-[22px] font-semibold">
            Automatic sync
          </h3>
          <p className="mt-1.5 text-[15px] leading-[22px] sm:text-[14px] text-[var(--ink-2)]">
            Sent invoices, payments, and voids go to QuickBooks right away.
            Customer edits and retries of anything that didn't go through wait
            for the automatic sync, which runs once a day. Opening this page
            also runs a sync. Anything marked Failed needs you to retry it.
          </p>
        </div>
      ) : null}

      {connection !== null ? (
        <p className="mt-5 text-[13px] leading-5 text-[var(--muted)]">
          Stripe payments post gross: record Stripe's processing fee in
          QuickBooks from your Stripe statement.
        </p>
      ) : null}
    </section>
  );
}
