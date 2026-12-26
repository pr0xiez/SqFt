interface Props {
  estimateNumber: number;
  date: Date | string;
  org: {
    address: string | null;
    phone: string | null;
    licenseNumber: string | null;
  };
}

/** The document's title block; the contractor's name and logo sit in the bar above. */
export function Letterhead({ estimateNumber, date, org }: Props) {
  const dateLabel = new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const hasContact = org.address || org.phone || org.licenseNumber;

  return (
    <div className="@container mb-6">
      <div className="flex flex-col gap-4 @[560px]:flex-row @[560px]:items-start @[560px]:justify-between @[560px]:gap-8">
        <div className="min-w-0">
          <p className="type-label">Site Measure &amp; Proposal</p>
          <h1 className="type-display mt-1">Estimate</h1>
          <p className="mt-1 text-[16px] leading-6 text-[var(--ink-2)]">
            <span className="type-figure">#{estimateNumber}</span> · {dateLabel}
          </p>
        </div>
        {hasContact ? (
          <address className="not-italic min-w-0 text-[14px] leading-5 text-[var(--muted)] @[560px]:text-right @[560px]:pt-6">
            {org.address ? <div>{org.address}</div> : null}
            {org.phone ? (
              <div className="type-figure text-[var(--ink-2)]">{org.phone}</div>
            ) : null}
            {org.licenseNumber ? (
              <div>
                License{" "}
                <span className="type-figure text-[var(--ink-2)]">
                  #{org.licenseNumber}
                </span>
              </div>
            ) : null}
          </address>
        ) : null}
      </div>
    </div>
  );
}
