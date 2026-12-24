/** What the world remembers between visits. Plain JSON in the browser; a damaged or blocked store never stops the show. */
const KEY = 'beamkeys.world.v1';

interface Store { found: Record<string, number>; data: Record<string, unknown> }
const read = (): Store => {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Store>;
    return { found: o.found && typeof o.found === 'object' ? { ...o.found } : {}, data: o.data && typeof o.data === 'object' ? { ...o.data } : {} };
  } catch { return { found: {}, data: {} }; }
};

export class Memory {
  private store = read();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Runs the first time something happens, and only then. */
  onFind: ((id: string) => void) | null = null;

  has(id: string) { return id in this.store.found; }
  get count() { return Object.keys(this.store.found).length; }
  get found(): readonly string[] { return Object.keys(this.store.found); }
  find(id: string) {
    if (this.has(id)) return;
    this.store.found[id] = Date.now();
    this.save();
    this.onFind?.(id);
  }
  get<T>(key: string, or: T): T { return (this.store.data[key] as T | undefined) ?? or; }
  /** Written a moment later, so something that changes every frame costs one write a second. */
  set(key: string, value: unknown) { this.store.data[key] = value; this.timer ??= setTimeout(() => this.save(), 1000); }
  save() {
    clearTimeout(this.timer); this.timer = undefined;
    try { localStorage.setItem(KEY, JSON.stringify(this.store)); } catch { /* private mode */ }
  }
}
