"use client";

export function SectionHead({
  title,
  kicker,
}: {
  title: string;
  kicker: string;
}) {
  return (
    <div className="pb-4 mb-2 border-b border-[var(--line)]">
      <h2 className="text-[22px] leading-[26px] font-semibold tracking-[-0.02em]">
        {title}
      </h2>
      <p className="mt-1 text-[14px] leading-5 text-[var(--muted)]">{kicker}</p>
    </div>
  );
}

export function FieldRow({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  /** Id of the single control this row labels, when there is one. */
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 @[400px]:grid-cols-[180px_minmax(0,1fr)] gap-x-8 gap-y-2 py-3">
        <div className="@[400px]:pt-2.5">
          {htmlFor ? (
            <label htmlFor={htmlFor} className="type-label block">
              {label}
            </label>
          ) : (
            <div className="type-label">{label}</div>
          )}
          {hint && (
            <div className="mt-1.5 text-[13px] leading-[18px] text-[var(--muted)] @[400px]:max-w-[180px]">
              {hint}
            </div>
          )}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

/** Wrapper kept for layout; `select.field` draws its own caret. */
export function SelWrap({ children }: { children: React.ReactNode }) {
  return <div className="relative w-full">{children}</div>;
}
