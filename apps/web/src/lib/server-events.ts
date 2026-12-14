// Live updates from the server over Server-Sent Events. One connection per tab, shared by
// every component that listens.
//   docs       – the document list changed (created, deleted, imported)
//   doc-saved  – a document has a new revision (data: id, rev, title, updatedAt, clientId)
//   export     – an export job changed (data: ExportJob)
export type ServerEvent = 'docs' | 'doc-saved' | 'export';

type Listener = (event: ServerEvent, data: any) => void;

const EVENTS: ServerEvent[] = ['docs', 'doc-saved', 'export'];
const listeners = new Set<Listener>();
let source: EventSource | null = null;

/** Subscribe to server events. Returns the unsubscribe function, ready for a useEffect cleanup. */
export function onServerEvent(fn: Listener): () => void {
  if (!source) {
    source = new EventSource('/api/events');
    for (const event of EVENTS) {
      source.addEventListener(event, (e) => {
        const data = JSON.parse((e as MessageEvent).data);
        for (const l of listeners) l(event, data);
      });
    }
  }
  listeners.add(fn);
  return () => listeners.delete(fn);
}
