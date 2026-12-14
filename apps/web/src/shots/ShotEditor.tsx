// The screenshot editor, opened over the document. Edits are non-destructive: saving
// stores a new revision of the image's edit list; the original pixels never change.
//
// How it is put together:
//   useShotEditor   all state and actions          ShotCanvas    the drawing surface
//   useEditHistory  undo / redo                    EditorHeader  tools, undo, save
//   useShortcuts    keyboard                       PropertyBar   colours, stroke, crop aspect…
//   drag.ts         what a drag does               SidePanel     layer list, crop fields
//   annotations.ts  creating / changing shapes     geometry.ts   rectangle and handle maths
import { useId } from 'react';
import { plural } from '../lib/format.ts';
import { Button, Chip, IconButton, Modal } from '../ui/index.ts';
import { ShotCanvas } from './ShotCanvas.tsx';
import { EditorHeader } from './EditorHeader.tsx';
import { PropertyBar } from './PropertyBar.tsx';
import { SidePanel } from './SidePanel.tsx';
import { useShotEditor, type ShotEditorState } from './useShotEditor.ts';
import { useShortcuts } from './useShortcuts.ts';

type Props = { imageId: string; rev: number; onClose: () => void; onSaved: (src: string) => void };

export function ShotEditor(props: Props) {
  const ed = useShotEditor(props);
  const titleId = useId();
  useShortcuts(ed);

  if (ed.loadError) {
    return (
      <Modal backdropClassName="se-backdrop" className="se se-error" labelledBy={titleId} onDismiss={props.onClose}>
        <p id={titleId}>Could not open this image: {ed.loadError}</p>
        <Button onClick={props.onClose}>Close</Button>
      </Modal>
    );
  }

  // Esc is handled by useShortcuts (it leaves crop mode or deselects before closing), so no onDismiss here.
  return (
    <Modal backdropClassName="se-backdrop" className="se" labelledBy={titleId}>
      <EditorHeader ed={ed} titleId={titleId} />
      <PropertyBar ed={ed} />
      <div className="se-body">
        <div className="se-stage-wrap">
          <div className="se-stage" ref={ed.stageRef}>
            {ed.info ? <ShotCanvas ed={ed} imageUrl={`/api/images/${props.imageId}/original`} /> : <p className="se-loading">Loading image…</p>}
          </div>
          <ZoomBar ed={ed} />
        </div>
        <SidePanel ed={ed} />
      </div>
    </Modal>
  );
}

function ZoomBar({ ed }: { ed: ShotEditorState }) {
  return (
    <footer className="se-foot">
      <IconButton size="small" icon="minus" label="Zoom out" onClick={() => ed.zoomBy(1 / 1.25)} />
      <output className="zoom" aria-label="Zoom">
        {Math.round(ed.scale * 100)}%
      </output>
      <IconButton size="small" icon="plus" label="Zoom in" onClick={() => ed.zoomBy(1.25)} />
      <Chip pressed={ed.zoom === 'fit'} onClick={ed.zoomFit}>
        Fit
      </Chip>
      <Chip pressed={ed.zoom === 1} onClick={ed.zoomActual}>
        100%
      </Chip>
      <span className="info">{plural(ed.edits.annotations.length, 'annotation')} · coordinates stored in original pixels</span>
    </footer>
  );
}
