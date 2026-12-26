"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { DownloadSimpleIcon } from "@/components/ui/icons";
import { OrgIdentity } from "./OrgIdentity";

interface Props {
  /** The contractor whose document this is. */
  org: { name: string; logo: string | null };
  /** Under the bar: the document's status. */
  children?: ReactNode;
}

/**
 * The bar above the public document: the contractor's logo or initials and
 * name, the PDF action, and the document's status under them.
 */
export function PublicEstimateHeader({ org, children }: Props) {
  return (
    <header className="mb-8">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <OrgIdentity name={org.name} logo={org.logo} />
        <Button
          type="button"
          variant="default"
          size="md"
          className="print:hidden"
          onClick={() => window.print()}
        >
          <DownloadSimpleIcon aria-hidden="true" />
          Download PDF
        </Button>
      </div>
      {children ? (
        <div className="min-w-0 mt-4 print:hidden">{children}</div>
      ) : null}
    </header>
  );
}
