"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { CheckIcon, WarningCircleIcon } from "@/components/ui/icons";
import { readApiError } from "@/lib/api/errors";

interface Props {
  token: string;
  priceVersion: string;
  onDeclineClick: () => void;
}

export function PublicEstimateAcceptBlock({
  token,
  priceVersion,
  onDeclineClick,
}: Props) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onApprove() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/estimate-review/${token}/approve`, {
        method: "POST",
        headers: { "X-Estimate-Version": priceVersion },
      });
      if (!res.ok) {
        const { code, message } = await readApiError(
          res,
          `Failed (${res.status})`
        );
        if (code === "ESTIMATE_CHANGED") {
          setChanged(true);
          return;
        }
        if (res.status !== 409) throw new Error(message);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit");
      setSubmitting(false);
    }
  }

  if (changed) {
    return (
      <section className="card mt-8 p-5 sm:p-6 print:hidden">
        <div role="alert">
          <h2 className="type-title">This estimate was updated</h2>
          <p className="mt-2 text-[16px] leading-6 text-[var(--ink-2)]">
            Your approval wasn’t recorded. Reload to review the new price before
            approving.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="lg"
          className="mt-5 w-full"
          onClick={() => window.location.reload()}
        >
          Reload estimate
        </Button>
      </section>
    );
  }

  return (
    <section className="card mt-8 p-5 sm:p-6 print:hidden">
      <div className="text-[13px] leading-[18px] font-medium text-[var(--brand-ink)]">
        Approve
      </div>
      <h2 className="type-title mt-1.5">Ready to move forward?</h2>
      <p className="mt-2 text-[16px] leading-6 text-[var(--ink-2)] max-w-[52ch]">
        Approve this estimate to get on the schedule. We'll follow up to confirm
        the details.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-[var(--r)] bg-[var(--bad-wash)] px-4 py-3 text-[15px] leading-[22px] text-[var(--bad)]"
        >
          <WarningCircleIcon
            aria-hidden="true"
            className="size-[18px] shrink-0 mt-0.5"
          />
          <span className="min-w-0">{error}</span>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-3">
        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={submitting}
          onClick={onApprove}
        >
          <CheckIcon aria-hidden="true" weight="bold" />
          {submitting ? "Submitting…" : "Approve & get on the schedule"}
        </Button>
        <Button
          type="button"
          variant="default"
          size="lg"
          className="w-full"
          onClick={onDeclineClick}
        >
          Decline
        </Button>
      </div>
    </section>
  );
}
