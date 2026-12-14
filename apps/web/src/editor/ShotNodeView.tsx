import { useRef, useState } from 'react';
import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { api } from '../lib/api.ts';
import { Button } from '../ui/index.ts';
import { replaceImageSrc } from './images.ts';
import { parseImageSrc } from '@shotdocs/shared';
import { ShotPreview, describeEdits, useImageMeta } from '../shots/ShotPreview.tsx';
import type { ShotOptions } from './extensions.ts';

function Caption({ id, rev }: { id: string; rev: number }) {
  const { meta } = useImageMeta(id, rev);
  if (!meta) return null;
  const parts = describeEdits(meta);
  return (
    <figcaption className="shot-cap" contentEditable={false}>
      {parts.length ? <span>{parts.join(' · ')}</span> : null}
      {parts.length ? <span aria-hidden="true">·</span> : null}
      <span>
        {meta.image.width} × {meta.image.height} original kept
      </span>
      {meta.rev > 1 ? (
        <>
          <span aria-hidden="true">·</span>
          <span>image version {meta.rev}</span>
        </>
      ) : null}
    </figcaption>
  );
}

/** A link that is not one of our images: a web URL, or a local path that was not supplied on import. */
function ExternalImage({ src, alt, selected, editor, getPos }: { src: string; alt: string; selected: boolean } & Pick<ReactNodeViewProps, 'editor' | 'getPos'>) {
  const [broken, setBroken] = useState(!/^(https?:|data:)/i.test(src));
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const img = await api.uploadImage(file);
      replaceImageSrc(editor, src, getPos(), img.src);
    } finally {
      setBusy(false);
    }
  };
  if (!broken) {
    return (
      <NodeViewWrapper className={`shot ${selected ? 'selected' : ''}`} data-drag-handle>
        <img className="plain-img" src={src} alt={alt} onError={() => setBroken(true)} />
      </NodeViewWrapper>
    );
  }
  return (
    <NodeViewWrapper className={`shot missing ${selected ? 'selected' : ''}`} data-drag-handle>
      <div className="missing-img" contentEditable={false}>
        <div>
          <strong>Image not found</strong>
          <code title={src}>{src}</code>
        </div>
        {editor.isEditable && (
          <>
            <Button disabled={busy} onMouseDown={(e) => e.preventDefault()} onClick={() => input.current?.click()}>
              {busy ? 'Uploading…' : 'Upload image'}
            </Button>
            <input ref={input} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
          </>
        )}
      </div>
    </NodeViewWrapper>
  );
}

export function ShotNodeView({ node, selected, editor, getPos, extension }: ReactNodeViewProps) {
  const src: string = node.attrs.src;
  const ref = parseImageSrc(src);
  const onEdit = (extension.options as ShotOptions).onEdit;
  if (!ref) return <ExternalImage key={src} src={src} alt={node.attrs.alt ?? ''} selected={selected} editor={editor} getPos={getPos} />;
  return (
    <NodeViewWrapper as="figure" className={`shot ${selected ? 'selected' : ''}`} data-drag-handle>
      <div
        onDoubleClick={() => editor.isEditable && onEdit?.({ src, getPos })}
        title={editor.isEditable ? 'Double-click to edit' : undefined}
      >
        <ShotPreview id={ref.id} rev={ref.rev} alt={node.attrs.alt ?? ''} />
      </div>
      {editor.isEditable && onEdit && (
        <div className="shot-tools" contentEditable={false}>
          <Button variant="dark" icon="pencil" onClick={() => onEdit({ src, getPos })} onMouseDown={(e) => e.preventDefault()}>
            Edit image
          </Button>
        </div>
      )}
      <Caption id={ref.id} rev={ref.rev} />
    </NodeViewWrapper>
  );
}
