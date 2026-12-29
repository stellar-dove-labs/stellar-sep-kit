#!/usr/bin/env node
import { MockAnchorServer } from "./anchor-server.js";

function parsePort(argv: string[]): number {
  const idx = argv.indexOf("--port");
  if (idx !== -1 && argv[idx + 1]) {
    const port = Number(argv[idx + 1]);
    if (Number.isInteger(port) && port >= 0 && port <= 65535) {
      return port;
    }
    throw new Error(`Invalid --port value: ${argv[idx + 1]}`);
  }
  return 8080;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const port = parsePort(argv);
  const verbose = argv.includes("--verbose") || argv.includes("-v");
  const server = new MockAnchorServer({ port, verbose });
  const info = await server.start();

  console.log(`Stellar SEP Mock Anchor listening on ${info.url}`);
  console.log(`  SEP-1  stellar.toml: ${info.url}/.well-known/stellar.toml`);
  console.log(`  SEP-10 web auth:     ${info.url}/auth`);
  console.log(`  SEP-24 interactive:  ${info.url}/sep24`);
  console.log(`  SEP-38 quotes:       ${info.url}/sep38`);

  const shutdown = async () => {
    await server.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
