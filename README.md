# NocoDB skill

Lets Claude Code and Codex work with a [NocoDB](https://nocodb.com) instance through NocoDB's own MCP server: records and comments, tables and fields, views and forms, automations, interfaces and dashboards.

- Works with NocoDB Cloud and self-hosted NocoDB (Community, Business, Enterprise).
- Includes a dependency-free **stdio ↔ HTTP bridge** for a NocoDB that is only reachable on a private network (Tailscale, VPN, proxy).
- Teaches the agent the habits that matter: read back every write, test and publish automations safely, ask before deleting, and keep API keys out of the chat.

> This is an unofficial community project, not made or endorsed by NocoDB.

## 1. Connect NocoDB's MCP server

**NocoDB Cloud / licensed self-hosted (OAuth):**

```bash
claude mcp add --scope project --transport http nocodb https://<your-host>/mcp
```

**Community edition (API key):** in your base open **Settings → NocoDB MCP → Manual connections → New Connection**, pick the tool permissions, and copy the URL and key.

```bash
# Claude Code, this project only
claude mcp add --scope project --transport http nocodb https://<your-host>/mcp/<connectionId> \
  --header "x-api-key: <key>"
```

Codex (`.codex/config.toml` in a trusted project, or `~/.codex/config.toml`):

```toml
[mcp_servers.nocodb]
url = "https://<your-host>/mcp/<connectionId>"
http_headers = { "x-api-key" = "<key>" }
```

**Private network:** wrap `scripts/mcp-http-bridge.mjs` in a small script that reads the URL and key from your keychain and runs the bridge through your proxy, then register that script as a stdio server:

```zsh
#!/bin/zsh
export NOCODB_MCP_URL=$(security find-generic-password -s "nocodb mcp url" -w)
export NOCODB_MCP_TOKEN=$(security find-generic-password -s "nocodb mcp token" -w)
NODE_USE_ENV_PROXY=1 exec <your-proxy-runner> -- node /path/to/nocodb-skill/scripts/mcp-http-bridge.mjs
```

```bash
claude mcp add --scope project nocodb -- /path/to/that-wrapper
```

```toml
# Codex
[mcp_servers.nocodb]
command = "/path/to/that-wrapper"
```

Don't paste the key into a chat with the agent.

## 2. Install the skill

### Claude Code

```text
/plugin marketplace add nabilragab/nocodb-skill
/plugin install nocodb@nocodb-skill
```

Or for one project from a local checkout: add the folder as a marketplace in the project's `.claude/settings.json` (`extraKnownMarketplaces` with `"source": "directory"`) and enable `nocodb@nocodb-skill`.

### Codex

Copy `skills/nocodb` into your Codex skills folder (`~/.codex/skills/` or the project's `.codex/skills/`).

## Licence

MIT
