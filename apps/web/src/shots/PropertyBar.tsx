// The bar under the header: style options for the current tool or selected annotation,
// or the aspect presets while cropping.
import { BLUR_STRENGTHS, COLORS, type StrokeWidth } from '@shotdocs/shared';
import { Button, Chip, OptionGroup, Swatch } from '../ui/index.ts';
import { ASPECTS, TEXT_SIZES, TOOL_LABEL, textSizePx, type Aspect, type TextSize } from './annotations.ts';
import type { ShotEditorState } from './useShotEditor.ts';

const STROKES: StrokeWidth[] = ['thin', 'medium', 'thick'];
const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

const HINTS = {
  select: 'Click an annotation to select it · Double-click text to edit',
  blur: 'Blurred pixels are removed from the PDF, not just covered',
  text: 'Click on the image to add text · Enter edits the selected label',
  draw: 'Drag to draw · Shift keeps proportions · Backspace deletes',
};

export function PropertyBar({ ed }: { ed: ShotEditorState }) {
  return (
    <div className="se-props" role="group" aria-label={ed.mode === 'crop' ? 'Crop options' : 'Style options'}>
      {ed.mode === 'crop' ? <CropOptions ed={ed} /> : <StyleOptions ed={ed} />}
    </div>
  );
}

function StyleOptions({ ed }: { ed: ShotEditorState }) {
  const { style, applyStyle, sel } = ed;
  /** The type whose options are shown: the selection's, or the current tool's. */
  const kind = sel ? sel.type : ed.tool;
  const isShape = kind === 'rect' || kind === 'ellipse';

  return (
    <>
      <span style={{ fontWeight: 600 }}>{TOOL_LABEL[kind]}</span>

      {kind !== 'blur' && kind !== 'select' && (
        <OptionGroup label="Color">
          {COLORS.map((c) => (
            <Swatch key={c.value} color={c.value} name={c.name} pressed={style.color === c.value} onClick={() => applyStyle({ color: c.value })} />
          ))}
        </OptionGroup>
      )}

      {(isShape || kind === 'arrow') && (
        <OptionGroup label="Stroke">
          {STROKES.map((s) => (
            <Chip key={s} pressed={style.stroke === s} onClick={() => applyStyle({ stroke: s })}>
              {capitalize(s)}
            </Chip>
          ))}
        </OptionGroup>
      )}

      {isShape && (
        <OptionGroup label="Fill">
          <Chip pressed={style.fill === 'none'} onClick={() => applyStyle({ fill: 'none' })}>None</Chip>
          <Chip pressed={style.fill === 'tint'} onClick={() => applyStyle({ fill: 'tint' })}>Tint</Chip>
        </OptionGroup>
      )}

      {kind === 'text' && (
        <>
          <OptionGroup label="Size">
            {(Object.keys(TEXT_SIZES) as TextSize[]).map((k) => (
              <Chip key={k} pressed={sel?.type === 'text' ? sel.size === textSizePx(k, ed.img) : style.textSize === k} onClick={() => applyStyle({ textSize: k })}>
                {k}
              </Chip>
            ))}
          </OptionGroup>
          <OptionGroup label="Label">
            <Chip pressed={style.textBg} onClick={() => applyStyle({ textBg: true })}>Filled</Chip>
            <Chip pressed={!style.textBg} onClick={() => applyStyle({ textBg: false })}>Plain</Chip>
          </OptionGroup>
        </>
      )}

      {kind === 'blur' && (
        <OptionGroup label="Strength">
          {Object.entries(BLUR_STRENGTHS).map(([name, sigma]) => (
            <Chip key={name} pressed={style.blur === sigma} onClick={() => applyStyle({ blur: sigma })}>
              {capitalize(name)}
            </Chip>
          ))}
        </OptionGroup>
      )}

      <span className="hint">{kind === 'select' || kind === 'blur' || kind === 'text' ? HINTS[kind] : HINTS.draw}</span>
    </>
  );
}

function CropOptions({ ed }: { ed: ShotEditorState }) {
  return (
    <>
      <span style={{ fontWeight: 600 }}>Crop</span>
      <OptionGroup label="Aspect">
        {(Object.keys(ASPECTS) as Aspect[]).map((a) => (
          <Chip key={a} pressed={ed.aspect === a} onClick={() => ed.chooseAspect(a)}>
            {a === 'free' ? 'Free' : a}
          </Chip>
        ))}
      </OptionGroup>
      <output style={{ fontFamily: 'Geist Mono, monospace', fontSize: 12 }} aria-label="Crop size">
        {ed.crop.w} × {ed.crop.h} px
      </output>
      <Button size="small" onClick={ed.resetCropDraft} disabled={!ed.cropDraft}>
        Reset to full image
      </Button>
      <span className="hint">Drag the frame or its handles · Enter applies</span>
    </>
  );
}
