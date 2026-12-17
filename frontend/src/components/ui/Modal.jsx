import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import styles from './Modal.module.css';

/**
 * Dialog-Overlay. Schließt per Escape oder Klick auf den Hintergrund.
 * padding: 24 | 32 (wie in den Figma-Dialogen)
 * role: "dialog" | "alertdialog" (for confirmations of irreversible actions)
 */
export default function Modal({ open, onClose, labelledBy, role = 'dialog', width = 420, padding = 24, gap = 8, children }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement;
    panelRef.current?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className={styles.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={styles.panel}
        style={{ width, padding, gap }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
