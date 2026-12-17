interface Props {
  customer: { name: string; address: string | null } | null;
}

export function PartiesBlock({ customer }: Props) {
  return (
    <div className="mb-8">
      <div className="type-label">Prepared for</div>
      <div className="type-heading mt-1">{customer?.name ?? "-"}</div>
      {customer?.address && (
        <div className="mt-0.5 text-[15px] leading-[22px] text-[var(--ink-2)] whitespace-pre-line">
          {customer.address}
        </div>
      )}
    </div>
  );
}
