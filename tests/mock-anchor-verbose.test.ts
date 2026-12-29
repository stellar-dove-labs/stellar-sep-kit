import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MockAnchorServer } from "../src/mock/anchor-server.js";

describe("MockAnchorServer --verbose debug logger", () => {
  it("logs timestamp, method, path, status and latency, redacting Authorization", async () => {
    const lines: string[] = [];
    const server = new MockAnchorServer({ port: 0, verbose: true, logger: (l) => lines.push(l) });
    const { url } = await server.start();
    try {
      const secret = "header.payload.signature";
      const res = await fetch(`${url}/sep24/info?token=${secret}`, {
        headers: { Authorization: `Bearer ${secret}` },
      });
      assert.equal(res.status, 200);
      await res.text();
      // The log line is written on response finish; give it a tick.
      await new Promise((r) => setTimeout(r, 25));
      assert.equal(lines.length, 1);
      assert.match(
        lines[0]!,
        /^\[\d{4}-\d{2}-\d{2}T[^\]]+\] GET \/sep24\/info 200 \d+ms Authorization: Bearer <redacted>$/
      );
      assert.ok(!lines[0]!.includes(secret), "raw JWT must never be logged");
    } finally {
      await server.stop();
    }
  });

  it("stays silent when verbose is off", async () => {
    const lines: string[] = [];
    const server = new MockAnchorServer({ port: 0, logger: (l) => lines.push(l) });
    const { url } = await server.start();
    try {
      const res = await fetch(`${url}/sep38/info`);
      assert.equal(res.status, 200);
      await res.text();
      await new Promise((r) => setTimeout(r, 25));
      assert.deepEqual(lines, []);
    } finally {
      await server.stop();
    }
  });
});
