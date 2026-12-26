#!/usr/bin/env node
/** Entry point for the Beamkeys MCP server (stdio transport + local SSE bridge). */
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { BridgeServer } from './bridge.js';
import { createBeamkeysServer } from './server.js';

const port = Number(process.env.BEAMKEYS_BRIDGE_PORT ?? '4190');
const bridge = new BridgeServer(Number.isFinite(port) && port >= 0 ? port : 4190);

async function main() {
  try {
    const bound = await bridge.start();
    process.stderr.write(`[beamkeys-mcp] Bridge listening on http://127.0.0.1:${bound} (open Beamkeys with ?mcp${bound === 4190 ? '' : `=${bound}`})\n`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[beamkeys-mcp] Failed to start bridge on 127.0.0.1:${port}: ${msg}\n`);
    process.exit(1);
  }

  const server = createBeamkeysServer(bridge);
  const transport = new StdioServerTransport();
  await server.connect(transport);

  const shutdown = async () => {
    await bridge.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main().catch((err) => {
  process.stderr.write(`[beamkeys-mcp] Fatal error: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`);
  process.exit(1);
});
