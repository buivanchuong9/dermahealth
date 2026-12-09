// What needs the person's attention, by source (a menu's unread messages, the bell, a
// ringing call). Pure, so the rules can be tested without a browser.

export type Listener = () => void;

export interface Attention {
  set(source: string, count: number): void;
  total(): number;
  get(source: string): number;
  subscribe(listener: Listener): () => void;
}

export function createAttention(): Attention {
  const counts = new Map<string, number>();
  const listeners = new Set<Listener>();
  const total = () => [...counts.values()].reduce((sum, n) => sum + n, 0);
  return {
    set(source, count) {
      const next = Math.max(0, Math.floor(count) || 0);
      if ((counts.get(source) ?? 0) === next) return;
      if (next === 0) counts.delete(source);
      else counts.set(source, next);
      for (const listener of [...listeners]) listener();
    },
    total,
    get: (source) => counts.get(source) ?? 0,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** "(3) DermaHealth": the number a person sees on a tab they are not looking at. */
export function titleWith(base: string, count: number, ringing = false): string {
  const clean = baseTitle(base);
  const prefix = ringing ? "📞 Cuộc gọi đến · " : "";
  if (count <= 0) return `${prefix}${clean}`;
  return `${prefix}(${count > 99 ? "99+" : count}) ${clean}`;
}

/** The title without what titleWith added, so it can be added again. */
export function baseTitle(title: string): string {
  return title.replace(/^📞 Cuộc gọi đến · /, "").replace(/^\((\d+|99\+)\) /, "");
}
