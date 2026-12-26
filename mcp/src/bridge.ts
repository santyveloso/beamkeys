/** Local HTTP SSE + POST bridge between the MCP stdio server and the Beamkeys browser tab. */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { CameraId, TimeOfDay } from './catalog.js';

export type BridgeCommand =
  | { type: 'venue'; venue: string; camera?: CameraId; timeOfDay?: TimeOfDay }
  | { type: 'mood'; bpm?: number; ambience?: number; intensity?: number; speed?: number; safeStrobe?: boolean }
  | { type: 'keys'; action: 'latch' | 'release' | 'replace' | 'tap'; keys: string[]; durationMs?: number }
  | { type: 'drop'; durationMs: number; preBlackoutMs: number }
  | { type: 'blackout'; active: boolean; clearKeys: boolean }
  | { type: 'ping' };

export interface LiveShowState {
  venue: string;
  venueName?: string;
  mode: string;
  bpm: number;
  ambience: number;
  ambienceName?: string;
  camera: string;
  intensity: number;
  speed: number;
  safeStrobe: boolean;
  blackout: boolean;
  timeOfDay?: string;
  hour?: number | null;
  activeKeys: string[];
  latchedKeys: string[];
}

export class BridgeServer {
  private server: Server;
  private clients = new Set<ServerResponse>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private nextId = 1;
  private _port: number;
  state: LiveShowState | null = null;
  lastStateAt: number | null = null;

  constructor(port = 4190) {
    this._port = port;
    this.server = createServer((req, res) => this.handle(req, res));
  }

  get port(): number {
    return this._port;
  }

  get clientCount(): number {
    return this.clients.size;
  }

  get connected(): boolean {
    return this.clients.size > 0;
  }

  async start(): Promise<number> {
    await new Promise<void>((resolve, reject) => {
      const onError = (err: Error) => {
        this.server.off('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        this.server.off('error', onError);
        const addr = this.server.address();
        if (addr && typeof addr === 'object') this._port = addr.port;
        resolve();
      };
      this.server.once('error', onError);
      this.server.once('listening', onListening);
      this.server.listen(this._port, '127.0.0.1');
    });
    this.heartbeat = setInterval(() => {
      for (const res of this.clients) {
        try {
          res.write(': heartbeat\n\n');
        } catch {
          this.clients.delete(res);
        }
      }
    }, 20_000);
    this.heartbeat.unref();
    return this._port;
  }

  async close(): Promise<void> {
    this.cancelSequence();
    if (this.heartbeat) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
    for (const res of this.clients) {
      try {
        res.end();
      } catch {
        // ignore closed sockets
      }
    }
    this.clients.clear();
    if (!this.server.listening) return;
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  send(command: BridgeCommand): { id: number; delivered: number } {
    const id = this.nextId++;
    const payload = `data: ${JSON.stringify({ id, ...command })}\n\n`;
    for (const res of [...this.clients]) {
      try {
        res.write(payload);
      } catch {
        this.clients.delete(res);
      }
    }
    return { id, delivered: this.clients.size };
  }

  schedule(delayMs: number, fn: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      fn();
    }, delayMs);
    this.timers.add(timer);
  }

  cancelSequence(): number {
    const count = this.timers.size;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    return count;
  }

  get pendingCues(): number {
    return this.timers.size;
  }

  private cors(res: ServerResponse): void {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }

  private handle(req: IncomingMessage, res: ServerResponse): void {
    this.cors(res);
    const url = req.url?.split('?')[0] ?? '/';

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          port: this._port,
          connected: this.connected,
          clients: this.clients.size,
          pendingCues: this.timers.size,
          lastStateAt: this.lastStateAt,
          state: this.state,
        }),
      );
      return;
    }

    if (req.method === 'GET' && url === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      res.write(': connected\n\n');
      this.clients.add(res);
      req.on('close', () => {
        this.clients.delete(res);
      });
      return;
    }

    if (req.method === 'POST' && url === '/state') {
      let body = '';
      req.on('data', (chunk: Buffer) => {
        body += chunk.toString('utf8');
        if (body.length > 65_536) req.destroy();
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body) as LiveShowState;
          if (parsed && typeof parsed.venue === 'string') {
            this.state = parsed;
            this.lastStateAt = Date.now();
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
            return;
          }
        } catch {
          // fall through to 400
        }
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid state payload' }));
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  }
}
