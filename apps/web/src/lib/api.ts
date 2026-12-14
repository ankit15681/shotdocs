// Every call the web app makes to the server. Components never call fetch themselves.
import type { DocFull, DocSummary, ExportJob, ImageRevisionInfo, ImageEdits, VersionSummary } from '@shotdocs/shared';


/** Identifies this tab, so it can ignore server events about its own saves. */
export const CLIENT_ID = Math.random().toString(36).slice(2);

/** A response with an error status. `body` is the parsed JSON (a 409 carries the current document). */
export class HttpError extends Error {
  status: number;
  body: any;
  constructor(status: number, body: any) {
    super(body?.error ?? `Request failed (${status})`);
    this.status = status;
    this.body = body;
  }
}

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { 'Content-Type': 'application/json' };
  }
  const res = await fetch(url, init);
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, data);
  return data as T;
}

export const api = {
  listDocs: () => req<DocSummary[]>('GET', '/api/docs'),
  getDoc: (id: string) => req<DocFull>('GET', `/api/docs/${id}`),
  createDoc: (markdown?: string) => req<DocFull>('POST', '/api/docs', { markdown }),
  deleteDoc: (id: string) => req<void>('DELETE', `/api/docs/${id}`),
  saveDoc: (id: string, markdown: string, baseRev: number) =>
    req<{ id: string; rev: number; title: string; updatedAt: string }>('PUT', `/api/docs/${id}`, { markdown, baseRev, clientId: CLIENT_ID }),
  versions: (id: string) => req<VersionSummary[]>('GET', `/api/docs/${id}/versions`),
  version: (id: string, vid: number) => req<VersionSummary & { markdown: string }>('GET', `/api/docs/${id}/versions/${vid}`),
  restore: (id: string, vid: number, baseRev: number) =>
    req<DocFull>('POST', `/api/docs/${id}/versions/${vid}/restore`, { baseRev, clientId: CLIENT_ID }),
  uploadImage: (file: File) => {
    const fd = new FormData();
    fd.append('file', file, file.name || 'pasted-image.png');
    return req<{ id: string; rev: number; src: string; width: number; height: number; name: string }>('POST', '/api/images', fd);
  },
  imageMeta: (id: string, rev: number) => req<ImageRevisionInfo>('GET', `/api/images/${id}/r/${rev}/meta`),
  saveImage: (id: string, edits: ImageEdits) => req<{ rev: number; src: string }>('POST', `/api/images/${id}/revisions`, { edits }),
  /** Each image is sent under the markdown link it was matched to, so the server's path match is exact. */
  importMarkdown: (md: File, images: { ref: string; file: File }[]) => {
    const fd = new FormData();
    fd.append('markdown', md, md.name);
    for (const { ref, file } of images) fd.append('images', file, ref);
    return req<{ docId: string; missing: string[] }>('POST', '/api/import', fd);
  },
  exportPdf: (id: string, markdown: string) => req<ExportJob>('POST', `/api/docs/${id}/exports`, { markdown }),
  exports: () => req<ExportJob[]>('GET', '/api/exports'),
  retryExport: (jobId: string) => req<ExportJob>('POST', `/api/exports/${jobId}/retry`),
};

// Image metadata never changes for a given revision, so it is cached for the session.
const metaCache = new Map<string, Promise<ImageRevisionInfo>>();
export function imageMeta(id: string, rev: number): Promise<ImageRevisionInfo> {
  const key = `${id}/${rev}`;
  let p = metaCache.get(key);
  if (!p) {
    p = api.imageMeta(id, rev).catch((e) => {
      metaCache.delete(key);
      throw e;
    });
    metaCache.set(key, p);
  }
  return p;
}
