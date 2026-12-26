/** Beamkeys MCP server: exposes live 3D concert light show control to AI clients. */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  AMBIENCES,
  CAMERAS,
  KEY_EFFECTS,
  TIMES_OF_DAY,
  VENUES,
  resolveAmbience,
  resolveKey,
  resolveVenue,
} from './catalog.js';
import type { BridgeServer } from './bridge.js';

function textResult(data: unknown, isError = false) {
  return {
    isError,
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

function connectHint(port: number): string {
  const qs = port === 4190 ? '?mcp' : `?mcp=${port}`;
  return `No Beamkeys browser tab is currently connected to the MCP bridge on http://127.0.0.1:${port}. Ask the user to open https://santyveloso.github.io/beamkeys/${qs} (or http://127.0.0.1:5180/${qs} when running locally) and try again.`;
}

function parseKeys(raw: string[]): { codes: string[]; invalid: string[] } {
  const codes: string[] = [];
  const invalid: string[] = [];
  for (const item of raw) {
    const resolved = resolveKey(item);
    if (resolved) {
      if (!codes.includes(resolved.code)) codes.push(resolved.code);
    } else {
      invalid.push(item);
    }
  }
  return { codes, invalid };
}

export function createBeamkeysServer(bridge: BridgeServer): McpServer {
  const server = new McpServer({
    name: 'beamkeys',
    version: '1.0.0',
  });

  server.resource('catalog', 'beamkeys://catalog', async () => ({
    contents: [
      {
        uri: 'beamkeys://catalog',
        mimeType: 'application/json',
        text: JSON.stringify(
          {
            venues: VENUES,
            ambiences: AMBIENCES,
            cameras: CAMERAS,
            timesOfDay: TIMES_OF_DAY,
            keys: KEY_EFFECTS.map(({ code, key, row, anim }) => ({ code, key, row, anim })),
          },
          null,
          2,
        ),
      },
    ],
  }));

  server.resource('state', 'beamkeys://state', async () => ({
    contents: [
      {
        uri: 'beamkeys://state',
        mimeType: 'application/json',
        text: JSON.stringify(
          {
            connected: bridge.connected,
            clients: bridge.clientCount,
            pendingCues: bridge.pendingCues,
            bridgePort: bridge.port,
            state: bridge.state,
          },
          null,
          2,
        ),
      },
    ],
  }));

  server.tool(
    'get_show_state',
    'Inspect the live Beamkeys browser connection and current show state (active venue, BPM, colour ambience, camera, active/latched keys, blackout, and scheduled cues). Call this before acting if you need to check whether a browser tab is connected or what is currently playing.',
    {},
    async () => {
      if (bridge.connected) bridge.send({ type: 'ping' });
      return textResult({
        connected: bridge.connected,
        clients: bridge.clientCount,
        pendingCues: bridge.pendingCues,
        bridgePort: bridge.port,
        state: bridge.state,
        ...(bridge.connected ? {} : { hint: connectHint(bridge.port) }),
      });
    },
  );

  server.tool(
    'list_catalog',
    'List all 21 playable Beamkeys venues, 10 colour ambiences, 26 default light/effect keys (grouped into movement, rhythm, and effects), and camera presets. Call this when choosing a venue, palette, or effect name for a specific music genre or mood.',
    {
      section: z
        .enum(['all', 'venues', 'ambiences', 'keys', 'cameras'])
        .optional()
        .describe('Which catalog section to return. Defaults to "all".'),
    },
    async ({ section = 'all' }) => {
      if (section === 'venues') return textResult({ venues: VENUES });
      if (section === 'ambiences') return textResult({ ambiences: AMBIENCES });
      if (section === 'keys') return textResult({ keys: KEY_EFFECTS.map(({ code, key, row, anim }) => ({ code, key, row, anim })) });
      if (section === 'cameras') return textResult({ cameras: CAMERAS, timesOfDay: TIMES_OF_DAY });
      return textResult({
        venues: VENUES,
        ambiences: AMBIENCES,
        cameras: CAMERAS,
        timesOfDay: TIMES_OF_DAY,
        keys: KEY_EFFECTS.map(({ code, key, row, anim }) => ({ code, key, row, anim })),
      });
    },
  );

  server.tool(
    'set_venue',
    'Switch the live Beamkeys show to one of the 21 playable venues and automatically sit at the light desk in play mode. Optionally set the camera angle and time of day (for open-air venues). Use list_catalog if you are unsure of the venue id.',
    {
      venue: z.string().describe('Venue id or name (e.g. "cellar", "festival", "dam", "warehouse", "champagne", "eightball").'),
      camera: z.enum(CAMERAS).optional().describe('Camera angle: "crowd" (front), "wide", "drone", or "stage".'),
      time_of_day: z
        .enum(TIMES_OF_DAY)
        .optional()
        .describe('Lighting time of day for open-air stages: "auto", "dawn", "day", "dusk", or "night".'),
    },
    async ({ venue, camera, time_of_day }) => {
      const resolved = resolveVenue(venue);
      if (!resolved) {
        return textResult(
          {
            error: `Unknown venue "${venue}".`,
            action: 'Call list_catalog(section="venues") and retry with one of the 21 valid venue ids.',
            validIds: VENUES.map((v) => v.id),
          },
          true,
        );
      }
      if (!bridge.connected) return textResult({ error: connectHint(bridge.port) }, true);
      const { delivered } = bridge.send({ type: 'venue', venue: resolved.id, camera, timeOfDay: time_of_day });
      return textResult({
        ok: true,
        delivered,
        venue: resolved.id,
        venueName: resolved.name,
        ...(camera ? { camera } : {}),
        ...(time_of_day ? { time_of_day } : {}),
      });
    },
  );

  server.tool(
    'set_mood',
    'Set the musical tempo (BPM), colour palette (ambience), master intensity, animation speed, or strobe safety limiter on the live show. Safe strobe defaults to true (keeps flashes <= 3 Hz) and should stay true unless the user explicitly asks otherwise.',
    {
      bpm: z.number().min(60).max(200).optional().describe('Tempo in beats per minute (60 to 200, e.g. 130 for techno, 124 for house, 174 for DnB).'),
      ambience: z
        .union([z.string(), z.number().int().min(0).max(9)])
        .optional()
        .describe('Colour palette name ("ice", "fire", "neon", "gold", "rainbow", "ocean", "acid", "red", "violet", "white") or index 0-9.'),
      intensity: z.number().min(0).max(1).optional().describe('Master light brightness from 0 (dark) to 1 (full).'),
      speed: z.number().min(0.25).max(3).optional().describe('Animation speed multiplier from 0.25 to 3 (1 is normal).'),
      safe_strobe: z.boolean().optional().describe('Keep flash limiter on (<= 3 Hz). Defaults to true.'),
    },
    async ({ bpm, ambience, intensity, speed, safe_strobe }) => {
      let resolvedAmbience = undefined;
      if (ambience !== undefined) {
        resolvedAmbience = resolveAmbience(ambience);
        if (!resolvedAmbience) {
          return textResult(
            {
              error: `Unknown ambience "${ambience}".`,
              action: 'Use one of the 10 ambience names or indices 0-9.',
              validAmbiences: AMBIENCES.map((a) => `${a.index}:${a.id}`),
            },
            true,
          );
        }
      }
      if (bpm === undefined && resolvedAmbience === undefined && intensity === undefined && speed === undefined && safe_strobe === undefined) {
        return textResult({ error: 'Provide at least one parameter: bpm, ambience, intensity, speed, or safe_strobe.' }, true);
      }
      if (!bridge.connected) return textResult({ error: connectHint(bridge.port) }, true);
      const { delivered } = bridge.send({
        type: 'mood',
        bpm: bpm !== undefined ? Math.round(bpm) : undefined,
        ambience: resolvedAmbience?.index,
        intensity,
        speed,
        safeStrobe: safe_strobe,
      });
      return textResult({
        ok: true,
        delivered,
        ...(bpm !== undefined ? { bpm: Math.round(bpm) } : {}),
        ...(resolvedAmbience ? { ambience: resolvedAmbience.id, ambienceIndex: resolvedAmbience.index } : {}),
        ...(intensity !== undefined ? { intensity } : {}),
        ...(speed !== undefined ? { speed } : {}),
        ...(safe_strobe !== undefined ? { safe_strobe } : {}),
      });
    },
  );

  server.tool(
    'control_keys',
    'Latch, replace, release, or momentarily tap one or more light show keys. Accepts key codes ("KeyQ"), single letters ("Q"), or effect names ("tornado", "strobe", "chase", "pulse", "blinders", "laserFan", "laserTunnel", "flames", "co2", "sparks", "confetti", "fireworks"). Use action="replace" to cleanly transition from one look to the next.',
    {
      action: z
        .enum(['latch', 'replace', 'release', 'tap'])
        .describe('"latch" adds keys, "replace" clears previous MCP keys then latches these, "release" turns off these keys, "tap" holds for duration_ms then releases.'),
      keys: z.array(z.string()).min(1).max(12).describe('List of keys or effect names, e.g. ["tornado", "strobe", "laserFan"].'),
      duration_ms: z
        .number()
        .int()
        .min(100)
        .max(15000)
        .optional()
        .describe('Hold duration in milliseconds when action="tap". Defaults to 1500.'),
    },
    async ({ action, keys, duration_ms }) => {
      const { codes, invalid } = parseKeys(keys);
      if (invalid.length > 0) {
        return textResult(
          {
            error: `Unknown key or effect name(s): ${invalid.join(', ')}.`,
            action: 'Call list_catalog(section="keys") for valid key codes and effect names.',
          },
          true,
        );
      }
      if (!bridge.connected) return textResult({ error: connectHint(bridge.port) }, true);
      const { delivered } = bridge.send({
        type: 'keys',
        action,
        keys: codes,
        durationMs: action === 'tap' ? (duration_ms ?? 1500) : undefined,
      });
      return textResult({ ok: true, delivered, action, keys: codes });
    },
  );

  server.tool(
    'trigger_drop',
    'Trigger the full-rig Space-bar drop (fan, blinders, laser fan, flames, CO2, confetti, and sparks all at once). Optionally precede it with a brief blackout (e.g. 400ms) for dramatic contrast.',
    {
      duration_ms: z.number().int().min(300).max(8000).optional().describe('How long to hold the drop in ms. Defaults to 1800.'),
      pre_blackout_ms: z
        .number()
        .int()
        .min(0)
        .max(3000)
        .optional()
        .describe('Optional silence/blackout duration in ms right before the drop hits. Defaults to 0.'),
    },
    async ({ duration_ms = 1800, pre_blackout_ms = 0 }) => {
      if (!bridge.connected) return textResult({ error: connectHint(bridge.port) }, true);
      const { delivered } = bridge.send({
        type: 'drop',
        durationMs: duration_ms,
        preBlackoutMs: pre_blackout_ms,
      });
      return textResult({ ok: true, delivered, duration_ms, pre_blackout_ms });
    },
  );

  server.tool(
    'set_blackout',
    'Turn full-rig blackout on or off, and optionally clear all MCP-latched keys and cancel any running show sequence. Use active=false with clear_keys=true to cleanly reset the rig.',
    {
      active: z.boolean().describe('true to black out all lights, false to restore lights.'),
      clear_keys: z.boolean().optional().describe('Also release all MCP-controlled keys and cancel any scheduled show sequence. Defaults to false.'),
    },
    async ({ active, clear_keys = false }) => {
      const cancelledCues = clear_keys ? bridge.cancelSequence() : 0;
      if (!bridge.connected) return textResult({ error: connectHint(bridge.port), cancelledCues }, true);
      const { delivered } = bridge.send({ type: 'blackout', active, clearKeys: clear_keys });
      return textResult({ ok: true, delivered, active, clear_keys, cancelledCues });
    },
  );

  const cueSchema = z.object({
    at_ms: z.number().int().min(0).max(120_000).describe('When this cue fires in milliseconds from now (0 to 120000).'),
    label: z.string().optional().describe('Short label for this section, e.g. "Intro", "Buildup", "Drop", "Outro".'),
    venue: z.string().optional().describe('Optional venue switch at this cue.'),
    camera: z.enum(CAMERAS).optional().describe('Optional camera cut at this cue.'),
    time_of_day: z.enum(TIMES_OF_DAY).optional().describe('Optional time of day change.'),
    bpm: z.number().min(60).max(200).optional().describe('Optional BPM change.'),
    ambience: z.union([z.string(), z.number().int().min(0).max(9)]).optional().describe('Optional colour palette change.'),
    intensity: z.number().min(0).max(1).optional().describe('Optional intensity (0-1).'),
    speed: z.number().min(0.25).max(3).optional().describe('Optional speed multiplier (0.25-3).'),
    replace_keys: z.array(z.string()).max(12).optional().describe('Replace all MCP keys with these effects/keys.'),
    latch_keys: z.array(z.string()).max(12).optional().describe('Add these effects/keys on top of active ones.'),
    release_keys: z.array(z.string()).max(12).optional().describe('Release these effects/keys.'),
    drop_ms: z.number().int().min(300).max(8000).optional().describe('Fire the full-rig drop for this many ms.'),
    blackout: z.boolean().optional().describe('Set blackout on or off.'),
  });

  server.tool(
    'play_show_sequence',
    'Choreograph a timed multi-cue light show in one call (e.g. intro -> buildup -> blackout -> drop -> groove -> outro). Prefer this over many separate tool calls when the user asks for a full show or set.',
    {
      cues: z.array(cueSchema).min(1).max(30).describe('Ordered list of timed cues (up to 30 cues, spanning up to 2 minutes).'),
      cancel_previous: z.boolean().optional().describe('Cancel any previously running sequence before starting this one. Defaults to true.'),
    },
    async ({ cues, cancel_previous = true }) => {
      // Validate every cue up front so nothing runs half-broken.
      const compiled: Array<{
        atMs: number;
        label?: string;
        commands: Array<Parameters<BridgeServer['send']>[0]>;
      }> = [];

      for (let i = 0; i < cues.length; i++) {
        const cue = cues[i];
        const commands: Array<Parameters<BridgeServer['send']>[0]> = [];

        if (cue.venue !== undefined) {
          const v = resolveVenue(cue.venue);
          if (!v) return textResult({ error: `Cue #${i + 1}: unknown venue "${cue.venue}".` }, true);
          commands.push({ type: 'venue', venue: v.id, camera: cue.camera, timeOfDay: cue.time_of_day });
        } else if (cue.camera !== undefined || cue.time_of_day !== undefined) {
          const currentVenue = bridge.state?.venue ?? 'festival';
          commands.push({ type: 'venue', venue: currentVenue, camera: cue.camera, timeOfDay: cue.time_of_day });
        }

        if (cue.bpm !== undefined || cue.ambience !== undefined || cue.intensity !== undefined || cue.speed !== undefined) {
          let ambIdx: number | undefined;
          if (cue.ambience !== undefined) {
            const a = resolveAmbience(cue.ambience);
            if (!a) return textResult({ error: `Cue #${i + 1}: unknown ambience "${cue.ambience}".` }, true);
            ambIdx = a.index;
          }
          commands.push({
            type: 'mood',
            bpm: cue.bpm !== undefined ? Math.round(cue.bpm) : undefined,
            ambience: ambIdx,
            intensity: cue.intensity,
            speed: cue.speed,
          });
        }

        if (cue.blackout !== undefined) {
          commands.push({ type: 'blackout', active: cue.blackout, clearKeys: false });
        }

        if (cue.replace_keys && cue.replace_keys.length > 0) {
          const { codes, invalid } = parseKeys(cue.replace_keys);
          if (invalid.length > 0) return textResult({ error: `Cue #${i + 1}: unknown key/effect(s) ${invalid.join(', ')}.` }, true);
          commands.push({ type: 'keys', action: 'replace', keys: codes });
        }

        if (cue.latch_keys && cue.latch_keys.length > 0) {
          const { codes, invalid } = parseKeys(cue.latch_keys);
          if (invalid.length > 0) return textResult({ error: `Cue #${i + 1}: unknown key/effect(s) ${invalid.join(', ')}.` }, true);
          commands.push({ type: 'keys', action: 'latch', keys: codes });
        }

        if (cue.release_keys && cue.release_keys.length > 0) {
          const { codes, invalid } = parseKeys(cue.release_keys);
          if (invalid.length > 0) return textResult({ error: `Cue #${i + 1}: unknown key/effect(s) ${invalid.join(', ')}.` }, true);
          commands.push({ type: 'keys', action: 'release', keys: codes });
        }

        if (cue.drop_ms !== undefined) {
          commands.push({ type: 'drop', durationMs: cue.drop_ms, preBlackoutMs: 0 });
        }

        compiled.push({ atMs: cue.at_ms, label: cue.label, commands });
      }

      if (!bridge.connected) return textResult({ error: connectHint(bridge.port) }, true);
      const cancelledPrevious = cancel_previous ? bridge.cancelSequence() : 0;

      for (const item of compiled) {
        if (item.atMs === 0) {
          for (const cmd of item.commands) bridge.send(cmd);
        } else {
          bridge.schedule(item.atMs, () => {
            for (const cmd of item.commands) bridge.send(cmd);
          });
        }
      }

      const durationMs = Math.max(...compiled.map((c) => c.atMs));
      return textResult({
        ok: true,
        scheduledCues: compiled.length,
        cancelledPrevious,
        durationMs,
        timeline: compiled.map((c) => ({ at_ms: c.atMs, label: c.label ?? null, actions: c.commands.length })),
      });
    },
  );

  return server;
}
