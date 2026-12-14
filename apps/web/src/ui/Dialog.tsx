// Modal windows.
//   Modal   the base: a backdrop and a role="dialog" box, named by its heading, closed with Esc
//   Dialog  a standard dialog: title, description, body and a footer of actions
import { useEffect, useId, useRef, type ReactNode } from 'react';

type ModalProps = {
  /** id of the element that names the dialog (usually its heading). */
  labelledBy?: string;
  describedBy?: string;
  /** Called on Esc and on a click on the backdrop. Leave out if the content handles Esc itself. */
  onDismiss?: () => void;
  backdropClassName?: string;
  className?: string;
  children: ReactNode;
};

export function Modal({ labelledBy, describedBy, onDismiss, backdropClassName = 'overlay', className = 'dialog', children }: ModalProps) {
  const box = useRef<HTMLDivElement>(null);

  // Move focus into the dialog so keyboard and screen-reader users start there.
  useEffect(() => {
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
  }, []);

  useEffect(() => {
    if (!onDismiss) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);

  return (
    <div className={backdropClassName} onMouseDown={(e) => onDismiss && e.target === e.currentTarget && onDismiss()}>
      <div ref={box} className={className} role="dialog" aria-modal="true" aria-labelledby={labelledBy} aria-describedby={describedBy} tabIndex={-1}>
        {children}
      </div>
    </div>
  );
}

type DialogProps = {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  /** The action buttons, right-aligned. */
  footer: ReactNode;
  children: ReactNode;
};

export function Dialog({ title, description, onClose, footer, children }: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  return (
    <Modal labelledBy={titleId} describedBy={description ? descriptionId : undefined} onDismiss={onClose}>
      <header className="dialog-head">
        <h2 id={titleId}>{title}</h2>
        {description && <p id={descriptionId}>{description}</p>}
      </header>
      <div className="dialog-body">{children}</div>
      <footer className="dialog-foot">{footer}</footer>
    </Modal>
  );
}
