import { Column, Img, Row, Section, Text } from "@react-email/components";
import type { CSSProperties } from "react";
import { brandInitials, brandTokens, NEUTRALS } from "@/lib/brand/brandTokens";

/**
 * Studio look for customer emails, in the contractor's colour. Email clients
 * don't do dark mode reliably, so only the light token values are used, as
 * literal hex (no CSS variables in email).
 */

const FONT = "Geist, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const MONO = "'Geist Mono', ui-monospace, 'SF Mono', Menlo, monospace";
const INK_2 = "#3F4247";
const MUTED = "#686C73";
const LINE = "#E6E6E1";

export const emailStyles = {
  main: {
    backgroundColor: NEUTRALS.light.bg,
    fontFamily: FONT,
    color: NEUTRALS.light.ink,
    padding: "24px 0",
  },
  container: {
    backgroundColor: NEUTRALS.light.surface,
    border: `1px solid ${LINE}`,
    borderRadius: "16px",
    padding: "32px",
    maxWidth: "560px",
    margin: "0 auto",
  },
  orgName: {
    fontSize: "18px",
    lineHeight: "24px",
    fontWeight: 600,
    color: NEUTRALS.light.ink,
    margin: "0",
  },
  muted: {
    fontSize: "13px",
    lineHeight: "18px",
    color: MUTED,
    margin: "0",
  },
  figureMuted: {
    fontSize: "13px",
    lineHeight: "18px",
    color: MUTED,
    margin: "0",
    fontFamily: MONO,
  },
  hr: { borderColor: LINE, borderTopWidth: "1px", margin: "20px 0" },
  para: {
    fontSize: "15px",
    lineHeight: "24px",
    color: INK_2,
    margin: "12px 0 0",
  },
  card: {
    border: `1px solid ${LINE}`,
    borderRadius: "16px",
    backgroundColor: NEUTRALS.light.surface,
    padding: "20px",
    margin: "20px 0 0",
  },
  label: {
    fontSize: "13px",
    lineHeight: "18px",
    color: MUTED,
    margin: "0",
  },
  figure: {
    fontFamily: MONO,
    fontVariantNumeric: "tabular-nums",
    fontSize: "28px",
    lineHeight: "32px",
    fontWeight: 500,
    letterSpacing: "-0.02em",
    color: NEUTRALS.light.ink,
    margin: "4px 0 0",
  },
  fallback: {
    fontSize: "12px",
    lineHeight: "16px",
    color: MUTED,
    margin: "12px 0 0",
    wordBreak: "break-all",
  },
  note: {
    fontSize: "13px",
    lineHeight: "20px",
    color: MUTED,
    margin: "24px 0 0",
  },
  footer: {
    fontSize: "12px",
    lineHeight: "16px",
    color: MUTED,
    margin: "0",
  },
} satisfies Record<string, CSSProperties>;

/** The pill button in the contractor's colour. */
export function brandButtonStyle(brandColor: string | null | undefined) {
  const { brand, onBrand } = brandTokens(brandColor).light;
  return {
    backgroundColor: brand,
    color: onBrand,
    padding: "14px 28px",
    borderRadius: "999px",
    fontSize: "15px",
    lineHeight: "20px",
    fontWeight: 500,
    textDecoration: "none",
    display: "inline-block",
  } satisfies CSSProperties;
}

/**
 * The contractor's letterhead: their logo, or their initials on the brand
 * wash, then their name and phone.
 */
export function EmailOrgHeader({
  orgName,
  orgPhone,
  orgLogo,
  brandColor,
}: {
  orgName: string;
  orgPhone: string | null;
  orgLogo: string | null;
  brandColor?: string | null;
}) {
  const { brandWash, brandInk } = brandTokens(brandColor).light;
  const initials = brandInitials(orgName);
  return (
    <Section>
      {orgLogo ? (
        <Img
          src={orgLogo}
          alt={orgName}
          height={36}
          style={{ marginBottom: "12px" }}
        />
      ) : null}
      <Row>
        {!orgLogo && initials ? (
          <Column style={{ width: "52px", verticalAlign: "middle" }}>
            <div
              aria-hidden="true"
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "12px",
                backgroundColor: brandWash,
                color: brandInk,
                fontSize: "15px",
                lineHeight: "40px",
                fontWeight: 600,
                textAlign: "center",
              }}
            >
              {initials}
            </div>
          </Column>
        ) : null}
        <Column style={{ verticalAlign: "middle" }}>
          <Text style={emailStyles.orgName}>{orgName}</Text>
          {orgPhone ? (
            <Text style={emailStyles.figureMuted}>{orgPhone}</Text>
          ) : null}
        </Column>
      </Row>
    </Section>
  );
}
