"use client";

import Link from "next/link";
import { useState } from "react";
import { QboSyncBadge } from "@/components/invoices/QboSyncBadge";
import { RecordPaymentDialog } from "@/components/invoices/RecordPaymentDialog";
import { SendInvoiceDialog } from "@/components/invoices/SendInvoiceDialog";
import { VoidInvoiceDialog } from "@/components/invoices/VoidInvoiceDialog";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState, LoadingLine } from "@/components/ui/EmptyState";
import {
  ArrowCounterClockwiseIcon,
  CurrencyDollarIcon,
  LinkSimpleIcon,
  PaperPlaneTiltIcon,
  ProhibitIcon,
  WarningCircleIcon,
} from "@/components/ui/icons";
import {
  Breadcrumbs,
  MetaSep,
  PageHeader,
  recordTrail,
} from "@/components/ui/PageHeader";
import { Stat } from "@/components/ui/Stat";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TapeMeter } from "@/components/ui/TapeMeter";
import { useToast } from "@/components/ui/Toast";
import {
  type InvoiceDetail as Invoice,
  useInvoice,
  useInvoicePublicToken,
} from "@/lib/hooks/useInvoices";
import {
  invoiceOutstanding,
  isInvoiceOverdue,
  paymentsPaidTotal,
} from "@/lib/invoices";
import {
  canPay,
  canResend,
  canSend,
  canVoid,
  VOID_BLOCKED_BY_PAYMENTS_MESSAGE,
} from "@/lib/invoices/status";
import { fmtDollar } from "@/lib/utils";

function fmtDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("en-US") : "-";
}

type Payment = Invoice["payments"][number];

/** The money figures: 24px where four columns are tight, 32px with room. */
const STAT_FIGURE = "@[960px]:text-[32px]";

/** Header actions: full width and 52px tall on phones, stacked. */
const PHONE_ACTION = "max-sm:h-[52px] max-sm:w-full max-sm:text-[16px]";

function PaymentRow({ p }: { p: Payment }) {
  const isStripeNet =
    p.method === "stripe" &&
    p.stripeNetAmount != null &&
    p.stripeFeeAmount != null;
  return (
    <div className="flex items-start justify-between gap-3 py-3 border-b border-[var(--line)] last:border-b-0">
      <div className="min-w-0">
        {isStripeNet ? (
          <>
            <div className="text-[14px] leading-5">
              Paid{" "}
              <span className="type-figure font-semibold">
                {fmtDollar(p.amount)}
              </span>
            </div>
            <div className="mt-0.5 text-[13px] text-[var(--muted)]">
              Stripe fee{" "}
              <span className="type-figure">
                {fmtDollar(p.stripeFeeAmount ?? 0)}
              </span>{" "}
              · You netted{" "}
              <span className="type-figure">
                {fmtDollar(p.stripeNetAmount ?? 0)}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="type-figure text-[14px] leading-5 font-semibold">
              {fmtDollar(p.amount)}
            </div>
            <div className="mt-0.5 text-[13px] text-[var(--muted)]">
              <span className="capitalize">{p.method}</span>
              {p.reference ? ` · ${p.reference}` : ""}
            </div>
          </>
        )}
      </div>
      <div className="shrink-0 type-figure text-[13px] leading-[18px] font-normal text-[var(--muted)]">
        {fmtDate(p.paidAt)}
      </div>
    </div>
  );
}

export function InvoiceDetail({
  invoiceId,
  estimateId,
}: {
  invoiceId: number;
  estimateId: number;
}) {
  const { data: inv, isLoading, error } = useInvoice(invoiceId);
  const { showToast } = useToast();
  const publicToken = useInvoicePublicToken(invoiceId);
  const [sendOpen, setSendOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);

  if (isLoading) return <LoadingLine />;
  if (error || !inv)
    return <ErrorState message={(error as Error)?.message ?? "Not found"} />;

  const paid = paymentsPaidTotal(inv.payments);
  const outstanding = invoiceOutstanding(inv);
  const lines = inv.snapshot?.lines ?? [];
  const isVoid = inv.status === "void";
  const isDraft = inv.status === "draft";
  const mayPay = canPay(inv.status);
  const hasPayments = inv.payments.length > 0;
  const overdue = isInvoiceOverdue(inv);
  const paidShare = inv.amount > 0 ? paid / inv.amount : 0;

  async function copyLink() {
    try {
      const { publicToken: token } = await publicToken.mutateAsync();
      const url = `${window.location.origin}/invoice-review/${token}`;
      await navigator.clipboard.writeText(url);
      showToast("Public link copied");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to copy link");
    }
  }

  return (
    <div className="max-w-[1040px]">
      <PageHeader
        kicker={<Breadcrumbs items={recordTrail(inv.trail)} />}
        title={`Invoice #${inv.invoiceNumber}`}
        meta={
          <>
            <StatusBadge status={overdue ? "overdue" : inv.status} />
            <QboSyncBadge invoiceId={inv.id} qboSync={inv.qboSync} />
            <MetaSep />
            <Link
              href={`/customers/${inv.trail.customer.id}`}
              className="inline-flex items-center min-h-11 sm:min-h-0 font-semibold text-[var(--ink-2)] no-underline hover:text-[var(--ink)] hover:underline underline-offset-[3px]"
            >
              {inv.trail.customer.name}
            </Link>
            {inv.sentToEmail ? (
              <>
                <MetaSep />
                <span className="min-w-0 max-sm:basis-full break-all">
                  Sent to {inv.sentToEmail}
                </span>
              </>
            ) : null}
            {inv.hasPublicToken ? (
              <>
                <MetaSep />
                <button
                  type="button"
                  onClick={copyLink}
                  disabled={publicToken.isPending}
                  className="inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 text-[var(--ink)] font-medium underline underline-offset-[3px] decoration-[var(--line-2)] hover:decoration-[var(--ink)] transition-colors duration-[160ms] disabled:opacity-50"
                >
                  <LinkSimpleIcon aria-hidden="true" className="size-[15px]" />
                  copy public link
                </button>
              </>
            ) : null}
          </>
        }
        actions={
          isVoid ? null : (
            <div className="flex w-full flex-col-reverse gap-3 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
              {canVoid(inv.status, hasPayments) ? (
                <Button
                  variant="danger"
                  type="button"
                  className={PHONE_ACTION}
                  onClick={() => setVoidOpen(true)}
                >
                  <ProhibitIcon aria-hidden="true" />
                  Void
                </Button>
              ) : null}
              {canResend(inv.status) ? (
                <Button
                  variant="default"
                  type="button"
                  className={PHONE_ACTION}
                  onClick={() => setSendOpen(true)}
                >
                  <ArrowCounterClockwiseIcon aria-hidden="true" />
                  Resend
                </Button>
              ) : null}
              {canSend(inv.status) ? (
                <Button
                  variant="primary"
                  type="button"
                  className={PHONE_ACTION}
                  onClick={() => setSendOpen(true)}
                >
                  <PaperPlaneTiltIcon aria-hidden="true" />
                  Send
                </Button>
              ) : null}
              {mayPay ? (
                <Button
                  variant="primary"
                  type="button"
                  className={PHONE_ACTION}
                  onClick={() => setPayOpen(true)}
                >
                  <CurrencyDollarIcon aria-hidden="true" />
                  Record payment
                </Button>
              ) : null}
            </div>
          )
        }
      />

      {isVoid ? (
        <p className="-mt-2 mb-6 text-[14px] text-[var(--muted)]">
          This invoice was voided on {fmtDate(inv.voidedAt)}.
        </p>
      ) : hasPayments ? (
        <p className="-mt-2 mb-6 text-[14px] text-[var(--muted)]">
          {VOID_BLOCKED_BY_PAYMENTS_MESSAGE}
        </p>
      ) : null}

      <section className="card @container p-4 md:p-6 mb-4 md:mb-5">
        <div className="grid grid-cols-2 @[720px]:grid-cols-4 gap-x-3 @[720px]:gap-x-6 gap-y-4">
          <Stat
            label="Amount"
            value={fmtDollar(inv.amount)}
            valueClassName={STAT_FIGURE}
          />
          <Stat
            label="Paid"
            value={fmtDollar(paid)}
            valueClassName={STAT_FIGURE}
          />
          <Stat
            label="Outstanding"
            value={fmtDollar(outstanding)}
            valueClassName={STAT_FIGURE}
          />
          <Stat
            label="Due"
            value={fmtDate(inv.dueDate)}
            size="sm"
            valueClassName={overdue ? "mt-2.5 text-[var(--bad)]" : "mt-2.5"}
            sub={
              overdue ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--bad)]">
                  <WarningCircleIcon
                    aria-hidden="true"
                    weight="bold"
                    className="size-[14px]"
                  />
                  Overdue
                </span>
              ) : undefined
            }
          />
        </div>
        {!isVoid ? (
          <div className="mt-5">
            <div aria-hidden="true" className="type-label mb-2">
              Paid share of the invoice amount
            </div>
            <TapeMeter
              value={paidShare}
              label="Paid share of the invoice amount"
            />
          </div>
        ) : null}
      </section>

      <div className="@container">
        <div className="grid grid-cols-1 @[680px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 md:gap-5 items-start">
          <Card title="Breakdown (from estimate)">
            {lines.length === 0 ? (
              <p className="text-[14px] text-[var(--muted)]">
                Line breakdown is captured when the invoice is sent.
              </p>
            ) : (
              <table className="w-full -mt-1">
                <tbody>
                  {lines.map((l, i) => (
                    <tr
                      key={`${l.name}-${i}`}
                      className="border-b border-[var(--line)] last:border-b-0 align-top"
                    >
                      <td className="py-3 pr-4">
                        <div className="text-[15px] leading-5 font-semibold">
                          {l.name}
                        </div>
                        {l.description ? (
                          <div className="mt-0.5 text-[13px] leading-[18px] text-[var(--muted)]">
                            {l.description}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 text-right type-figure text-[15px] leading-5 whitespace-nowrap">
                        {fmtDollar(l.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {paid > 0 ? (
              <>
                <div className="flex justify-between gap-3 text-[14px] leading-5 text-[var(--ink-2)] border-t border-[var(--line-2)] mt-1 pt-3">
                  <span>Invoice total</span>
                  <span className="type-figure">{fmtDollar(inv.amount)}</span>
                </div>
                <div className="flex justify-between gap-3 text-[14px] leading-5 text-[var(--ink-2)] pt-1.5">
                  <span>Paid to date</span>
                  <span className="type-figure">−{fmtDollar(paid)}</span>
                </div>
              </>
            ) : null}
            <div className="flex items-baseline justify-between gap-3 border-t border-[var(--line-2)] mt-2.5 pt-3">
              <span className="text-[15px] leading-5 font-semibold">
                Balance due
              </span>
              <span className="type-stat text-[22px] leading-7">
                {fmtDollar(outstanding)}
              </span>
            </div>
          </Card>

          <div className="flex flex-col gap-4 md:gap-5">
            <Card title="Payments">
              {inv.payments.length === 0 ? (
                <p className="text-[14px] text-[var(--muted)]">
                  No payments yet.
                </p>
              ) : (
                <div className="-my-3">
                  {inv.payments.map((p) => (
                    <PaymentRow key={p.id} p={p} />
                  ))}
                </div>
              )}
            </Card>

            <Card title="Activity">
              {inv.invoiceEvents.length === 0 ? (
                <p className="text-[14px] text-[var(--muted)]">
                  No activity yet.
                </p>
              ) : (
                <ol className="border-l border-[var(--line-2)] pl-4 flex flex-col gap-3">
                  {inv.invoiceEvents.map((e) => (
                    <li key={e.id} className="text-[14px] leading-5">
                      <span className="capitalize font-semibold text-[var(--ink)]">
                        {e.type.replace(/_/g, " ")}
                      </span>
                      {e.actorName ? (
                        <span className="text-[var(--ink-2)]">
                          , {e.actorName}
                        </span>
                      ) : null}
                      <div className="mt-0.5 type-figure text-[13px] leading-[18px] font-normal text-[var(--muted)]">
                        {fmtDate(e.createdAt)}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        </div>
      </div>

      <SendInvoiceDialog
        invoiceId={inv.id}
        estimateId={estimateId}
        invoiceNumber={inv.invoiceNumber}
        customerEmail={inv.sentToEmail ?? inv.customerEmail}
        alreadySent={!isDraft}
        open={sendOpen}
        onClose={() => setSendOpen(false)}
      />
      <RecordPaymentDialog
        invoiceId={inv.id}
        estimateId={estimateId}
        outstanding={outstanding}
        open={payOpen}
        onClose={() => setPayOpen(false)}
      />
      <VoidInvoiceDialog
        invoiceId={inv.id}
        estimateId={estimateId}
        invoiceNumber={inv.invoiceNumber}
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
      />
    </div>
  );
}
