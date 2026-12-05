---
name: nocodb
description: Work with a NocoDB instance (self-hosted Community/Business or NocoDB Cloud) through NocoDB's built-in MCP server and REST API — records, comments, tables and fields, views, forms, automations, interfaces and dashboards. Use whenever the user wants to read, add or change data in NocoDB, build or reshape a base, review records, or run a NocoDB-backed workflow, even if they just say "the base" or "my tables".
---

# NocoDB

NocoDB ships its own MCP server. Prefer it: it exposes 200+ tools (records, schema, views, comments, workflows, interfaces) and validates every write. Fall back to the REST API only for things the MCP server does not cover (API tokens, app settings, bulk file imports).

## Before the first call

1. **Is an MCP server connected?** Look for tools named `mcp__nocodb__*` (or the server name the project uses). If none, see "Connecting".
2. **Learn this credential's surface:** call `generateSkillGuide` once per session and read `SKILL.md` + `scope.md` from what it returns (or the copy a project keeps in `.claude/skills/nocodb-mcp/`; regenerate it when the stamp in the server's instructions differs). It lists which tool answers which goal and the read-back that proves each write landed.
3. **Orient:** `getBaseSchema` once, instead of one `getTableSchema` per table. Field ids come from there; configs (views, workflows, interfaces) are keyed by ids, never titles.

## Connecting

- **NocoDB Cloud or licensed self-hosted:** OAuth: `claude mcp add --transport http nocodb https://<host>/mcp`.
- **Community edition:** no OAuth. In the base, open **Settings → NocoDB MCP → Manual connections → New Connection**, choose the tool permissions (least privilege: no deletes unless needed), then connect with the connection URL and its key:
  - Claude Code (project only): `claude mcp add --scope project --transport http nocodb https://<host>/mcp/<connectionId> --header "x-api-key: <key>"`
  - Codex: in `.codex/config.toml` (trusted project) or `~/.codex/config.toml`:
    ```toml
    [mcp_servers.nocodb]
    url = "https://<host>/mcp/<connectionId>"
    http_headers = { "x-api-key" = "<key>" }
    ```
- **NocoDB on a private network** (Tailscale, VPN proxy): HTTP MCP clients don't use a proxy, so run the bundled stdio bridge under your proxy instead: `scripts/mcp-http-bridge.mjs` (Node 24+, no dependencies). Put the key in the environment from a secret store (`NOCODB_MCP_URL`, `NOCODB_MCP_TOKEN`), run it with `NODE_USE_ENV_PROXY=1`, and register the wrapper as a stdio server (`claude mcp add --scope project nocodb -- /path/to/wrapper`).
- Never paste the key into the chat, never put it on a command line or in a committed file; keep it in the system keychain or password manager.

## Working rules

- **Read back every write** with the tool the guide names (`getView` after `createView`, `getField` after `createField`, `listFilters` after `replaceFilters`). A write can succeed and still do nothing useful (a filter on the wrong field, a widget in the wrong dialect).
- **Workflows:** build the draft, test every node in order from the trigger (`validateWorkflowNode`), then `publishWorkflow`, but only when the user asked. Enabling stays in the UI. Field maps in workflow nodes are keyed by column id; a title key silently writes blank. Expressions: `{{ $('Node title').record.fields.Field }}`; field-change triggers also give `field.previousValue` / `field.value`. Confirm a published workflow actually runs (`listExecutions`) before relying on it.
- **Interfaces:** `updateInterfacePage` replaces the whole config: read it first. Page widget configs are camelCase, dashboard widgets snake_case.
- **Deletes:** ask first, and show what will be deleted. Records go to the base trash (`listTrash`, `restoreRecords`) for a while; fields, tables and documents may not.
- **Sensitive data:** don't upload files the user hasn't cleared. Store references (paths, links) instead of copies when in doubt.

## Community edition limits (checked on 2026.11)

- **Work:** grid, form, gallery, kanban and calendar views; record comments; table/form interface pages (max 2 pages per interface); dashboards with metric, chart, text and iframe widgets; workflows with record triggers and NocoDB actions; webhooks.
- **Need a licence:** row colouring, timeline/gantt views, record-review pages, the Documents API, copying view config into interfaces, Smart text, and integration workflow nodes (HTTP, Slack, GitHub…).
- `NC_INVITE_ONLY_SIGNUP` is ignored in recent versions: set **Account → App settings → invite-only sign-up** instead, and verify that `POST /api/v1/auth/user/signup` is refused.
- Workflows need Redis (`NC_REDIS_URL`) for their job queue.

## REST fallback

`xc-token: <API token>` against `/api/v2/tables/{tableId}/records` (list/create/update/delete, `where=(Field,eq,value)`), `/api/v2/tables/{tableId}/links/{linkFieldId}/records/{recordId}`, `/api/v2/storage/upload` (multipart) for attachments, and `/api/v1/db/meta/comments?row_id=&fk_model_id=` for comments. Ask for `Id` explicitly when using `fields=`. Retry on 502/503 through flaky proxies.
