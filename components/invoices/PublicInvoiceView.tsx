import { OrgIdentity } from "@/components/estimates/public-estimate/OrgIdentity";
import { PayInvoiceButton } from "@/components/invoices/PayInvoiceButton";
import { Banner, PaymentConfirm } from "@/components/invoices/PaymentConfirm";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { brandStyleSheet, brandTokens } from "@/lib/brand/brandTokens";
import { fmtDollar } from "@/lib/utils";

export interface PublicInvoice {
  invoiceNumber: number;
  status: string;
  dueLabel: string | null;
  /** The full invoice amount. */
  amountFormatted: string;
  /** Sum of recorded payments; null when nothing has been paid yet. */
  paidFormatted: string | null;
  /** amount − payments — what the customer still owes. */
  balanceDueFormatted: string;
  memo: string | null;
  terms: string;
  paymentInstructions: string;
  /** True when the org has an active Stripe Connect account and there is a
   *  balance remaining. Replaces the old static `payUrl` field. */
  canPayOnline: boolean;
  /** The invoice's public token — passed through to PayInvoiceButton. */
  token: string;
  /** Reflects the ?pay= query param set by Stripe's return URL. */
  payResult: "success" | "cancelled" | null;
  /** The Checkout Session ID from ?session_id=; present only on success return. */
  sessionId: string | null;
  org: {
    name: string;
    phone: string | null;
    address: string | null;
    logo: string | null;
    /** `Organization.brandColor`, read live. Missing or invalid: neutral. */
    brandColor?: string | null;
  };
  customer: { name: string | null; address: string | null } | null;
  lines: Array<{ name: string; description: string | null; amount: number }>;
}

export function PublicInvoiceView({ invoice }: { invoice: PublicInvoice }) {
  const settled = invoice.status === "paid";
  return (
    <main
      data-brand-root=""
      className="min-h-dvh bg-[var(--bg)] text-[var(--ink)] px-4 pt-5 pb-16 sm:px-8 sm:pt-12 print:p-0 print:bg-transparent"
    >
      <style>{brandStyleSheet(brandTokens(invoice.org.brandColor))}</style>
      <div className="max-w-[760px] mx-auto">
        <header className="mb-8">
          <OrgIdentity name={invoice.org.name} logo={invoice.org.logo} />
          <div className="mt-4 print:hidden">
            <StatusBadge status={invoice.status} />
          </div>
        </header>

        <article>
          <div className="@container mb-8">
            <div className="flex flex-col gap-4 @[560px]:flex-row @[560px]:items-start @[560px]:justify-between @[560px]:gap-8">
              <div className="min-w-0">
                <h1 className="type-display">Invoice</h1>
                <p className="mt-1 text-[16px] leading-6 text-[var(--ink-2)]">
                  <span className="type-figure">#{invoice.invoiceNumber}</span>
                  {invoice.dueLabel ? <> · Due {invoice.dueLabel}</> : null}
                </p>
              </div>
              {invoice.org.address || invoice.org.phone ? (
                <address className="not-italic min-w-0 text-[14px] leading-5 text-[var(--muted)] @[560px]:text-right @[560px]:pt-6">
                  {invoice.org.address ? (
                    <div>{invoice.org.address}</div>
                  ) : null}
                  {invoice.org.phone ? (
                    <div className="type-figure text-[var(--ink-2)]">
                      {invoice.org.phone}
                    </div>
                  ) : null}
                </address>
              ) : null}
            </div>
          </div>

          {invoice.customer || invoice.terms ? (
            <div className="@container mb-8">
              <div className="grid grid-cols-1 gap-x-8 gap-y-5 @[560px]:grid-cols-2">
                {invoice.customer ? (
                  <section>
                    <div className="type-label">Bill to</div>
                    <div className="type-heading mt-1">
                      {invoice.customer.name}
                    </div>
                    {invoice.customer.address ? (
                      <div className="mt-0.5 text-[15px] leading-[22px] text-[var(--ink-2)] whitespace-pre-line">
                        {invoice.customer.address}
                      </div>
                    ) : null}
                  </section>
                ) : null}
                {invoice.terms ? (
                  <section>
                    <div className="type-label">Terms</div>
                    <div className="mt-1 text-[15px] leading-[22px] text-[var(--ink-2)] whitespace-pre-line">
                      {invoice.terms}
                    </div>
                  </section>
                ) : null}
              </div>
            </div>
          ) : null}

          <section>
            <h2 className="type-heading">Line items</h2>
            <div className="card mt-3 px-4 sm:px-6 py-1 print:shadow-none">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line-2)] type-label">
                    <th
                      scope="col"
                      className="pt-3 pb-2 pr-4 text-left font-medium"
                    >
                      Description
                    </th>
                    <th
                      scope="col"
                      className="pt-3 pb-2 text-right font-medium"
                    >
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.lines.map((line, i) => (
                    <tr
                      key={`${line.name}-${i}`}
                      className={
                        i > 0 ? "border-t border-[var(--line)]" : undefined
                      }
                    >
                      <td className="py-3.5 pr-4 align-top">
                        <div className="text-[16px] leading-6 font-medium">
                          {line.name}
                        </div>
                        {line.description ? (
                          <div className="mt-0.5 text-[14px] leading-5 text-[var(--muted)]">
                            {line.description}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 text-right align-top whitespace-nowrap type-figure text-[16px] leading-6">
                        {fmtDollar(line.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-6">
            {invoice.paidFormatted ? (
              <div className="mb-2 space-y-2">
                <div className="flex justify-between gap-4 text-[15px] leading-[22px] text-[var(--ink-2)]">
                  <span>Invoice total</span>
                  <span className="type-figure whitespace-nowrap">
                    {invoice.amountFormatted}
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[15px] leading-[22px] text-[var(--ink-2)]">
                  <span>Paid to date</span>
                  <span className="type-figure whitespace-nowrap">
                    −{invoice.paidFormatted}
                  </span>
                </div>
              </div>
            ) : null}
            <div className="flex items-baseline justify-between gap-3 pt-3 border-t border-[var(--line-2)]">
              <span className="text-[15px] leading-[22px] font-semibold">
                Balance due
              </span>
              <span
                className={`type-stat text-[28px] sm:text-[32px] text-right whitespace-nowrap ${settled ? "text-[var(--ink)]" : "text-[var(--brand-ink)]"}`}
              >
                {invoice.balanceDueFormatted}
              </span>
            </div>
          </section>

          {invoice.payResult === "success" && invoice.sessionId ? (
            // Only a verified session (via PaymentConfirm) may show a confirmation.
            // `?pay=success` alone is unverified and must not render a banner.
            <PaymentConfirm
              token={invoice.token}
              sessionId={invoice.sessionId}
            />
          ) : invoice.payResult === "cancelled" ? (
            <Banner tone="neutral" icon="info">
              Payment cancelled.
            </Banner>
          ) : null}

          {invoice.canPayOnline ? (
            <div className="mt-6 pt-6 border-t border-[var(--line)] flex sm:justify-end print:hidden">
              <PayInvoiceButton token={invoice.token} />
            </div>
          ) : null}

          {invoice.paymentInstructions ? (
            <p className="mt-6 text-[13px] leading-5 text-[var(--muted)] whitespace-pre-line">
              {invoice.paymentInstructions}
            </p>
          ) : null}
        </article>
      </div>
    </main>
  );
}
