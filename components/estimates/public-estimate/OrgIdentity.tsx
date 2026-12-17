import { brandInitials } from "@/lib/brand/brandTokens";

interface Props {
  name: string;
  logo: string | null;
}

/**
 * The contractor at the top of a customer-facing page: their logo, or their
 * initials on the brand wash, then their name. Shared by the estimate and
 * invoice review pages.
 */
export function OrgIdentity({ name, logo }: Props) {
  const initials = brandInitials(name);
  return (
    <div className="flex items-center gap-3 min-w-0">
      {logo ? (
        // biome-ignore lint/performance/noImgElement: customer-facing static logo URL
        <img src={logo} alt="" height={40} className="h-10 w-auto shrink-0" />
      ) : initials ? (
        <div
          aria-hidden="true"
          className="size-10 shrink-0 rounded-[var(--r)] bg-[var(--brand-wash)] text-[var(--brand-ink)] grid place-items-center text-[15px] leading-none font-semibold"
        >
          {initials}
        </div>
      ) : null}
      <div className="min-w-0 text-[16px] leading-[22px] font-semibold text-[var(--ink)]">
        {name}
      </div>
    </div>
  );
}
