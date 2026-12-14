// Buttons that stay pressed: a tool, a formatting mark, a style option, a colour.
// They announce their state with aria-pressed and get the `on` class when pressed.
//   Toggle        the base; styled by its container (toolbars, bubble menus)
//   Chip          a small option button           <button class="chip-btn">
//   Swatch        a colour choice                 <button class="swatch">
//   OptionGroup   a labelled row of options       role="group", named by its visible label
import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx.ts';

type ToggleProps = ButtonHTMLAttributes<HTMLButtonElement> & { pressed: boolean };

export function Toggle({ pressed, className, type = 'button', ...rest }: ToggleProps) {
  return <button type={type} aria-pressed={pressed} className={cx(className, pressed && 'on')} {...rest} />;
}

export function Chip({ className, ...rest }: ToggleProps) {
  return <Toggle className={cx('chip-btn', className)} {...rest} />;
}

export function Swatch({ color, name, pressed, onClick }: { color: string; name: string; pressed: boolean; onClick: () => void }) {
  return <Toggle pressed={pressed} className="swatch" aria-label={name} title={name} style={{ background: color }} onClick={onClick} />;
}

export function OptionGroup({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="group" role="group" aria-labelledby={id}>
      <span id={id} className="lbl">
        {label}
      </span>
      {children}
    </div>
  );
}
