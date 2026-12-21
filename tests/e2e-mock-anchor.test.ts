import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { StellarAnchorClient } from "../src/client.js";
import { MockAnchorServer } from "../src/mock/anchor-server.js";

const TEST_ACCOUNT = "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";
const USDC_ASSET = "stellar:USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

describe("End-to-End SEP-1 -> SEP-10 -> SEP-38 -> SEP-24 flow against live MockAnchorServer", () => {
  const server = new MockAnchorServer({ port: 0 });
  let baseUrl = "";

  before(async () => {
    const started = await server.start();
    baseUrl = started.url;
  });

  after(async () => {
    await server.stop();
  });

  it("discovers endpoints via SEP-1, authenticates via SEP-10, locks a SEP-38 quote, and completes a SEP-24 deposit", async () => {
    // 1. SEP-1 discovery
    const anchor = await StellarAnchorClient.fromDomain(baseUrl, { allowHttp: true });
    assert.equal(anchor.toml.CURRENCIES?.[0]?.code, "USDC");

    // 2. SEP-10 authentication
    const { token, payload } = await anchor.requireSep10().authenticate(
      { account: TEST_ACCOUNT },
      async (challengeXdr) => `SIGNED:${challengeXdr}`
    );
    assert.equal(payload.sub, TEST_ACCOUNT);

    // 3. SEP-38 indicative info, prices, and firm quote
    const sep38 = anchor.requireSep38();
    const sep38Info = await sep38.getInfo(token);
    assert.equal(sep38Info.assets.length, 2);

    const prices = await sep38.getPrices({ sell_asset: "iso4217:USD" }, token);
    assert.equal(prices.buy_assets?.length, 1);

    const quote = await sep38.createQuote(token, {
      context: "sep24",
      sell_asset: "iso4217:USD",
      buy_asset: USDC_ASSET,
      sell_amount: "250.00",
    });
    assert.ok(quote.id);
    const fetchedQuote = await sep38.getQuote(token, quote.id);
    assert.equal(fetchedQuote.id, quote.id);
    assert.equal(fetchedQuote.sell_amount, "250.00");

    // 4. SEP-24 interactive deposit + status polling
    const sep24 = anchor.requireSep24();
    const info = await sep24.getInfo();
    assert.equal(info.deposit.USDC?.enabled, true);

    const interactive = await sep24.initiateDeposit(token, {
      asset_code: "USDC",
      amount: "250.00",
      quote_id: quote.id,
    });
    assert.equal(interactive.type, "interactive_customer_info_needed");
    assert.ok(interactive.url.includes(interactive.id));

    // Simulate anchor completing the deposit after 25ms
    setTimeout(() => {
      server.setTransactionStatus(interactive.id, "completed");
    }, 25);

    const seenStatuses: string[] = [];
    const finalTx = await sep24.pollTransaction(
      token,
      { id: interactive.id },
      {
        intervalMs: 15,
        timeoutMs: 2_000,
        onStatus: (tx) => seenStatuses.push(tx.status),
      }
    );

    assert.equal(finalTx.status, "completed");
    assert.ok(finalTx.stellar_transaction_id);
    assert.ok(seenStatuses.includes("completed"));

    const listed = await sep24.listTransactions(token, { asset_code: "USDC", kind: "deposit" });
    assert.ok(listed.some((t) => t.id === interactive.id));
  });

  it("handles CORS preflight OPTIONS requests with HTTP 204 across routes", async () => {
    const routes = [
      "/.well-known/stellar.toml",
      "/auth",
      "/sep24/transactions/deposit/interactive",
      "/sep38/quote",
    ];
    for (const route of routes) {
      const res = await fetch(`${baseUrl}${route}`, {
        method: "OPTIONS",
        headers: {
          Origin: "http://localhost:3000",
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
      });
      assert.equal(res.status, 204, `Expected 204 for OPTIONS ${route}`);
      assert.equal(res.headers.get("access-control-allow-origin"), "*");
      assert.ok(res.headers.get("access-control-allow-methods")?.includes("OPTIONS"));
      assert.ok(res.headers.get("access-control-allow-methods")?.includes("POST"));
      const allowHeaders = res.headers.get("access-control-allow-headers") ?? "";
      assert.ok(allowHeaders.includes("Authorization"));
      assert.ok(allowHeaders.includes("Content-Type"));
    }
  });
});
