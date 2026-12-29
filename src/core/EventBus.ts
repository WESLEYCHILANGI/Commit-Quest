/**
 * Tiny typed-ish event bus. Everything in Commit Quest is event-driven:
 * ts-git-sim emits semantic events; the world, Chronicle Map, HUD and
 * quest engine all subscribe (blueprint §10).
 */
export type Handler = (payload?: any) => void;

export class EventBus {
  private handlers = new Map<string, Set<Handler>>();

  on(event: string, fn: Handler): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(fn);
    return () => set!.delete(fn);
  }

  emit(event: string, payload?: any): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(payload);
      } catch (err) {
        // A subscriber failing must never corrupt repo state or other UIs.
        console.error(`[bus] handler for "${event}" threw`, err);
      }
    }
  }
}
