// All state and actions of the screenshot editor. The components in this folder only
// display what this hook returns and call its actions.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { viewRect, type ImageEdits, type ImageRevisionInfo, type Rect, type TextAnnotation } from '@shotdocs/shared';
import { api, imageMeta } from '../lib/api.ts';
import { errorMessage } from '../lib/format.ts';
import { clampRect, contains, fitRatio, measureText, type Handle, type Pt } from './geometry.ts';
import {
  ASPECTS,
  DEFAULT_STYLE,
  addAnnotation,
  createAnnotation,
  defaultSize,
  isTiny,
  moveBy,
  removeAnnotation,
  sameEdits,
  stylePatch,
  styleOf,
  tidy,
  updateAnnotation,
  type Aspect,
  type Style,
  type Tool,
} from './annotations.ts';
import { annotationDragTo, cropDragTo, isCropDrag, type Drag } from './drag.ts';
import { useEditHistory } from './useEditHistory.ts';

export type Mode = 'annotate' | 'crop';

/** A drag shorter than this many screen pixels counts as a click. */
const CLICK_SLOP = 6;
/** Room kept around the image when it is fitted to the window. */
const STAGE_MARGIN = 56;

type Props = { imageId: string; rev: number; onClose: () => void; onSaved: (src: string) => void };

export function useShotEditor({ imageId, rev, onClose, onSaved }: Props) {
  const history = useEditHistory();
  const { edits } = history;
  const [info, setInfo] = useState<ImageRevisionInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loaded = useRef<ImageEdits | null>(null);

  const [tool, setTool] = useState<Tool>('select');
  const [style, setStyle] = useState<Style>(DEFAULT_STYLE);
  const [selected, setSelected] = useState<string | null>(null);
  const [textEdit, setTextEdit] = useState<{ id: string; before: ImageEdits } | null>(null);
  const [mode, setMode] = useState<Mode>('annotate');
  const [cropDraft, setCropDraft] = useState<Rect | null>(null);
  const [aspect, setAspect] = useState<Aspect>('free');
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [stage, setStage] = useState({ w: 800, h: 600 });
  const [saving, setSaving] = useState(false);

  const drag = useRef<Drag | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  // ---- Loading ----------------------------------------------------------------------

  useEffect(() => {
    imageMeta(imageId, rev)
      .then((m) => {
        setInfo(m);
        history.reset(m.edits);
        loaded.current = m.edits;
      })
      .catch((e) => setLoadError(errorMessage(e)));
  }, [imageId, rev]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, [info]);

  // ---- Derived values ----------------------------------------------------------------

  const img = { width: info?.image.width ?? 1, height: info?.image.height ?? 1 };
  const { width: W, height: H } = img;
  const fullImage: Rect = { x: 0, y: 0, w: W, h: H };
  /** The part of the image on screen: all of it while cropping, otherwise the crop. */
  const view: Rect = mode === 'crop' ? fullImage : viewRect(edits, img);
  const fit = Math.min((stage.w - STAGE_MARGIN) / view.w, (stage.h - STAGE_MARGIN) / view.h, 1);
  /** Screen pixels per image pixel. */
  const scale = zoom === 'fit' ? Math.max(0.02, fit) : zoom;
  /** Converts a size in screen pixels to image pixels. */
  const px = (screenPx: number) => screenPx / scale;
  const crop = cropDraft ?? fullImage;
  const sel = edits.annotations.find((a) => a.id === selected) ?? null;
  const dirty = !!loaded.current && !sameEdits(edits, loaded.current);

  // The property bar shows the selected annotation's own values.
  useEffect(() => {
    if (sel) setStyle((s) => ({ ...s, ...styleOf(sel) }));
  }, [selected]);

  // ---- Text labels -------------------------------------------------------------------

  const startTextEdit = (id: string, before: ImageEdits) => {
    setSelected(id);
    setTextEdit({ id, before });
    requestAnimationFrame(() => {
      textRef.current?.focus();
      textRef.current?.select();
    });
  };

  const setText = (id: string, text: string) => history.preview((cur) => updateAnnotation(cur, id, { text }));

  /** Ends text editing: an empty label is removed, otherwise its width is measured. Returns the resulting edits. */
  const finishText = (): ImageEdits => {
    if (!textEdit) return edits;
    const a = edits.annotations.find((x) => x.id === textEdit.id) as TextAnnotation | undefined;
    const next = a?.text.trim() ? updateAnnotation(edits, a.id, { w: Math.round(measureText(a.text, a.size)) }) : removeAnnotation(edits, textEdit.id);
    if (!a?.text.trim()) setSelected(null);
    history.commit(next, textEdit.before);
    setTextEdit(null);
    return next;
  };

  // ---- Changing annotations ------------------------------------------------------------

  const remove = (id: string) => {
    history.commit(removeAnnotation(edits, id));
    if (selected === id) setSelected(null);
  };

  const nudge = (dx: number, dy: number) => sel && history.commit(updateAnnotation(edits, sel.id, moveBy(sel, dx, dy)));

  /** Changes the drawing style, and the selected annotation with it. */
  const applyStyle = (change: Partial<Style>) => {
    setStyle((s) => ({ ...s, ...change }));
    if (!sel) return;
    const patch = stylePatch(sel, change, img);
    if (Object.keys(patch).length) history.commit(updateAnnotation(edits, sel.id, patch));
  };

  const selectLayer = (id: string) => {
    setSelected(id);
    setTool('select');
  };

  const undo = () => {
    setTextEdit(null);
    history.undo();
  };
  const redo = () => {
    setTextEdit(null);
    history.redo();
  };

  // ---- Crop mode ------------------------------------------------------------------------

  const enterCrop = () => {
    if (textEdit) finishText();
    setCropDraft(edits.crop);
    setSelected(null);
    setMode('crop');
    setZoom('fit');
  };

  const leaveCrop = () => {
    setMode('annotate');
    setZoom('fit');
  };

  const applyCrop = () => {
    const isWholeImage = !cropDraft || (cropDraft.x === 0 && cropDraft.y === 0 && cropDraft.w >= W && cropDraft.h >= H);
    history.commit({ ...edits, crop: isWholeImage ? null : clampRect(cropDraft, W, H) });
    leaveCrop();
  };

  const chooseAspect = (a: Aspect) => {
    setAspect(a);
    const ratio = ASPECTS[a];
    if (ratio) setCropDraft(fitRatio(crop, ratio, W, H));
  };

  const setCropField = (field: keyof Rect, value: number) => setCropDraft(clampRect({ ...crop, [field]: value }, W, H));

  const resetCropDraft = () => setCropDraft(null);

  const removeCrop = () => history.commit({ ...edits, crop: null });

  // ---- Pointer on the canvas --------------------------------------------------------------

  /** Screen position → image pixels, through the SVG's own transform. */
  const toImage = (e: { clientX: number; clientY: number }): Pt => {
    const svg = svgRef.current!;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || !info) return;
    if (textEdit) return void finishText();
    e.currentTarget.setPointerCapture(e.pointerId);

    // What was hit: an annotation (data-id), a resize handle (data-handle) or an arrow end (data-end).
    const p = toImage(e);
    const target = e.target as Element;
    const hitId = target.closest('[data-id]')?.getAttribute('data-id') ?? null;
    const handle = target.getAttribute('data-handle') as Handle | null;
    const end = target.getAttribute('data-end');

    if (mode === 'crop') {
      if (handle) drag.current = { kind: 'crop-resize', handle, orig: crop };
      else if (contains(crop, p)) drag.current = { kind: 'crop-move', start: p, orig: crop };
      else drag.current = { kind: 'crop-new', start: p };
      return;
    }

    if (tool === 'select') {
      if (end && selected) {
        drag.current = { kind: 'arrow-end', id: selected, end: end === '1' ? 1 : 2, before: edits };
      } else if (handle && sel && sel.type !== 'arrow' && sel.type !== 'text') {
        drag.current = { kind: 'resize', id: sel.id, handle, orig: { ...sel }, before: edits };
      } else if (hitId) {
        setSelected(hitId);
        const orig = edits.annotations.find((a) => a.id === hitId)!;
        drag.current = { kind: 'move', id: hitId, start: p, orig: { ...orig }, before: edits };
      } else {
        setSelected(null);
      }
      return;
    }

    // A drawing tool: add the annotation now and size it while dragging. Text opens the label editor instead.
    const a = createAnnotation(tool, p, style, img);
    history.preview(addAnnotation(edits, a));
    if (tool === 'text') {
      startTextEdit(a.id, edits);
      setTool('select');
      return;
    }
    setSelected(a.id);
    drag.current = { kind: 'create', tool, id: a.id, start: p, before: edits };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const p = toImage(e);
    if (isCropDrag(d)) {
      const next = cropDragTo(d, p, { ratio: ASPECTS[aspect], W, H, minPx: px(CLICK_SLOP) });
      if (next) setCropDraft(next);
    } else {
      const patch = annotationDragTo(d, p, e.shiftKey);
      history.preview((cur) => updateAnnotation(cur, d.id, patch));
    }
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || isCropDrag(d)) return;
    // One undo step for the whole drag. A click (no drag) with a drawing tool makes a default-sized shape.
    history.commit((cur) => {
      const a = cur.annotations.find((x) => x.id === d.id);
      if (!a) return cur;
      const sized = d.kind === 'create' && isTiny(a, px(CLICK_SLOP)) ? ({ ...a, ...defaultSize(a, view) } as typeof a) : a;
      return updateAnnotation(cur, d.id, tidy(sized, W, H));
    }, d.before);
    if (d.kind === 'create') setTool('select');
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id');
    const a = edits.annotations.find((x) => x.id === id);
    if (a?.type === 'text') startTextEdit(a.id, edits);
  };

  // ---- Zoom ----------------------------------------------------------------------------

  const zoomBy = (factor: number) => setZoom(Math.min(4, Math.max(0.05, scale * factor)));

  // ---- Save and close -------------------------------------------------------------------

  const save = async () => {
    const final = textEdit ? finishText() : edits;
    if (!loaded.current || sameEdits(final, loaded.current)) return onClose();
    setSaving(true);
    try {
      const r = await api.saveImage(imageId, final);
      onSaved(r.src);
    } catch (e) {
      setSaving(false);
      alert(`Could not save the image: ${errorMessage(e)}`);
    }
  };

  const close = () => {
    if (dirty && !confirm('Discard your changes to this image?')) return;
    onClose();
  };

  return {
    // data
    info,
    loadError,
    edits,
    img,
    view,
    scale,
    zoom,
    px,
    crop,
    sel,
    selected,
    tool,
    style,
    mode,
    aspect,
    cropDraft,
    textEdit,
    saving,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    // refs for the canvas
    svgRef,
    stageRef,
    textRef,
    // actions
    setTool,
    setSelected,
    selectLayer,
    applyStyle,
    remove,
    nudge,
    undo,
    redo,
    startTextEdit,
    setText,
    finishText,
    enterCrop,
    leaveCrop,
    applyCrop,
    chooseAspect,
    setCropField,
    resetCropDraft,
    removeCrop,
    zoomBy,
    zoomFit: () => setZoom('fit'),
    zoomActual: () => setZoom(1),
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onDoubleClick,
    save,
    close,
  };
}

export type ShotEditorState = ReturnType<typeof useShotEditor>;
