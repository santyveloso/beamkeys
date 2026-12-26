import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { BridgeServer } from '../src/bridge.js';
import { AMBIENCES, KEY_EFFECTS, VENUES, resolveAmbience, resolveKey, resolveVenue } from '../src/catalog.js';
import { createBeamkeysServer } from '../src/server.js';

describe('catalog resolvers', () => {
  it('exposes all 21 venues, 10 ambiences, and 26 default keys', () => {
    expect(VENUES).toHaveLength(21);
    expect(AMBIENCES).toHaveLength(10);
    expect(KEY_EFFECTS).toHaveLength(26);
  });

  it('resolves venues by id or human name', () => {
    expect(resolveVenue('cellar')?.id).toBe('cellar');
    expect(resolveVenue('Pier 9')?.id).toBe('warehouse');
    expect(resolveVenue('Champagne Pool')?.id).toBe('champagne');
    expect(resolveVenue('unknown-place')).toBeNull();
  });

  it('resolves ambiences by name or index', () => {
    expect(resolveAmbience('red')?.index).toBe(7);
    expect(resolveAmbience(2)?.id).toBe('neon');
    expect(resolveAmbience('6')?.id).toBe('acid');
    expect(resolveAmbience(99)).toBeNull();
    expect(resolveAmbience('magenta')).toBeNull();
  });

  it('resolves keys by code, letter, animation name, or alias', () => {
    expect(resolveKey('KeyQ')?.code).toBe('KeyQ');
    expect(resolveKey('q')?.code).toBe('KeyQ');
    expect(resolveKey('tornado')?.code).toBe('KeyQ');
    expect(resolveKey('strobe')?.code).toBe('KeyA');
    expect(resolveKey('laser_fan')?.code).toBe('KeyZ');
    expect(resolveKey('pyro')?.code).toBe('KeyC');
    expect(resolveKey('bogus_fx')).toBeNull();
  });
});

describe('MCP server + live SSE bridge', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function setup() {
    const bridge = new BridgeServer(0);
    const port = await bridge.start();
    const server = createBeamkeysServer(bridge);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(clientTransport);

    cleanups.push(async () => {
      await client.close();
      await server.close();
      await bridge.close();
    });

    return { bridge, port, client };
  }

  async function connectFakeBrowser(port: number) {
    const received: Array<Record<string, unknown>> = [];
    const ac = new AbortController();
    const res = await fetch(`http://127.0.0.1:${port}/events`, { signal: ac.signal });
    expect(res.status).toBe(200);
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const pump = (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            const line = frame.trim();
            if (line.startsWith('data: ')) {
              received.push(JSON.parse(line.slice(6)));
            }
          }
        }
      } catch {
        // aborted on cleanup
      }
    })();

    cleanups.push(async () => {
      ac.abort();
      await pump;
    });

    // Wait briefly for the server to register the SSE client.
    await new Promise((r) => setTimeout(r, 40));
    return { received };
  }

  it('registers all 8 tools and 2 resources', async () => {
    const { client } = await setup();
    const tools = await client.listTools();
    expect(tools.tools.map((t) => t.name).sort()).toEqual([
      'control_keys',
      'get_show_state',
      'list_catalog',
      'play_show_sequence',
      'set_blackout',
      'set_mood',
      'set_venue',
      'trigger_drop',
    ]);
    const resources = await client.listResources();
    expect(resources.resources.map((r) => r.uri).sort()).toEqual(['beamkeys://catalog', 'beamkeys://state']);
  });

  it('gives an actionable connection hint when no browser tab is connected', async () => {
    const { client } = await setup();
    const res = await client.callTool({ name: 'set_venue', arguments: { venue: 'cellar' } });
    expect(res.isError).toBe(true);
    const text = (res.content as Array<{ text: string }>)[0].text;
    expect(text).toContain('?mcp');
  });

  it('returns actionable errors on invalid venue or key names', async () => {
    const { client, port } = await setup();
    await connectFakeBrowser(port);

    const badVenue = await client.callTool({ name: 'set_venue', arguments: { venue: 'moonbase' } });
    expect(badVenue.isError).toBe(true);
    expect((badVenue.content as Array<{ text: string }>)[0].text).toContain('list_catalog');

    const badKey = await client.callTool({ name: 'control_keys', arguments: { action: 'latch', keys: ['not_an_effect'] } });
    expect(badKey.isError).toBe(true);
    expect((badKey.content as Array<{ text: string }>)[0].text).toContain('not_an_effect');
  });

  it('delivers live venue, mood, key, drop, and state commands end-to-end', async () => {
    const { client, port } = await setup();
    const browser = await connectFakeBrowser(port);

    // Post state from browser
    const stateRes = await fetch(`http://127.0.0.1:${port}/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        venue: 'cellar',
        mode: 'play',
        bpm: 130,
        ambience: 7,
        camera: 'crowd',
        intensity: 1,
        speed: 1,
        safeStrobe: true,
        blackout: false,
        activeKeys: ['KeyQ'],
        latchedKeys: ['KeyQ'],
      }),
    });
    expect(stateRes.status).toBe(200);

    const st = await client.callTool({ name: 'get_show_state', arguments: {} });
    const stJson = JSON.parse((st.content as Array<{ text: string }>)[0].text);
    expect(stJson.connected).toBe(true);
    expect(stJson.state.venue).toBe('cellar');
    expect(stJson.state.bpm).toBe(130);

    await client.callTool({ name: 'set_venue', arguments: { venue: 'cellar', camera: 'wide', time_of_day: 'night' } });
    await client.callTool({ name: 'set_mood', arguments: { bpm: 130, ambience: 'red', intensity: 0.9 } });
    await client.callTool({ name: 'control_keys', arguments: { action: 'replace', keys: ['tornado', 'strobe', 'laserFan'] } });
    await client.callTool({ name: 'trigger_drop', arguments: { duration_ms: 1200, pre_blackout_ms: 300 } });

    await new Promise((r) => setTimeout(r, 40));
    expect(browser.received.some((m) => m.type === 'venue' && m.venue === 'cellar' && m.camera === 'wide')).toBe(true);
    expect(browser.received.some((m) => m.type === 'mood' && m.bpm === 130 && m.ambience === 7)).toBe(true);
    expect(
      browser.received.some(
        (m) =>
          m.type === 'keys' &&
          m.action === 'replace' &&
          Array.isArray(m.keys) &&
          m.keys.join(',') === 'KeyQ,KeyA,KeyZ',
      ),
    ).toBe(true);
    expect(browser.received.some((m) => m.type === 'drop' && m.durationMs === 1200 && m.preBlackoutMs === 300)).toBe(true);
  });

  it('schedules and cancels multi-cue sequences cleanly', async () => {
    const { client, port } = await setup();
    const browser = await connectFakeBrowser(port);

    const seq = await client.callTool({
      name: 'play_show_sequence',
      arguments: {
        cues: [
          { at_ms: 0, label: 'Start', venue: 'warehouse', bpm: 132, ambience: 'acid', replace_keys: ['sweepLeft', 'pulse'] },
          { at_ms: 60, label: 'Drop', latch_keys: ['laserTunnel'], drop_ms: 800 },
          { at_ms: 5000, label: 'Cancelled later', blackout: true },
        ],
      },
    });
    expect(seq.isError).toBe(false);

    await new Promise((r) => setTimeout(r, 120));
    expect(browser.received.some((m) => m.type === 'venue' && m.venue === 'warehouse')).toBe(true);
    expect(browser.received.some((m) => m.type === 'drop' && m.durationMs === 800)).toBe(true);

    const reset = await client.callTool({ name: 'set_blackout', arguments: { active: false, clear_keys: true } });
    const resetJson = JSON.parse((reset.content as Array<{ text: string }>)[0].text);
    expect(resetJson.cancelledCues).toBe(1);
  });
});
