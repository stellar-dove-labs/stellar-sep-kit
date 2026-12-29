import crypto from "node:crypto";
import http, { IncomingMessage, Server, ServerResponse } from "node:http";

import {
  Sep24Transaction,
  Sep24TransactionStatus,
  Sep38QuoteResponse,
} from "../types.js";

export interface MockAnchorOptions {
  port?: number;
  host?: string;
  networkPassphrase?: string;
  signingKey?: string;
  jwtSecret?: string;
  usdToUsdcRate?: number;
  /** Log one timestamped line per request (method, path, status, latency). Authorization values are always redacted. */
  verbose?: boolean;
  /** Where verbose lines go; defaults to console.log. Injectable for tests. */
  logger?: (line: string) => void;
}

const DEFAULT_SIGNING_KEY = "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";
const DEFAULT_USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => {
      raw += chunk.toString("utf8");
    });
    req.on("end", () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(payload));
}

/**
 * Lightweight, zero-dependency local Mock Stellar Anchor HTTP Server
 * implementing SEP-1, SEP-10, SEP-24, and SEP-38 for local development & E2E CI tests.
 */
export class MockAnchorServer {
  private server: Server | null = null;
  private boundPort = 0;
  private readonly host: string;
  private readonly requestedPort: number;
  private readonly networkPassphrase: string;
  private readonly signingKey: string;
  private readonly jwtSecret: string;
  private readonly usdToUsdcRate: number;
  private readonly verbose: boolean;
  private readonly logger: (line: string) => void;

  private readonly challenges = new Map<string, string>();
  private readonly transactions = new Map<string, Sep24Transaction>();
  private readonly quotes = new Map<string, Sep38QuoteResponse>();

  constructor(options: MockAnchorOptions = {}) {
    this.host = options.host ?? "127.0.0.1";
    this.requestedPort = options.port ?? 0;
    this.networkPassphrase =
      options.networkPassphrase ?? "Test SDF Network ; September 2015";
    this.signingKey = options.signingKey ?? DEFAULT_SIGNING_KEY;
    this.jwtSecret = options.jwtSecret ?? "mock-anchor-local-secret";
    this.usdToUsdcRate = options.usdToUsdcRate ?? 1.005;
    this.verbose = options.verbose ?? false;
    this.logger = options.logger ?? ((line) => console.log(line));
  }

  get baseUrl(): string {
    return `http://${this.host}:${this.boundPort}`;
  }

  get port(): number {
    return this.boundPort;
  }

  /** Helper for tests to transition an in-memory SEP-24 transaction status. */
  setTransactionStatus(id: string, status: Sep24TransactionStatus): void {
    const tx = this.transactions.get(id);
    if (!tx) throw new Error(`Mock transaction not found: ${id}`);
    tx.status = status;
    if (status === "completed") {
      tx.completed_at = new Date().toISOString();
      tx.stellar_transaction_id = crypto.randomBytes(32).toString("hex");
    }
  }

  private signJwt(sub: string): string {
    const now = Math.floor(Date.now() / 1000);
    const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = b64url(
      JSON.stringify({
        iss: `${this.baseUrl}/auth`,
        sub,
        iat: now,
        exp: now + 3600,
      })
    );
    const sig = crypto
      .createHmac("sha256", this.jwtSecret)
      .update(`${header}.${payload}`)
      .digest();
    return `${header}.${payload}.${b64url(sig)}`;
  }

  private verifyBearer(req: IncomingMessage): string | null {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith("Bearer ")) return null;
    const token = auth.slice(7).trim();
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const expected = b64url(
      crypto
        .createHmac("sha256", this.jwtSecret)
        .update(`${parts[0]}.${parts[1]}`)
        .digest()
    );
    if (parts[2] !== expected) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1]!, "base64url").toString("utf8")
    ) as { sub?: string; exp?: number };
    if (!payload.sub || !payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload.sub;
  }

  private renderToml(): string {
    return [
      `VERSION="2.0.0"`,
      `NETWORK_PASSPHRASE="${this.networkPassphrase}"`,
      `SIGNING_KEY="${this.signingKey}"`,
      `WEB_AUTH_ENDPOINT="${this.baseUrl}/auth"`,
      `TRANSFER_SERVER_SEP0024="${this.baseUrl}/sep24"`,
      `ANCHOR_QUOTE_SERVER="${this.baseUrl}/sep38"`,
      ``,
      `[DOCUMENTATION]`,
      `ORG_NAME="Stellar Dove Mock Anchor"`,
      `ORG_URL="${this.baseUrl}"`,
      ``,
      `[[CURRENCIES]]`,
      `code="USDC"`,
      `issuer="${DEFAULT_USDC_ISSUER}"`,
      `status="test"`,
      `display_decimals=2`,
      `is_asset_anchored=true`,
      `anchor_asset_type="fiat"`,
      `anchor_asset="USD"`,
      ``,
    ].join("\n");
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? "GET";
    const parsedUrl = new URL(req.url ?? "/", this.baseUrl);
    const pathname = parsedUrl.pathname;

    // SEP-1: /.well-known/stellar.toml
    if (method === "GET" && pathname === "/.well-known/stellar.toml") {
      res.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      });
      res.end(this.renderToml());
      return;
    }

    // SEP-10: GET /auth (Challenge)
    if (method === "GET" && pathname === "/auth") {
      const account = parsedUrl.searchParams.get("account");
      if (!account) {
        sendJson(res, 400, { error: "Missing required query param: account" });
        return;
      }
      const nonce = crypto.randomBytes(16).toString("hex");
      const mockXdr = Buffer.from(`SEP10_CHALLENGE:${account}:${nonce}`).toString("base64");
      this.challenges.set(mockXdr, account);
      sendJson(res, 200, {
        transaction: mockXdr,
        network_passphrase: this.networkPassphrase,
      });
      return;
    }

    // SEP-10: POST /auth (Verify signed challenge -> issue JWT)
    if (method === "POST" && pathname === "/auth") {
      const body = await readJsonBody(req);
      const signed = typeof body.transaction === "string" ? body.transaction : "";
      // Accept either exact challenge or "SIGNED:<challenge>" convention used in tests
      const baseChallenge = signed.startsWith("SIGNED:") ? signed.slice(7) : signed;
      const account = this.challenges.get(baseChallenge);
      if (!account) {
        sendJson(res, 400, { error: "Invalid or unknown SEP-10 challenge transaction" });
        return;
      }
      this.challenges.delete(baseChallenge);
      sendJson(res, 200, { token: this.signJwt(account) });
      return;
    }

    // SEP-24: GET /sep24/info
    if (method === "GET" && pathname === "/sep24/info") {
      sendJson(res, 200, {
        deposit: {
          USDC: { enabled: true, min_amount: 1, max_amount: 10_000, fee_fixed: 0.5 },
        },
        withdraw: {
          USDC: { enabled: true, min_amount: 5, max_amount: 10_000, fee_percent: 0.5 },
        },
        fee: { enabled: false },
        features: { account_creation: true, claimable_balances: true },
      });
      return;
    }

    // SEP-24: POST /sep24/transactions/{deposit|withdraw}/interactive
    if (
      method === "POST" &&
      (pathname === "/sep24/transactions/deposit/interactive" ||
        pathname === "/sep24/transactions/withdraw/interactive")
    ) {
      const sub = this.verifyBearer(req);
      if (!sub) {
        sendJson(res, 403, { error: "Valid SEP-10 Bearer token required" });
        return;
      }
      const body = await readJsonBody(req);
      const assetCode = typeof body.asset_code === "string" ? body.asset_code : "";
      if (assetCode !== "USDC") {
        sendJson(res, 400, { error: `Unsupported asset_code: ${assetCode}` });
        return;
      }
      const kind = pathname.includes("deposit") ? "deposit" : "withdrawal";
      const id = crypto.randomUUID();
      const amount = typeof body.amount === "string" ? body.amount : "100.00";
      const tx: Sep24Transaction = {
        id,
        kind,
        status: "incomplete",
        amount_in: amount,
        amount_out: amount,
        started_at: new Date().toISOString(),
        more_info_url: `${this.baseUrl}/sep24/more-info/${id}`,
        quote_id: typeof body.quote_id === "string" ? body.quote_id : undefined,
      };
      this.transactions.set(id, tx);
      sendJson(res, 200, {
        type: "interactive_customer_info_needed",
        url: `${this.baseUrl}/sep24/interactive/${id}`,
        id,
      });
      return;
    }

    // SEP-24: GET /sep24/transaction
    if (method === "GET" && pathname === "/sep24/transaction") {
      if (!this.verifyBearer(req)) {
        sendJson(res, 403, { error: "Valid SEP-10 Bearer token required" });
        return;
      }
      const id = parsedUrl.searchParams.get("id") ?? "";
      const tx = this.transactions.get(id);
      if (!tx) {
        sendJson(res, 404, { error: `Transaction not found: ${id}` });
        return;
      }
      sendJson(res, 200, { transaction: tx });
      return;
    }

    // SEP-24: GET /sep24/transactions
    if (method === "GET" && pathname === "/sep24/transactions") {
      if (!this.verifyBearer(req)) {
        sendJson(res, 403, { error: "Valid SEP-10 Bearer token required" });
        return;
      }
      const kind = parsedUrl.searchParams.get("kind");
      const all = [...this.transactions.values()].filter((t) =>
        kind ? t.kind === kind : true
      );
      sendJson(res, 200, { transactions: all });
      return;
    }

    // SEP-38: GET /sep38/info
    if (method === "GET" && pathname === "/sep38/info") {
      sendJson(res, 200, {
        assets: [
          {
            asset: `stellar:USDC:${DEFAULT_USDC_ISSUER}`,
            country_codes: ["USA", "EUR"],
          },
          {
            asset: "iso4217:USD",
            sell_delivery_methods: [{ name: "ACH", description: "US Bank ACH Transfer" }],
            buy_delivery_methods: [{ name: "ACH", description: "US Bank ACH Payout" }],
            country_codes: ["USA"],
          },
        ],
      });
      return;
    }

    // SEP-38: GET /sep38/prices
    if (method === "GET" && pathname === "/sep38/prices") {
      const sellAsset = parsedUrl.searchParams.get("sell_asset");
      if (sellAsset) {
        sendJson(res, 200, {
          buy_assets: [
            {
              asset: `stellar:USDC:${DEFAULT_USDC_ISSUER}`,
              price: String(this.usdToUsdcRate),
              decimals: 7,
            },
          ],
        });
      } else {
        sendJson(res, 200, {
          sell_assets: [
            {
              asset: "iso4217:USD",
              price: String(this.usdToUsdcRate),
              decimals: 2,
            },
          ],
        });
      }
      return;
    }

    // SEP-38: GET /sep38/price
    if (method === "GET" && pathname === "/sep38/price") {
      const sellAmt = parsedUrl.searchParams.get("sell_amount");
      const buyAmt = parsedUrl.searchParams.get("buy_amount");
      const sellAsset = parsedUrl.searchParams.get("sell_asset") ?? "iso4217:USD";
      const rate = this.usdToUsdcRate;
      const sellNum = sellAmt ? Number(sellAmt) : Number(buyAmt ?? "100") * rate;
      const buyNum = buyAmt ? Number(buyAmt) : sellNum / rate;
      sendJson(res, 200, {
        total_price: rate.toFixed(6),
        price: (rate - 0.002).toFixed(6),
        sell_amount: sellNum.toFixed(2),
        buy_amount: buyNum.toFixed(7),
        fee: { total: "0.20", asset: sellAsset },
      });
      return;
    }

    // SEP-38: POST /sep38/quote
    if (method === "POST" && pathname === "/sep38/quote") {
      if (!this.verifyBearer(req)) {
        sendJson(res, 403, { error: "Valid SEP-10 Bearer token required" });
        return;
      }
      const body = await readJsonBody(req);
      const sellAsset = String(body.sell_asset ?? "iso4217:USD");
      const buyAsset = String(body.buy_asset ?? `stellar:USDC:${DEFAULT_USDC_ISSUER}`);
      const rate = this.usdToUsdcRate;
      const sellNum = body.sell_amount
        ? Number(body.sell_amount)
        : Number(body.buy_amount ?? "100") * rate;
      const buyNum = body.buy_amount ? Number(body.buy_amount) : sellNum / rate;
      const quote: Sep38QuoteResponse = {
        id: crypto.randomUUID(),
        expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
        total_price: rate.toFixed(6),
        price: (rate - 0.002).toFixed(6),
        sell_asset: sellAsset,
        sell_amount: sellNum.toFixed(2),
        buy_asset: buyAsset,
        buy_amount: buyNum.toFixed(7),
        fee: { total: "0.20", asset: sellAsset },
      };
      this.quotes.set(quote.id, quote);
      sendJson(res, 201, quote);
      return;
    }

    // SEP-38: GET /sep38/quote/:id
    if (method === "GET" && pathname.startsWith("/sep38/quote/")) {
      if (!this.verifyBearer(req)) {
        sendJson(res, 403, { error: "Valid SEP-10 Bearer token required" });
        return;
      }
      const quoteId = decodeURIComponent(pathname.slice("/sep38/quote/".length));
      const quote = this.quotes.get(quoteId);
      if (!quote) {
        sendJson(res, 404, { error: `Quote not found: ${quoteId}` });
        return;
      }
      sendJson(res, 200, quote);
      return;
    }

    sendJson(res, 404, { error: `Not found: ${method} ${pathname}` });
  }

  async start(): Promise<{ url: string; port: number }> {
    if (this.server) {
      return { url: this.baseUrl, port: this.boundPort };
    }

    this.server = http.createServer((req, res) => {
      if (this.verbose) {
        const started = Date.now();
        // Path only, never the query string, so tokens in a URL cannot leak into logs.
        let pathname = req.url ?? "/";
        try {
          pathname = new URL(req.url ?? "/", this.baseUrl).pathname;
        } catch {
          // Keep the raw value if it cannot be parsed.
        }
        const auth = req.headers.authorization
          ? ` Authorization: ${req.headers.authorization.split(" ")[0]} <redacted>`
          : "";
        res.on("finish", () => {
          this.logger(
            `[${new Date().toISOString()}] ${req.method ?? "GET"} ${pathname} ${res.statusCode} ${Date.now() - started}ms${auth}`
          );
        });
      }
      this.handleRequest(req, res).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        sendJson(res, 500, { error: message });
      });
    });

    await new Promise<void>((resolve) => {
      this.server!.listen(this.requestedPort, this.host, () => {
        const addr = this.server!.address();
        if (addr && typeof addr === "object") {
          this.boundPort = addr.port;
        }
        resolve();
      });
    });

    return { url: this.baseUrl, port: this.boundPort };
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve, reject) => {
      this.server!.close((err) => (err ? reject(err) : resolve()));
    });
    this.server = null;
  }
}
