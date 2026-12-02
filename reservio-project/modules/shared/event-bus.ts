import { singleton } from "./kernel";

/** Base for every domain event that crosses a module boundary. */
export interface DomainEvent {
  type: string;
  occurredAt: string;
}

type Handler = (event: DomainEvent) => void | Promise<void>;

/**
 * In-process event bus (dashed arrows in the logical view).
 * A failing subscriber never blocks the publisher.
 */
class EventBus {
  private handlers = new Map<string, Handler[]>();

  subscribe<E extends DomainEvent>(type: E["type"], handler: (event: E) => void | Promise<void>) {
    const list = this.handlers.get(type) ?? [];
    list.push(handler as Handler);
    this.handlers.set(type, list);
  }

  async publish(event: DomainEvent) {
    for (const handler of this.handlers.get(event.type) ?? []) {
      try {
        await handler(event);
      } catch (err) {
        console.error(`[event-bus] subscriber failed for ${event.type}`, err);
      }
    }
  }
}

export const eventBus = singleton("eventBus", () => new EventBus());
