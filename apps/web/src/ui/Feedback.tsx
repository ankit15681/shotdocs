// Small pieces of text and status that appear across the app.
//   Banner        a message strip with actions (conflicts, the history preview)
//   Tag           a coloured label: "Current", "Matched", "Image"…
//   Note          a muted line of help text, optionally boxed
//   SectionLabel  the small uppercase heading over a list or panel section
//   EmptyState    the centred message where content would be
//   ProgressBar   determinate when given a value, otherwise an animated "working" bar
import type { ReactNode } from 'react';
import { cx } from './cx.ts';

type BannerProps = {
  tone: 'cream' | 'danger';
  title: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
};

export function Banner({ tone, title, children, actions }: BannerProps) {
  return (
    <div className={cx('banner', tone)} role={tone === 'danger' ? 'alert' : undefined}>
      <div className="grow">
        <strong>{title}</strong>
        {children && <p className="sub">{children}</p>}
      </div>
      {actions}
    </div>
  );
}

export type TagTone = 'ok' | 'warn' | 'text' | 'image' | 'restore';

export function Tag({ tone, children }: { tone: TagTone; children: ReactNode }) {
  return <span className={cx('tag', tone)}>{children}</span>;
}

export function Note({ boxed, error, className, children }: { boxed?: boolean; error?: boolean; className?: string; children: ReactNode }) {
  return (
    <p className={cx('side-note', boxed && 'box', error && 'error', className)} role={error ? 'alert' : undefined}>
      {children}
    </p>
  );
}

/** Heading level follows the page outline: 2 in the sidebar, 3 inside a dialog that has an h2. */
export function SectionLabel({ level = 2, id, children }: { level?: 2 | 3; id?: string; children: ReactNode }) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <Heading id={id} className="nav-label">
      {children}
    </Heading>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="empty-state">{children}</p>;
}

export function ProgressBar({ value, label }: { value?: number; label: string }) {
  const percent = value == null ? undefined : Math.round(Math.max(0.04, value) * 100);
  return (
    <div className={cx('bar', value == null && 'indeterminate')} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div style={{ width: `${percent ?? 30}%` }} />
    </div>
  );
}
