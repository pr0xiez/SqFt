import { notFound, redirect } from "next/navigation";
import { InvoiceDetail } from "@/components/invoices/InvoiceDetail";
import { hasMinRole, homePathFor } from "@/lib/auth/permissions";
import { getInvoice } from "@/lib/repositories";
import { parseRouteId } from "@/lib/routeParams";
import { requireSession } from "@/lib/tenant";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function InvoicePage({ params }: Props) {
  const { user } = await requireSession();
  if (!hasMinRole(user.role, "lead")) redirect(homePathFor(user.role));
  const { id } = await params;
  const invoiceId = parseRouteId(id);

  const invoice = await getInvoice(invoiceId, user.orgId);
  if (!invoice) notFound();

  return (
    <InvoiceDetail invoiceId={invoiceId} estimateId={invoice.estimateId} />
  );
}
