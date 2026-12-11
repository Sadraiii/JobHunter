// Serves JobHunter's MCP server over stdio, so MCP clients on this machine
// (for example Claude Code) can read one user's jobs, profile and applications.
//
//   MCP_USER_EMAIL=you@example.com npm run --silent mcp
//
// With a single account in the database, MCP_USER_EMAIL can be left out.
// stdout carries the MCP protocol, so all logging goes to stderr.

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { db } from "../lib/db";
import { createJobHunterMcpServer } from "../lib/mcp/server";

async function main() {
  const email = process.env.MCP_USER_EMAIL?.trim().toLowerCase();
  const users = email
    ? await db.user.findMany({ where: { email }, select: { id: true, email: true } })
    : await db.user.findMany({ select: { id: true, email: true }, take: 2 });
  if (users.length !== 1) {
    console.error(email ? `No account with the email ${email}.` : "Set MCP_USER_EMAIL to choose which account to serve.");
    process.exit(1);
  }
  const server = createJobHunterMcpServer(users[0].id);
  await server.connect(new StdioServerTransport());
  console.error(`JobHunter MCP server ready for ${users[0].email}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
