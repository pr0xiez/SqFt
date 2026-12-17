import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { brandButtonStyle, EmailOrgHeader, emailStyles as s } from "./studio";

export interface CustomerInvoiceEmailProps {
  customerName: string;
  orgName: string;
  orgPhone: string | null;
  orgLogo: string | null;
  /** `Organization.brandColor`: the button and initials take it. */
  brandColor?: string | null;
  invoiceNumber: number;
  amountFormatted: string;
  dueLabel: string | null;
  coverNote?: string;
  paymentInstructions?: string;
  payUrl: string | null;
  publicUrl: string;
}

export function CustomerInvoiceEmail(props: CustomerInvoiceEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>{`Invoice #${props.invoiceNumber} from ${props.orgName} — ${props.amountFormatted}`}</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <EmailOrgHeader
            orgName={props.orgName}
            orgPhone={props.orgPhone}
            orgLogo={props.orgLogo}
            brandColor={props.brandColor}
          />
          <Hr style={s.hr} />
          <Section>
            <Text style={{ ...s.para, marginTop: "0" }}>
              Dear {props.customerName},
            </Text>
            {props.coverNote ? (
              <Text style={s.para}>{props.coverNote}</Text>
            ) : null}
          </Section>
          <Section style={s.card}>
            <Text style={s.label}>INVOICE #{props.invoiceNumber}</Text>
            {props.dueLabel ? (
              <Text style={{ ...s.label, marginTop: "2px" }}>
                DUE {props.dueLabel}
              </Text>
            ) : null}
            <Text style={s.figure}>{props.amountFormatted}</Text>
          </Section>
          <Section style={{ textAlign: "center", margin: "24px 0 0" }}>
            <Button
              href={props.payUrl ?? props.publicUrl}
              style={brandButtonStyle(props.brandColor)}
            >
              {props.payUrl ? "Pay invoice" : "View invoice"}
            </Button>
            <Text style={s.fallback}>
              Or paste this link: {props.payUrl ?? props.publicUrl}
            </Text>
          </Section>
          {props.paymentInstructions ? (
            <Section>
              <Text style={s.note}>{props.paymentInstructions}</Text>
            </Section>
          ) : null}
          <Hr style={{ ...s.hr, margin: "24px 0 16px" }} />
          <Text style={s.footer}>From {props.orgName} · Powered by SqFt</Text>
        </Container>
      </Body>
    </Html>
  );
}
