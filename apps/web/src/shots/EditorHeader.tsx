// Top bar of the screenshot editor: file name (the dialog's heading), tools or the crop
// switch, undo/redo, save.
import { Icon } from '../lib/icons.tsx';
import { Button, IconButton, Toggle } from '../ui/index.ts';
import { TOOL_LABEL, type Tool } from './annotations.ts';
import type { ShotEditorState } from './useShotEditor.ts';

const DRAWING_TOOLS: Tool[] = ['select', 'rect', 'ellipse', 'arrow', 'text'];

const shortcut = (t: Tool) => (t === 'ellipse' ? 'O' : t === 'select' ? 'V' : t[0].toUpperCase());

export function EditorHeader({ ed, titleId }: { ed: ShotEditorState; titleId: string }) {
  const image = ed.info?.image;
  return (
    <header className="se-head">
      <div className="se-title">
        <h2 id={titleId}>{image?.name ?? 'Image'}</h2>
        <span>{image ? `Original ${image.width} × ${image.height} is never changed` : 'Loading…'}</span>
      </div>

      {ed.mode === 'annotate' ? (
        <div className="toolbar" role="toolbar" aria-label="Tools">
          {DRAWING_TOOLS.map((t) => (
            <ToolButton key={t} ed={ed} tool={t} />
          ))}
          <span className="sep" aria-hidden="true" />
          <ToolButton ed={ed} tool="blur" />
          <button type="button" aria-label="Crop (C)" title="Crop (C)" onClick={ed.enterCrop}>
            <Icon name="crop" size={18} />
          </button>
        </div>
      ) : (
        <div className="seg" role="group" aria-label="Mode" style={{ margin: '0 auto' }}>
          <Toggle pressed={false} onClick={ed.leaveCrop}>
            Annotate
          </Toggle>
          <Toggle pressed>Crop</Toggle>
        </div>
      )}

      <div className="se-actions">
        {ed.mode === 'annotate' ? (
          <>
            <IconButton icon="undo" label="Undo" title="Undo (⌘Z)" onClick={ed.undo} disabled={!ed.canUndo} />
            <IconButton icon="redo" label="Redo" title="Redo (⇧⌘Z)" onClick={ed.redo} disabled={!ed.canRedo} />
            <Button style={{ marginLeft: 6 }} onClick={ed.close}>
              Cancel
            </Button>
            <Button variant="primary" onClick={ed.save} disabled={ed.saving || !ed.info}>
              {ed.saving ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={ed.leaveCrop}>Cancel</Button>
            <Button variant="primary" onClick={ed.applyCrop}>
              Apply crop
            </Button>
          </>
        )}
      </div>
    </header>
  );
}

function ToolButton({ ed, tool }: { ed: ShotEditorState; tool: Tool }) {
  const label = `${TOOL_LABEL[tool]} (${shortcut(tool)})`;
  return (
    <Toggle pressed={ed.tool === tool} aria-label={label} title={label} onClick={() => ed.setTool(tool)}>
      <Icon name={tool} size={18} />
    </Toggle>
  );
}
