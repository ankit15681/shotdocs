import { useEffect, useState } from 'react';
import { annotationSvgElements, viewRect, type ImageRevisionInfo } from '@shotdocs/shared';
import { imageMeta } from '../lib/api.ts';

export function useImageMeta(id: string, rev: number) {
  const [state, setState] = useState<{ meta?: ImageRevisionInfo; error?: string }>({});
  useEffect(() => {
    let alive = true;
    setState({});
    imageMeta(id, rev)
      .then((meta) => alive && setState({ meta }))
      .catch((e) => alive && setState({ error: e.message ?? 'Could not load image' }));
    return () => {
      alive = false;
    };
  }, [id, rev]);
  return state;
}

/**
 * An edited screenshot as it appears in the document: the server-baked raster
 * (crop + blur applied to real pixels) with the shared vector overlay on top.
 * The PDF uses exactly the same two layers, so positions match.
 */
export function ShotPreview({ id, rev, alt }: { id: string; rev: number; alt?: string }) {
  const { meta, error } = useImageMeta(id, rev);
  if (error) return <div className="shot-error">Image could not be loaded ({error}).</div>;
  if (!meta) return <div className="shot-frame loading" style={{ aspectRatio: '16 / 9' }} />;
  const img = meta.image;
  const v = viewRect(meta.edits, img);
  const vector = annotationSvgElements(meta.edits, img);
  const base = `/api/images/${id}/r/${rev}/base`;
  return (
    <div className="shot-frame" style={{ aspectRatio: `${v.w} / ${v.h}`, width: `min(100%, ${Math.round(v.w / 2)}px)` }}>
      <img
        src={`${base}?w=1600`}
        srcSet={`${base}?w=1000 1000w, ${base}?w=1600 1600w, ${base}?w=2400 2400w`}
        sizes="(max-width: 800px) 100vw, 760px"
        alt={alt ?? ''}
        draggable={false}
        loading="lazy"
        decoding="async"
      />
      {vector && (
        <svg viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} preserveAspectRatio="none" aria-hidden="true" dangerouslySetInnerHTML={{ __html: vector }} />
      )}
    </div>
  );
}

export function describeEdits(meta: ImageRevisionInfo): string[] {
  const out: string[] = [];
  const shapes = meta.edits.annotations.filter((a) => a.type !== 'blur').length;
  const blurs = meta.edits.annotations.length - shapes;
  if (shapes) out.push(`${shapes} annotation${shapes === 1 ? '' : 's'}`);
  if (blurs) out.push(`${blurs} blur${blurs === 1 ? '' : 's'}`);
  if (meta.edits.crop) out.push(`cropped to ${meta.edits.crop.w} × ${meta.edits.crop.h}`);
  return out;
}
