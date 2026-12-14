// Right-hand panel: the annotation list and crop summary, or the exact crop fields while cropping.
import { useId } from 'react';
import type { Annotation, Rect } from '@shotdocs/shared';
import { Button, IconButton, Note, SectionLabel, cx } from '../ui/index.ts';
import { layerLabel } from './annotations.ts';
import type { ShotEditorState } from './useShotEditor.ts';

const CROP_FIELDS: { key: keyof Rect; label: string }[] = [
  { key: 'x', label: 'X' },
  { key: 'y', label: 'Y' },
  { key: 'w', label: 'Width' },
  { key: 'h', label: 'Height' },
];

export function SidePanel({ ed }: { ed: ShotEditorState }) {
  return <aside className="se-side">{ed.mode === 'annotate' ? <Layers ed={ed} /> : <CropFields ed={ed} />}</aside>;
}

function Layers({ ed }: { ed: ShotEditorState }) {
  const { annotations, crop } = ed.edits;
  const listId = useId();
  const cropId = useId();
  return (
    <>
      <SectionLabel level={3} id={listId}>
        Annotations
      </SectionLabel>
      {annotations.length === 0 && <Note>Nothing yet. Pick a tool above and draw on the screenshot.</Note>}
      {/* Top-most first, like layers in a design tool. */}
      <ul className="plain-list" aria-labelledby={listId}>
        {[...annotations].reverse().map((a) => (
          <LayerItem key={a.id} a={a} selected={a.id === ed.selected} onSelect={() => ed.selectLayer(a.id)} onDelete={() => ed.remove(a.id)} />
        ))}
      </ul>

      <section className="side-section" aria-labelledby={cropId}>
        <SectionLabel level={3} id={cropId}>
          Crop
        </SectionLabel>
        <Note>{crop ? `${crop.w} × ${crop.h} px from (${crop.x}, ${crop.y})` : 'Showing the full image'}</Note>
        <div style={{ display: 'flex', gap: 6 }}>
          <Button size="small" onClick={ed.enterCrop}>
            Edit crop
          </Button>
          {crop && (
            <Button size="small" variant="ghost" onClick={ed.removeCrop}>
              Reset
            </Button>
          )}
        </div>
      </section>

      <Note boxed className="push-down">
        Saving makes image version {(ed.info?.revCount ?? 0) + 1}. The document points at it, so undo in the document and version history bring back earlier versions.
      </Note>
    </>
  );
}

/** Select and delete are two separate buttons: a button may not contain another. */
function LayerItem({ a, selected, onSelect, onDelete }: { a: Annotation; selected: boolean; onSelect: () => void; onDelete: () => void }) {
  const name = layerLabel(a);
  const isWhite = 'color' in a && a.color === '#FFFFFF';
  return (
    <li className="layer-item">
      <button type="button" className={cx('layer', selected && 'on')} aria-pressed={selected} onClick={onSelect}>
        <span className="sw" aria-hidden="true" style={{ background: a.type === 'blur' ? '#B3AEA4' : a.color, border: isWhite ? '1px solid #D6D0C4' : undefined }} />
        <span className="nm">{name}</span>
      </button>
      <IconButton bare icon="trash" label={`Delete ${name}`} onClick={onDelete} />
    </li>
  );
}

function CropFields({ ed }: { ed: ShotEditorState }) {
  const headingId = useId();
  return (
    <>
      <SectionLabel level={3} id={headingId}>
        Crop area
      </SectionLabel>
      <fieldset className="crop-fields" aria-labelledby={headingId}>
        {CROP_FIELDS.map(({ key, label }) => (
          <label key={key}>
            {label}
            <input type="number" inputMode="numeric" value={ed.crop[key]} min={0} onChange={(e) => ed.setCropField(key, Number(e.target.value) || 0)} />
          </label>
        ))}
      </fieldset>
      <Note boxed>A crop is a window onto the original. You can widen it again or reset it any time later.</Note>
      <Note boxed>In the PDF, pixels outside the crop and under blur are removed, not hidden.</Note>
    </>
  );
}
