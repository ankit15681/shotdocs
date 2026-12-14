// Buttons. Every button in the app is one of these, so they look and behave the same:
//   Button       text (with an optional icon)       <button class="btn">
//   ButtonLink   a link that looks like a Button    <a class="btn">   (navigation and downloads)
//   IconButton   icon only; `label` is required     <button class="icon-btn" aria-label>
import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from '../lib/icons.tsx';
import { cx } from './cx.ts';

type Look = {
  /** default: white with a border · primary: olive · dark: ink · ghost: no border or fill */
  variant?: 'default' | 'primary' | 'dark' | 'ghost';
  size?: 'medium' | 'small';
  icon?: IconName;
};

const buttonClass = ({ variant = 'default', size = 'medium' }: Look, extra?: string) =>
  cx('btn', variant !== 'default' && variant, size === 'small' && 'small', extra);

export function Button({ variant, size, icon, className, children, type = 'button', ...rest }: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={buttonClass({ variant, size }, className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, icon, className, children, ...rest }: Look & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={buttonClass({ variant, size }, className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </a>
  );
}

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: IconName;
  /** What the button does. Read by screen readers and shown as a tooltip. */
  label: string;
  /** bare: no border or background, for use inside lists and panels. */
  bare?: boolean;
  size?: 'medium' | 'small';
};

export function IconButton({ icon, label, bare, size = 'medium', className, title, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={title ?? label} className={cx('icon-btn', bare && 'bare', size === 'small' && 'small', className)} {...rest}>
      <Icon name={icon} size={bare || size === 'small' ? 14 : 16} />
    </button>
  );
}
