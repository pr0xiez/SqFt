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

export interface CustomerEstimateEmailProps {
  customerName: string;
  orgName: string;
  orgPhone: string | null;
  orgLogo: string | null;
  /** `Organization.brandColor`: the button and initials take it. */
  brandColor?: string | null;
  estimateNumber: number;
  totalFormatted: string;
  message?: string;
  publicUrl: string;
}

export function CustomerEstimateEmail(props: CustomerEstimateEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>{`Estimate #${props.estimateNumber} from ${props.orgName} — ${props.totalFormatted}`}</Preview>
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
              Hi {props.customerName},
            </Text>
            {props.message ? <Text style={s.para}>{props.message}</Text> : null}
            <Text style={s.para}>
              Your estimate is ready. Click below to review and sign.
            </Text>
          </Section>
          <Section style={s.card}>
            <Text style={s.label}>ESTIMATE #{props.estimateNumber}</Text>
            <Text style={s.figure}>{props.totalFormatted}</Text>
          </Section>
          <Section style={{ textAlign: "center", margin: "24px 0 0" }}>
            <Button
              href={props.publicUrl}
              style={brandButtonStyle(props.brandColor)}
            >
              View &amp; sign estimate
            </Button>
            <Text style={s.fallback}>
              Or paste this link: {props.publicUrl}
            </Text>
          </Section>
          <Hr style={{ ...s.hr, margin: "24px 0 16px" }} />
          <Text style={s.footer}>From {props.orgName} · Powered by SqFt</Text>
        </Container>
      </Body>
    </Html>
  );
}
