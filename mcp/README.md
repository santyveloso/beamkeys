# Beamkeys MCP Server

Control the live 3D Beamkeys concert light show directly from Claude Desktop, Claude Code, Cursor, or any [Model Context Protocol (MCP)](https://modelcontextprotocol.io) client.

> *"Claude, run a 130 BPM techno show in the Cellar with red strobes, a 4-second buildup, a half-second blackout, and a full-rig drop."*

## How it works

```text
AI client (Claude / Cursor)
   │  MCP over stdio (JSON-RPC 2.0)
   ▼
beamkeys-mcp (Node.js)
   │  Local SSE + HTTP bridge (http://127.0.0.1:4190)
   ▼
Beamkeys in your browser (?mcp)
   │  WebGL2 + custom GLSL at 60 FPS
```

- **Zero backend, zero accounts.** The bridge binds strictly to `127.0.0.1`.
- **Works with the live web deployment.** Open `https://santyveloso.github.io/beamkeys/?mcp` (or `http://127.0.0.1:5180/?mcp` locally) — normal visitors without `?mcp` incur zero network traffic.
- **Safety first.** The 3 Hz strobe limiter stays enabled by default.

## Quick start

1. Build the MCP server:

```bash
cd mcp
npm install
npm run build
```

2. Open Beamkeys with MCP control enabled:
   - Hosted: `https://santyveloso.github.io/beamkeys/?mcp`
   - Local dev: `npm run dev` in repo root, then open `http://127.0.0.1:5180/?mcp`

3. Connect your MCP client:

### Claude Code / Cursor (`.mcp.json`)

The repo includes a ready-to-use `.mcp.json` at the root:

```json
{
  "mcpServers": {
    "beamkeys": {
      "command": "node",
      "args": ["mcp/dist/index.js"]
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "beamkeys": {
      "command": "node",
      "args": ["/absolute/path/to/Beamkeys/mcp/dist/index.js"]
    }
  }
}
```

## Tools

| Tool | Purpose |
|---|---|
| `get_show_state` | Check browser connection, active venue, BPM, palette, camera, active keys, and pending cues |
| `list_catalog` | Browse all 21 venues, 10 colour ambiences, 26 key effects, and camera presets |
| `set_venue` | Switch to any of the 21 playable venues, camera angle, and time of day |
| `set_mood` | Set BPM (60–200), colour palette, intensity, animation speed, and strobe safety |
| `control_keys` | Latch, replace, release, or momentarily tap keys by code (`KeyQ`) or effect name (`tornado`, `strobe`, `laserFan`, `flames`, `co2`, `fireworks`) |
| `trigger_drop` | Fire the full-rig Space-bar drop, with optional pre-drop blackout |
| `set_blackout` | Toggle blackout, clear all MCP keys, and cancel any running cue sequence |
| `play_show_sequence` | Choreograph a timed multi-cue show (up to 30 cues / 2 minutes) in one call |

Resources: `beamkeys://catalog` and `beamkeys://state`.

## Environment variables

- `BEAMKEYS_BRIDGE_PORT` — Local HTTP bridge port (default `4190`). If changed, pass `?mcp=<port>` in the browser URL.

## Tests

```bash
cd mcp
npm run check
```
