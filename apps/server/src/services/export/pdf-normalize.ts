// Chrome writes a few values into every PDF that change from run to run. This rewrites
// them to fixed values, so the same document always exports to the same bytes.
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef, PDFString, type PDFContext } from 'pdf-lib';

/** The timestamp written into every PDF. */
const FIXED_DATE = new Date('2026-01-01T00:00:00Z');

export async function normalizePdf(pdf: Uint8Array, title: string, hash: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });

  // Info dictionary: fixed dates and names.
  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setProducer('ShotDocs PDF export');
  doc.setCreator('ShotDocs');
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);

  // The file /ID is normally random; use the content hash instead.
  const id = PDFArray.withContext(doc.context);
  id.push(PDFHexString.of(hash));
  id.push(PDFHexString.of(hash));
  doc.context.trailerInfo.ID = id;

  // Skia also writes an XMP stream with the render time; the Info dictionary above replaces it.
  doc.catalog.delete(PDFName.of('Metadata'));

  renumberStructureIds(doc);
  return doc.save({ useObjectStreams: false, updateFieldAppearances: false });
}

const TYPE = PDFName.of('Type');
const STRUCT_ELEM = PDFName.of('StructElem');
const ID = PDFName.of('ID');

/**
 * In a tagged PDF, Chrome names structure elements after a DOM node counter that is
 * shared by every page it renders at once (`/ID (node00000096)`), so two exports
 * running together get different IDs. Renumber them in document order, then fix the
 * two places that refer to them: the ID lookup tree and table-cell header links.
 */
function renumberStructureIds(doc: PDFDocument) {
  const ctx = doc.context;
  const renamed = new Map<string, string>();
  const idTree = PDFArray.withContext(ctx);

  structureElements(ctx)
    .filter(([, el]) => el.has(ID))
    .forEach(([ref, el], i) => {
      const next = PDFString.of(`e${String(i).padStart(6, '0')}`);
      const old = textOf(el.get(ID));
      if (old) renamed.set(old, next.decodeText());
      el.set(ID, next);
      idTree.push(next);
      idTree.push(ref);
    });

  rewriteTableHeaderLinks(ctx, renamed);
  replaceIdTree(doc, idTree);
}

/** All structure elements, in object order (which is document order). */
function structureElements(ctx: PDFContext): [PDFRef, PDFDict][] {
  const out: [PDFRef, PDFDict][] = [];
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict && obj.get(TYPE) === STRUCT_ELEM) out.push([ref, obj]);
  }
  return out.sort((a, b) => a[0].objectNumber - b[0].objectNumber);
}

/** Table cells point at their header cells by ID: `/A << /Headers [(id) …] >>`. */
function rewriteTableHeaderLinks(ctx: PDFContext, renamed: Map<string, string>) {
  const A = PDFName.of('A');
  const HEADERS = PDFName.of('Headers');
  for (const [, el] of structureElements(ctx)) {
    const attr = el.lookup(A);
    const attrDicts = attr instanceof PDFArray ? attr.asArray().map((x) => ctx.lookup(x)) : [attr];
    for (const dict of attrDicts) {
      const headers = dict instanceof PDFDict ? dict.lookupMaybe(HEADERS, PDFArray) : undefined;
      if (!headers) continue;
      for (let i = 0; i < headers.size(); i++) {
        const next = renamed.get(textOf(headers.get(i)) ?? '');
        if (next) headers.set(i, PDFString.of(next));
      }
    }
  }
}

/** Replaces the structure tree's ID lookup tree with one flat, ordered list. */
function replaceIdTree(doc: PDFDocument, names: PDFArray) {
  const ctx = doc.context;
  const root = doc.catalog.lookupMaybe(PDFName.of('StructTreeRoot'), PDFDict);
  const treeRef = root?.get(PDFName.of('IDTree'));
  const tree = root?.lookupMaybe(PDFName.of('IDTree'), PDFDict);
  if (!tree || !(treeRef instanceof PDFRef)) return;

  // Delete the old child nodes; their contents depended on the old IDs.
  const dropChildren = (node: PDFDict) => {
    const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
    for (let i = 0; i < (kids?.size() ?? 0); i++) {
      const ref = kids!.get(i);
      const kid = ctx.lookup(ref);
      if (kid instanceof PDFDict) dropChildren(kid);
      if (ref instanceof PDFRef) ctx.delete(ref);
    }
  };
  dropChildren(tree);

  for (const key of tree.keys()) tree.delete(key);
  tree.set(PDFName.of('Names'), names);
}

function textOf(o: unknown): string | null {
  return o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : null;
}
