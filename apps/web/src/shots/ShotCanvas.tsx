// The drawing surface: one SVG in original-image coordinates (viewBox = visible area),
// layered bottom to top:
//   original image → live blurs → shared vector layer → click targets → selection / crop handles
import { useMemo } from 'react';
import { TEXT_LINE, TEXT_PAD, annotationSvgElements, strokePx, type Annotation, type BlurAnnotation, type TextAnnotation } from '@shotdocs/shared';
import { HANDLES, bounds, handlePoint, measureText } from './geometry.ts';
import type { ShotEditorState } from './useShotEditor.ts';

const SELECTION_BLUE = '#2C6BD9';
/** Outlines and handles keep a constant screen width at any zoom. */
const FIXED_STROKE = { vectorEffect: 'non-scaling-stroke' as const };

export function ShotCanvas({ ed, imageUrl }: { ed: ShotEditorState; imageUrl: string }) {
  const { edits, img, view, scale, mode, tool, textEdit } = ed;
  const blurs = edits.annotations.filter((a): a is BlurAnnotation => a.type === 'blur');

  // The label being typed is shown by the textarea instead of the vector layer.
  const vectorSvg = useMemo(() => {
    const shown = textEdit ? { ...edits, annotations: edits.annotations.filter((a) => a.id !== textEdit.id) } : edits;
    return annotationSvgElements(shown, img);
  }, [edits, textEdit, img.width, img.height]);

  const cursor = mode === 'annotate' && tool !== 'select' ? (tool === 'text' ? 'tool-text' : 'tool-draw') : '';

  return (
    <div className={`se-canvas ${cursor}`} style={{ width: view.w * scale, height: view.h * scale }}>
      <svg
        ref={ed.svgRef}
        width={view.w * scale}
        height={view.h * scale}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        onPointerDown={ed.onPointerDown}
        onPointerMove={ed.onPointerMove}
        onPointerUp={ed.onPointerUp}
        onPointerCancel={ed.onPointerUp}
        onDoubleClick={ed.onDoubleClick}
      >
        <image href={imageUrl} x={0} y={0} width={img.width} height={img.height} preserveAspectRatio="none" />
        <LiveBlurs blurs={blurs} imageUrl={imageUrl} img={img} />
        <g dangerouslySetInnerHTML={{ __html: vectorSvg }} style={{ pointerEvents: 'none', opacity: mode === 'crop' ? 0.85 : 1 }} />
        {mode === 'annotate' ? (
          <>
            <BlurOutlines blurs={blurs} />
            <ClickTargets ed={ed} />
            {ed.sel && !textEdit && <SelectionFrame a={ed.sel} handleSize={ed.px(9)} margin={ed.px(4)} />}
          </>
        ) : (
          <CropOverlay ed={ed} />
        )}
      </svg>
      {textEdit && <LabelEditor ed={ed} a={edits.annotations.find((a) => a.id === textEdit.id) as TextAnnotation | undefined} />}
    </div>
  );
}

/**
 * The browser's blur preview: the image again, blurred and clipped to each region.
 * (The server bakes the same blur into real pixels for the document and the PDF.)
 */
function LiveBlurs({ blurs, imageUrl, img }: { blurs: BlurAnnotation[]; imageUrl: string; img: { width: number; height: number } }) {
  return (
    <>
      <defs>
        {blurs.map((b) => {
          const pad = b.strength * 3;
          return (
            <g key={b.id}>
              <filter id={`blur-${b.id}`} filterUnits="userSpaceOnUse" x={b.x - pad} y={b.y - pad} width={b.w + pad * 2} height={b.h + pad * 2}>
                <feGaussianBlur stdDeviation={b.strength} edgeMode="duplicate" />
              </filter>
              <clipPath id={`clip-${b.id}`}>
                <rect x={b.x} y={b.y} width={Math.max(0, b.w)} height={Math.max(0, b.h)} />
              </clipPath>
            </g>
          );
        })}
      </defs>
      {blurs.map((b) => (
        <image key={b.id} href={imageUrl} x={0} y={0} width={img.width} height={img.height} preserveAspectRatio="none" filter={`url(#blur-${b.id})`} clipPath={`url(#clip-${b.id})`} />
      ))}
    </>
  );
}

function BlurOutlines({ blurs }: { blurs: BlurAnnotation[] }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      {blurs.map((b) => (
        <rect key={b.id} x={b.x} y={b.y} width={Math.max(0, b.w)} height={Math.max(0, b.h)} fill="none" stroke="#6B675F" strokeDasharray="4 3" {...FIXED_STROKE} />
      ))}
    </g>
  );
}

/** Invisible shapes that make annotations clickable. Arrows get a fat line so they are easy to grab. */
function ClickTargets({ ed }: { ed: ShotEditorState }) {
  return (
    <g style={{ pointerEvents: ed.tool === 'select' ? 'auto' : 'none' }}>
      {ed.edits.annotations.map((a) => {
        if (a.type === 'arrow') {
          const width = Math.max(strokePx(a.stroke, ed.img) * 3, ed.px(14));
          return <line key={a.id} data-id={a.id} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke="transparent" strokeWidth={width} style={{ cursor: 'move' }} />;
        }
        const b = bounds(a);
        return <rect key={a.id} data-id={a.id} x={b.x} y={b.y} width={Math.max(0, b.w)} height={Math.max(0, b.h)} fill="transparent" style={{ cursor: 'move' }} />;
      })}
    </g>
  );
}

/** Arrows show their two end points; boxes show a frame with eight resize handles (labels: frame only). */
function SelectionFrame({ a, handleSize: hs, margin: m }: { a: Annotation; handleSize: number; margin: number }) {
  if (a.type === 'arrow') {
    return (
      <g>
        {([1, 2] as const).map((n) => (
          <circle key={n} data-end={n} cx={n === 1 ? a.x1 : a.x2} cy={n === 1 ? a.y1 : a.y2} r={hs * 0.6} fill="#fff" stroke={SELECTION_BLUE} strokeWidth={1.5} {...FIXED_STROKE} style={{ cursor: 'crosshair' }} />
        ))}
      </g>
    );
  }
  const b = bounds(a);
  return (
    <g>
      <rect x={b.x - m} y={b.y - m} width={b.w + m * 2} height={b.h + m * 2} fill="none" stroke={SELECTION_BLUE} strokeWidth={1} {...FIXED_STROKE} style={{ pointerEvents: 'none' }} />
      {a.type !== 'text' &&
        HANDLES.map((h) => {
          const p = handlePoint(b, h);
          return <rect key={h} data-handle={h} x={p.x - hs / 2} y={p.y - hs / 2} width={hs} height={hs} fill="#fff" stroke={SELECTION_BLUE} strokeWidth={1.5} {...FIXED_STROKE} style={{ cursor: `${h}-resize` }} />;
        })}
    </g>
  );
}

/** Darkens everything outside the crop, with rule-of-thirds lines and eight handles. */
function CropOverlay({ ed }: { ed: ShotEditorState }) {
  const { crop: c, img } = ed;
  const hs = ed.px(9) * 1.3;
  return (
    <g>
      <path d={`M0 0H${img.width}V${img.height}H0Z M${c.x} ${c.y}v${c.h}h${c.w}v${-c.h}Z`} fill="rgba(26,26,26,.55)" fillRule="evenodd" style={{ pointerEvents: 'none' }} />
      <rect x={c.x} y={c.y} width={c.w} height={c.h} fill="transparent" stroke="#fff" strokeWidth={1.5} {...FIXED_STROKE} style={{ cursor: 'move' }} />
      {[1, 2].map((i) => (
        <g key={i} stroke="rgba(255,255,255,.6)" strokeWidth={1} style={{ pointerEvents: 'none' }}>
          <line x1={c.x + (c.w * i) / 3} y1={c.y} x2={c.x + (c.w * i) / 3} y2={c.y + c.h} {...FIXED_STROKE} />
          <line x1={c.x} y1={c.y + (c.h * i) / 3} x2={c.x + c.w} y2={c.y + (c.h * i) / 3} {...FIXED_STROKE} />
        </g>
      ))}
      {HANDLES.map((h) => {
        const p = handlePoint(c, h);
        return <rect key={h} data-handle={h} x={p.x - hs / 2} y={p.y - hs / 2} width={hs} height={hs} fill="#fff" stroke="#1A1A1A" strokeWidth={1} {...FIXED_STROKE} style={{ cursor: `${h}-resize` }} />;
      })}
    </g>
  );
}

/** A textarea placed exactly over the label, at the label's size, while it is being typed. */
function LabelEditor({ ed, a }: { ed: ShotEditorState; a: TextAnnotation | undefined }) {
  if (!a) return null;
  const { view, scale } = ed;
  const pad = a.size * TEXT_PAD;
  return (
    <textarea
      ref={ed.textRef}
      className="text-editor"
      value={a.text}
      placeholder="Type a label"
      aria-label="Label text"
      spellCheck={false}
      style={{
        left: (a.x - view.x) * scale,
        top: (a.y - view.y) * scale,
        fontSize: a.size * scale,
        padding: pad * scale,
        color: a.color === '#FFFFFF' ? '#1A1A1A' : a.color,
        width: (measureText(a.text || 'Type a label', a.size) + pad * 2) * scale + 8,
        height: (a.text.split('\n').length * TEXT_LINE + TEXT_PAD * 2) * a.size * scale,
      }}
      onChange={(e) => ed.setText(a.id, e.target.value)}
      onBlur={() => ed.finishText()}
      onKeyDown={(e) => {
        // Esc or ⌘Enter finishes; plain Enter adds a line.
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          ed.finishText();
        }
        e.stopPropagation();
      }}
    />
  );
}
