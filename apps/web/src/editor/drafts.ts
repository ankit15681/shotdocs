// Unsaved changes are kept in localStorage until the server has them, so a reload, a
// crash or the server being down never loses work.

/** `baseRev` is the server revision the draft was written on top of. */
export type Draft = { markdown: string; baseRev: number; at: number };

const key = (docId: string) => `shotdocs:draft:${docId}`;

export function readDraft(docId: string): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(key(docId)) ?? 'null');
  } catch {
    return null;
  }
}

export function writeDraft(docId: string, markdown: string, baseRev: number) {
  try {
    localStorage.setItem(key(docId), JSON.stringify({ markdown, baseRev, at: Date.now() } satisfies Draft));
  } catch {
    // Storage full or disabled: the normal save still runs.
  }
}

export function clearDraft(docId: string) {
  localStorage.removeItem(key(docId));
}
