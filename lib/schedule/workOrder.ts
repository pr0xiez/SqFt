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

// Both the schedule and work order use this filter before serializing text.
// Keep the separator between adjacent instructions. Never split a thousands
// group, decimal, fraction or hyphenated measurement into separate clauses.
const boundary =
  /((?<=[.!?])(?<!\bsq\.)\s+|(?:;|,(?!\d{3}\b)| ?[–—])\s*| - +)/iu;
const currency =
  /\p{Sc}|\b(?:usd|cad|eur|gbp|mxn|dollars?|bucks?|cents?)\b|\d(?:usd|cad|eur|gbp|mxn)\b/iu;
const pricing =
  /\b(?:prices?|priced|pricing|rates?|costs?|subtotals?|tax(?:es)?|mark[ -]?ups?|margins?|profits?|discounts?|fees?|amounts?|quot(?:es?|ed|ing)|allowances?)\b/iu;
const payment =
  /\b(?:deposits?|invoic\w*|bill(?:s|ed|ing)|payments?|pay(?:s|ing)?|paid|unpaid|cash|cheques?|owed?|cod|collect(?:ed|ing)?|due|refunds?)\b/iu;
const paymentContext =
  /\b(?:checks?\s*(?:#|:|(?:for\s+)?\d|payable\b)|(?:a|the|by|bring|receive|request|pick up)\s+check\b|bill\s*[:#\d]|totals?\s*(?:(?:is|of|comes to)\s+)?[:=\d]|(?:labor|materials?)\s*:?\s*\d)/iu;
const unitRate =
  /\d\s*(?:\/|per\s+)\s*(?:sq\.?\s*ft|square\s+(?:foot|feet)|sf|ft²?|lf|hr|hour|unit|each|day)\b/iu;

// Remove measurements only from the classification input. An amount can
// stand alone after a financial sentence, but "1,200 sq ft" is a quantity.
const dimensions = /\b\d+(?:\.\d+)?\s*[x×]\s*\d+(?:\.\d+)?/giu;
const measurement =
  /\b\d[\d,]*(?:\.\d+)?\s*(?:%|['"′″]|(?:sq\.?\s*ft|square\s+(?:foot|feet)|ft|sf|lf|feet|foot|inches|inch|in|mm|cm|percent|(?:oak )?treads?|boxes)\b)/giu;
const bareAmount = /\b(?:\d{1,3}(?:,\d{3})+|\d+\.\d{2})\b/u;

function isFinancial(clause: string) {
  if (
    currency.test(clause) ||
    pricing.test(clause) ||
    payment.test(clause) ||
    unitRate.test(clause)
  ) {
    return true;
  }

  // Some common financial words double as installation instructions.
  const rest = clause
    .replace(dimensions, "")
    .replace(measurement, "")
    .replace(/\bbalance\s+(?:the\s+)?(?:sub-?)?floor\b/giu, "")
    .replace(/\bcharge\s+(?:the\s+)?(?:\w+\s+)?batter(?:y|ies)\b/giu, "");
  return (
    bareAmount.test(rest) ||
    /\b(?:balances?|charges?)\b/iu.test(rest) ||
    paymentContext.test(rest)
  );
}

function filterLine(line: string): string {
  // Capturing the delimiter leaves clauses at even indexes.
  const parts = line.split(boundary);
  let text = "";
  let previous = -1;
  for (let i = 0; i < parts.length; i += 2) {
    const clause = parts[i].trim();
    if (!clause || isFinancial(clause)) continue;
    if (previous >= 0) {
      // If redaction separated two directions, keep them distinct.
      const join = /[.!?]$/.test(text) ? " " : "; ";
      text += previous === i - 2 ? parts[i - 1] : join;
    }
    text += clause;
    previous = i;
  }
  return text;
}

export function crewText(value?: string | null): string | null {
  return (
    value?.split(/\r?\n/).map(filterLine).filter(Boolean).join("\n") || null
  );
}
