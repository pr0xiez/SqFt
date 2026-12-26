import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { text } from "node:stream/consumers";
import type { APIRequestContext } from "@playwright/test";
import Stripe from "stripe";

// One connected account and one hosted checkout per test. Only Stripe's HTTP
// boundary is simulated. The SDK, public routes, signature check and DB are real.
export async function startStripe() {
  const port = Number(process.env.E2E_STRIPE_PORT);
  const secret = process.env.E2E_SIGNING_FIXTURE;
  if (!port || !secret) throw new Error("Run with scripts/test-e2e-local.sh");
  const base = `http://127.0.0.1:${port}`;
  const id = randomUUID();
  const account = `acct_${id}`;
  const sessionId = `cs_test_${id}`;
  const intent = {
    id: `pi_${id}`,
    latest_charge: {
      id: `ch_${id}`,
      balance_transaction: { fee: 5209, net: 173368 },
    },
  };
  let params = new URLSearchParams();
  let paid = false;
  const session = () => ({
    id: sessionId,
    metadata: {
      invoiceId: params.get("metadata[invoiceId]"),
      orgId: params.get("metadata[orgId]"),
    },
    currency: params.get("line_items[0][price_data][currency]"),
    amount_total:
      Number(params.get("line_items[0][price_data][unit_amount]")) *
      Number(params.get("line_items[0][quantity]")),
    payment_status: paid ? "paid" : "unpaid",
    payment_intent: intent.id,
  });

  const server = createServer(async (req, res) => {
    const path = req.url?.split("?")[0];
    res.setHeader("Content-Type", "application/json");
    const send = (body: unknown) => res.end(JSON.stringify(body));
    if (path === "/v2/core/accounts") return send({ id: account });
    if (path === "/v2/core/account_links") return send({ url: base });
    if (path === `/v2/core/accounts/${account}`)
      return send({
        id: account,
        configuration: {
          merchant: { capabilities: { card_payments: { status: "active" } } },
        },
      });
    if (path === "/pay") {
      res.setHeader("Content-Type", "text/html");
      if (req.method === "GET")
        return res.end(
          '<form method="post"><button>Pay deposit</button></form>'
        );
      paid = true;
      return res.writeHead(303, { Location: "/receipt" }).end();
    }
    if (path === "/receipt") {
      res.setHeader("Content-Type", "text/html");
      return res.end('<a href="/return">Return to invoice</a>');
    }
    if (path === "/return") {
      const url = params
        .get("success_url")
        ?.replace("{CHECKOUT_SESSION_ID}", sessionId);
      if (url && new URL(url).origin === process.env.PUBLIC_BASE_URL)
        return res.writeHead(303, { Location: url }).end();
    }
    if (req.headers["stripe-account"] === account) {
      if (path === "/v1/checkout/sessions" && req.method === "POST") {
        params = new URLSearchParams(await text(req));
        return send({ id: sessionId, url: `${base}/pay` });
      }
      if (paid && path === `/v1/payment_intents/${intent.id}`)
        return send(intent);
      if (paid && path === `/v1/checkout/sessions/${sessionId}`)
        return send({ ...session(), payment_intent: intent });
    }
    res.writeHead(404).end();
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return {
    session,
    async deliver(request: APIRequestContext, tamper = false) {
      const payload = JSON.stringify({
        id: `evt_${id}`,
        type: "checkout.session.completed",
        account,
        livemode: false,
        created: Math.floor(Date.now() / 1000),
        data: { object: session() },
      });
      const signature = Stripe.webhooks.generateTestHeaderString({
        payload,
        secret,
      });
      const result = await request.post("/api/webhooks/stripe", {
        headers: {
          "stripe-signature": signature,
          "content-type": "application/json",
        },
        data: tamper ? `${payload} ` : payload,
      });
      return result.status();
    },
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
