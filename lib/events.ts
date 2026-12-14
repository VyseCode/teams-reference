export interface DomainEvent {
  type: string;
  entity: unknown;
  version?: number;
  occurredAt?: string;
  clientMutationId?: string;
}

/** Realtime seam: currently a logged no-op; later fans out to SSE/WebSocket without touching services. */
export function publish(event: DomainEvent): void {
  // eslint-disable-next-line no-console
  console.log(`[event] ${event.type} at ${event.occurredAt ?? new Date().toISOString()}`);
}
