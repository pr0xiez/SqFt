"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { RoomSection } from "@/components/siteMeasures/RoomSection";
import { SiteMeasureEstimatesCard } from "@/components/siteMeasures/SiteMeasureEstimatesCard";
import { Button } from "@/components/ui/Button";
import { ErrorState, LoadingLine } from "@/components/ui/EmptyState";
import { ArrowRightIcon } from "@/components/ui/icons";
import {
  Breadcrumbs,
  MetaSep,
  PageHeader,
  recordTrail,
} from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/Toast";
import { useCreateEstimate } from "@/lib/hooks/useEstimates";
import {
  useSiteMeasure,
  useUpdateSiteMeasure,
} from "@/lib/hooks/useSiteMeasures";
import { estTotalArea } from "@/lib/utils";

interface Props {
  siteMeasureId: number;
}

export function SiteMeasureBuilderView({ siteMeasureId }: Props) {
  const router = useRouter();
  const editor = useRef<{ flush: () => Promise<boolean> }>(null);
  const { data: siteMeasure, isLoading } = useSiteMeasure(siteMeasureId);
  const updateSiteMeasure = useUpdateSiteMeasure(siteMeasureId);
  const createEstimate = useCreateEstimate();
  const { showToast } = useToast();

  async function handleCreateEstimate() {
    try {
      if (editor.current && !(await editor.current.flush())) return;
      const newEstimate = await createEstimate.mutateAsync({ siteMeasureId });
      router.push(`/estimates/${newEstimate.id}`);
    } catch {
      showToast("Failed to create estimate");
    }
  }

  if (isLoading) {
    return <LoadingLine label="Loading site measure…" className="py-8" />;
  }

  if (!siteMeasure) {
    return <ErrorState message="Site measure not found." className="px-0" />;
  }

  const rooms = (siteMeasure.items ?? []).filter((i) => i.type === "room");
  const totalArea = estTotalArea(siteMeasure.items ?? []);
  const location = siteMeasure.location;

  return (
    <>
      <PageHeader
        kicker={
          <Breadcrumbs items={recordTrail({ customer: location?.customer })} />
        }
        title={`Site Measure #${siteMeasure.siteMeasureNumber ?? siteMeasure.id}`}
        meta={
          <>
            <span>
              {new Date(siteMeasure.date).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
            <MetaSep />
            <span>
              <span className="type-figure text-[var(--ink-2)]">
                {rooms.length}
              </span>{" "}
              room{rooms.length === 1 ? "" : "s"}
            </span>
            <MetaSep />
            <span>
              <span className="type-figure text-[var(--ink-2)]">
                {Math.round(totalArea)}
              </span>{" "}
              sqft
            </span>
          </>
        }
        actions={
          <Button
            variant="primary"
            className="max-sm:w-full max-sm:h-[52px]"
            onClick={handleCreateEstimate}
            disabled={createEstimate.isPending}
          >
            {createEstimate.isPending ? "Creating…" : "+ Create Estimate"}
          </Button>
        }
      />

      {/* Rooms are the work; the record context sits beside them when the
          container has room, and above them on phones. */}
      <div className="@container">
        <div className="grid gap-4 items-start @[840px]:grid-cols-[minmax(0,1fr)_340px] @[840px]:gap-6">
          <div className="flex flex-col gap-4 min-w-0 @[840px]:col-start-2 @[840px]:row-start-1">
            {/* Location / customer */}
            {location && (
              <div className="card flex flex-col gap-1 p-4 md:p-5">
                <div className="type-label">
                  {location.label ? `Location · ${location.label}` : "Location"}
                </div>
                <div className="text-[16px] leading-6 font-semibold">
                  {location.customer?.name ?? "-"}
                </div>
                <div className="text-[14px] leading-5 text-[var(--muted)] [overflow-wrap:anywhere]">
                  {location.address}
                </div>
                {location.customer && (
                  <div className="mt-3">
                    <Button
                      size="sm"
                      onClick={() =>
                        router.push(
                          `/customers/${siteMeasure.location?.customer?.id}`
                        )
                      }
                    >
                      View customer
                      <ArrowRightIcon aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Estimates card */}
            <SiteMeasureEstimatesCard estimates={siteMeasure.estimates ?? []} />
          </div>

          {/* Rooms */}
          <div className="min-w-0 @[840px]:col-start-1 @[840px]:row-start-1">
            <RoomSection
              key={siteMeasure.id}
              ref={editor}
              siteMeasure={siteMeasure}
              onSave={async (items, roomSave) => {
                try {
                  const saved = await updateSiteMeasure.mutateAsync({
                    items,
                    roomSave,
                  });
                  return saved.items;
                } catch (error) {
                  showToast(
                    "Save failed",
                    error instanceof Error ? error.message : undefined
                  );
                  return undefined;
                }
              }}
            />
          </div>
        </div>
      </div>
    </>
  );
}
