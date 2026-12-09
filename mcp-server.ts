import 'dotenv/config';
import readline from 'node:readline';
import { handleMcpJsonRpc, type JsonRpcRequest } from './src/server/mcpCore.ts';

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

process.stdout.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EPIPE') process.exit(0);
});

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed) as JsonRpcRequest;
    const res = await handleMcpJsonRpc(req);
    if (res) {
      process.stdout.write(`${JSON.stringify(res)}\n`);
    }
  } catch (err) {
    const errRes = {
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32700,
        message: err instanceof Error ? err.message : 'Parse error',
      },
    };
    process.stdout.write(`${JSON.stringify(errRes)}\n`);
  }
});

process.stderr.write('Cutline Studio MCP stdio server ready.\n');
