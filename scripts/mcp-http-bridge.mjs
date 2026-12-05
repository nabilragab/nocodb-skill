#!/usr/bin/env node
// stdio <-> Streamable HTTP bridge for a NocoDB MCP connection (or any MCP server that takes a header token).
// Use it when the agent can't reach the server directly, e.g. a NocoDB on a private network reached through a
// proxy: run it under a proxy wrapper with NODE_USE_ENV_PROXY=1 (Node 24+), so fetch() honours HTTPS_PROXY.
//
// Env:  NOCODB_MCP_URL    https://<host>/mcp/<connectionId>
//       NOCODB_MCP_TOKEN  the connection's API key (sent as x-api-key; never put it on the command line)
// No dependencies. Newline-delimited JSON-RPC on stdin/stdout; logs go to stderr.
import readline from "node:readline";

const url = process.env.NOCODB_MCP_URL;
const token = process.env.NOCODB_MCP_TOKEN;
if (!url || !token) {
  process.stderr.write(
    "mcp-http-bridge: set NOCODB_MCP_URL and NOCODB_MCP_TOKEN\n",
  );
  process.exit(1);
}

let sessionId = null;
let protocolVersion = null;
const out = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");
const log = (s) => process.stderr.write(`mcp-http-bridge: ${s}\n`);

function headers() {
  const h = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "x-api-key": token,
  };
  if (sessionId) h["Mcp-Session-Id"] = sessionId;
  if (protocolVersion) h["MCP-Protocol-Version"] = protocolVersion;
  return h;
}

function emit(msg) {
  for (const m of Array.isArray(msg) ? msg : [msg]) {
    if (m?.result?.protocolVersion && !protocolVersion)
      protocolVersion = m.result.protocolVersion;
    out(m);
  }
}

async function readSSE(res) {
  const dec = new TextDecoder();
  let buf = "";
  let data = [];
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, "");
      buf = buf.slice(i + 1);
      if (line === "") {
        if (data.length) {
          try {
            emit(JSON.parse(data.join("\n")));
          } catch (e) {
            log("bad SSE data");
          }
          data = [];
        }
      } else if (line.startsWith("data:"))
        data.push(line.slice(5).replace(/^ /, ""));
    }
  }
  if (data.length) {
    try {
      emit(JSON.parse(data.join("\n")));
    } catch {
      /* ignore */
    }
  }
}

async function send(msg) {
  const ids = (Array.isArray(msg) ? msg : [msg])
    .filter((m) => m.id !== undefined && m.method)
    .map((m) => m.id);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(msg),
    });
    const sid = res.headers.get("mcp-session-id");
    if (sid) sessionId = sid;
    if (res.status === 202 || res.status === 204) return;
    const type = res.headers.get("content-type") || "";
    if (!res.ok && !type.includes("json") && !type.includes("event-stream"))
      throw new Error(`HTTP ${res.status}`);
    if (type.includes("text/event-stream")) return await readSSE(res);
    const text = await res.text();
    if (text.trim()) emit(JSON.parse(text));
  } catch (e) {
    log(String(e?.message || e));
    for (const id of ids)
      out({
        jsonrpc: "2.0",
        id,
        error: { code: -32000, message: `bridge: ${e?.message || e}` },
      });
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    log("ignoring non-JSON input");
    return;
  }
  send(msg);
});
rl.on("close", async () => {
  if (sessionId) {
    try {
      await fetch(url, { method: "DELETE", headers: headers() });
    } catch {
      /* ignore */
    }
  }
  process.exit(0);
});
