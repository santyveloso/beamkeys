/**
 * Optional local MCP bridge: active only when `?mcp` is present in the URL.
 * Connects via Server-Sent Events to the local Beamkeys MCP server (`127.0.0.1:4190` by default)
 * so AI clients (Claude, Cursor, etc.) can direct the live 3D light show.
 */
import type { Controller } from './controller';
import { BLACKOUT_KEY, DROP_KEY } from './core/keymap';
import { AMBIENCES } from './core/palettes';
import type { TimeOfDay } from './core/daytime';
import type { StageId } from './core/types';
import { VENUES, type CameraId } from './stages';
import { goVenue, setBpm, setSettings, setUi, ui } from './store';

type McpCommand =
  | { type: 'venue'; venue: string; camera?: CameraId; timeOfDay?: TimeOfDay }
  | { type: 'mood'; bpm?: number; ambience?: number; intensity?: number; speed?: number; safeStrobe?: boolean }
  | { type: 'keys'; action: 'latch' | 'release' | 'replace' | 'tap'; keys: string[]; durationMs?: number }
  | { type: 'drop'; durationMs: number; preBlackoutMs: number }
  | { type: 'blackout'; active: boolean; clearKeys: boolean }
  | { type: 'ping' };

const SOURCE = 'mcp';

/** Resolve the bridge base URL from `?mcp` (only localhost / 127.0.0.1 allowed). */
export function resolveMcpBaseUrl(search: string): string | null {
  const params = new URLSearchParams(search);
  if (!params.has('mcp')) return null;
  const raw = (params.get('mcp') ?? '').trim();
  if (!raw || raw === '1' || raw === 'true') return 'http://127.0.0.1:4190';
  if (/^\d{2,5}$/.test(raw)) return `http://127.0.0.1:${raw}`;
  try {
    const u = new URL(raw);
    if ((u.protocol === 'http:' || u.protocol === 'https:') && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) {
      return `${u.protocol}//${u.host}`;
    }
  } catch {
    // ignore malformed values
  }
  return 'http://127.0.0.1:4190';
}

export function connectMcpBridge(ctl: Controller): (() => void) | null {
  const base = resolveMcpBaseUrl(location.search);
  if (!base || typeof EventSource === 'undefined') return null;

  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };

  const snapshot = () => {
    const s = ui();
    const venue = VENUES[s.doc.stage.id];
    const amb = AMBIENCES[ctl.show.ambience];
    const activeKeys = [...new Set(ctl.show.voices.voices.map((v) => v.code))];
    const latchedKeys = activeKeys.filter((c) => ctl.show.voices.isLatched(c));
    return {
      venue: s.doc.stage.id,
      venueName: venue?.en ?? s.doc.stage.id,
      mode: s.mode,
      bpm: s.doc.bpm,
      ambience: ctl.show.ambience,
      ambienceName: amb?.id ?? String(ctl.show.ambience),
      camera: s.camera,
      intensity: s.intensity,
      speed: s.speed,
      safeStrobe: !s.fullStrobe,
      blackout: ctl.show.isBlackout,
      timeOfDay: s.settings.time,
      hour: ctl.show.engine.hour,
      activeKeys,
      latchedKeys,
    };
  };

  const pushState = () => {
    void fetch(`${base}/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot()),
      keepalive: true,
    }).catch(() => {
      // bridge offline — EventSource will reconnect automatically
    });
  };

  const ensureDesk = () => {
    const s = ui();
    if (s.intro !== 'done' || s.opening || s.mode !== 'play' || s.menu || s.map) {
      setUi({ mode: 'play', intro: 'done', opening: false, menu: false, map: false });
    }
  };

  /** Wait until any pending venue swap has finished loadStage() so keys/ambience are not wiped. */
  const whenStageReady = (fn: () => void, tries = 20) => {
    if (ctl.show.engine.venue.id === ui().doc.stage.id || tries <= 0) {
      fn();
      return;
    }
    later(35, () => whenStageReady(fn, tries - 1));
  };

  const apply = (cmd: McpCommand) => {
    switch (cmd.type) {
      case 'ping':
        pushState();
        return;
      case 'venue': {
        ensureDesk();
        if (cmd.venue in VENUES) {
          const id = cmd.venue as StageId;
          if (!VENUES[id].place) goVenue(id);
        }
        if (cmd.camera) setUi({ camera: cmd.camera });
        if (cmd.timeOfDay) setSettings({ time: cmd.timeOfDay });
        whenStageReady(pushState);
        return;
      }
      case 'mood': {
        ensureDesk();
        whenStageReady(() => {
          if (cmd.bpm !== undefined) setBpm(cmd.bpm);
          if (cmd.ambience !== undefined && cmd.ambience >= 0 && cmd.ambience < AMBIENCES.length) {
            ctl.show.ambience = cmd.ambience;
            setUi({ ambience: cmd.ambience });
          }
          const patch: Partial<ReturnType<typeof ui>> = {};
          if (cmd.intensity !== undefined) patch.intensity = Math.max(0, Math.min(1, cmd.intensity));
          if (cmd.speed !== undefined) patch.speed = Math.max(0.25, Math.min(3, cmd.speed));
          if (cmd.safeStrobe !== undefined) patch.fullStrobe = !cmd.safeStrobe;
          if (Object.keys(patch).length > 0) setUi(patch);
          pushState();
        });
        return;
      }
      case 'keys': {
        ensureDesk();
        whenStageReady(() => {
          if (cmd.action === 'replace') ctl.show.allUp(SOURCE);
          if (cmd.action === 'latch' || cmd.action === 'replace') {
            for (const code of cmd.keys) ctl.show.down(code, true, SOURCE);
          } else if (cmd.action === 'release') {
            for (const code of cmd.keys) ctl.show.up(code, SOURCE);
          } else if (cmd.action === 'tap') {
            for (const code of cmd.keys) ctl.show.down(code, false, SOURCE);
            later(cmd.durationMs ?? 1500, () => {
              for (const code of cmd.keys) ctl.show.up(code, SOURCE);
              pushState();
            });
          }
          pushState();
        });
        return;
      }
      case 'drop': {
        ensureDesk();
        whenStageReady(() => {
          const fireDrop = () => {
            ctl.show.up(BLACKOUT_KEY, SOURCE);
            ctl.show.down(DROP_KEY, false, SOURCE);
            pushState();
            later(cmd.durationMs, () => {
              ctl.show.up(DROP_KEY, SOURCE);
              pushState();
            });
          };
          if (cmd.preBlackoutMs > 0) {
            ctl.show.down(BLACKOUT_KEY, false, SOURCE);
            pushState();
            later(cmd.preBlackoutMs, fireDrop);
          } else {
            fireDrop();
          }
        });
        return;
      }
      case 'blackout': {
        ensureDesk();
        whenStageReady(() => {
          if (cmd.clearKeys) ctl.show.allUp(SOURCE);
          if (cmd.active) ctl.show.down(BLACKOUT_KEY, false, SOURCE);
          else ctl.show.up(BLACKOUT_KEY, SOURCE);
          pushState();
        });
        return;
      }
    }
  };

  const es = new EventSource(`${base}/events`);
  es.onopen = () => pushState();
  es.onmessage = (ev) => {
    try {
      apply(JSON.parse(ev.data) as McpCommand);
    } catch {
      // ignore malformed messages
    }
  };

  const poll = window.setInterval(pushState, 2500);

  return () => {
    es.close();
    clearInterval(poll);
    for (const id of timers) clearTimeout(id);
    timers.clear();
    ctl.show.allUp(SOURCE);
  };
}
