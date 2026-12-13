#!/usr/bin/env node
// MCP server: lets any AI agent (Claude, Cursor, Solana Agent Kit, etc.)
// call Trade Guard before it signs a swap.
import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { checkSwap, assessToken } from './guard.js';
import { guardedSwap } from './swap.js';

// Version comes from package.json so the MCP handshake can never drift from the
// release number (the Agensi listing pins 1.0.0 in its SKILL.md frontmatter).
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const server = new McpServer({ name: 'trade-guard', version });
const asText = (o) => ({ content: [{ type: 'text', text: JSON.stringify(o, null, 2) }] });

server.tool(
  'check_swap',
  'Audit a Solana swap before signing it. Compares the Jupiter quote with CoinGecko market prices and checks the output token (authorities, Token-2022 extensions, liquidity, trust score, holder concentration). Returns verdict ALLOW, WARN or BLOCK with evidence links. Call this before every swap and do not proceed on BLOCK.',
  {
    from: z.string().describe('Input token: symbol (SOL, USDC, JUP, BONK...) or mint address'),
    to: z.string().describe('Output token: symbol or mint address'),
    amount: z.number().positive().describe('Amount of the input token in human units, e.g. 1.5'),
    slippageBps: z.number().int().min(1).max(5000).optional().describe('Slippage tolerance in basis points (default 50)'),
  },
  async (a) => { const r = await checkSwap(a); delete r.quote; return asText(r); },
);

server.tool(
  'check_token',
  'Risk profile of a Solana token from CoinGecko onchain data and the Solana mint account.',
  { token: z.string().describe('Symbol or mint address') },
  async ({ token }) => asText(await assessToken(token)),
);

server.tool(
  'guarded_swap',
  'Run check_swap and, only if it passes, build and simulate the swap transaction for a wallet. Executes only when the server has a keypair configured and execute=true.',
  {
    from: z.string(), to: z.string(), amount: z.number().positive(),
    slippageBps: z.number().int().optional(),
    wallet: z.string().optional().describe('Public key to build and simulate for'),
    allowWarn: z.boolean().optional(), execute: z.boolean().optional(),
  },
  async (a) => { const r = await guardedSwap({ ...a, publicKey: a.wallet }); delete r.report.quote; return asText(r); },
);

await server.connect(new StdioServerTransport());
