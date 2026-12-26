import type { RoomSegment } from "@/lib/utils";

/** The complete installer read model. Never pass estimate or snapshot rows to the UI. */
export interface WorkOrder {
  title: string;
  date: string;
  endDate: string | null;
  startTime: string;
  endTime: string;
  customer: string;
  phone: string | null;
  address: string | null;
  notes: string[];
  area: number;
  rooms: {
    id: number;
    name: string;
    boxes: RoomSegment[];
    sqft: number;
    note: string | null;
  }[];
  scope: {
    id: number;
    name: string;
    description: string | null;
    quantity: number | null;
    unit: string;
  }[];
}

// Office staff sometimes mix instructions and financial details in free text.
// Drop the financial sentence, keeping independent instructions on the same line.
const moneyWords =
  /\b(?:usd|cad|eur|gbp|mxn|dollars?|bucks?|cents?|prices?|priced|pricing|rates?|costs?|subtotals?|totals?|tax(?:es)?|mark[ -]?ups?|deposits?|invoic\w*|bill(?:s|ed|ing)|payments?|pay|paid|unpaid|cash|cheques?|owed?|balances?|margins?|profits?|discounts?|fees?|charges?|amounts?)\b/iu;
const amount =
  /\p{Sc}|\d\s*(?:%|(?:usd|cad|eur|gbp|mxn)\b|(?:\/|per\s+)\s*(?:sq\.?\s*ft|sf|ft²?|lf|hr|hour|unit|each|day)\b)|\bbill\s*[:#\d]/iu;

export function crewText(value?: string | null): string | null {
  if (!value) return null;
  return (
    value
      .split(/\r?\n/)
      .map((line) =>
        line
          .split(/(?<=[.!?;])\s+/)
          .filter((part) => !moneyWords.test(part) && !amount.test(part))
          .join(" ")
          .trim()
      )
      .filter(Boolean)
      .join("\n") || null
  );
}
