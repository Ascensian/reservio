import { singleton } from "./kernel";

/** Base for every domain event that crosses a module boundary. `id` is the same when an event is delivered twice. */
export interface DomainEvent {
  id: string;
  type: string;
  occurredAt: string;
}

type Handler = (event: DomainEvent) => void | Promise<void>;

/**
 * In-process event bus (dashed arrows in the logical view).
 * Modules never publish here: SQL triggers write events to an outbox, and shared/outbox.ts delivers them.
 * An event can be delivered more than once, so every handler must be idempotent.
 */
class EventBus {
  private handlers = new Map<string, Handler[]>();

  subscribe<E extends DomainEvent>(type: E["type"], handler: (event: E) => void | Promise<void>) {
    const list = this.handlers.get(type) ?? [];
    list.push(handler as Handler);
    this.handlers.set(type, list);
  }

  /** Runs every subscriber, even after a failure, then throws if one failed: the event will be delivered again. */
  async publish(event: DomainEvent) {
    const erreurs: unknown[] = [];
    for (const handler of this.handlers.get(event.type) ?? []) {
      try {
        await handler(event);
      } catch (err) {
        erreurs.push(err);
      }
    }
    if (erreurs.length) throw new AggregateError(erreurs, erreurs.map((e) => (e instanceof Error ? e.message : String(e))).join(" | "));
  }
}

export const eventBus = singleton("eventBus", () => new EventBus());
