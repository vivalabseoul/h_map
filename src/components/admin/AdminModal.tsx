'use client';
import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';

interface AdminModalProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Buttons pinned to the bottom of the dialog */
  footer: React.ReactNode;
  width?: number;
}

/**
 * Dialog for admin forms: the list stays where it is, the form scrolls inside the dialog,
 * and the buttons stay in view. Closes with the X button or Esc (not by clicking outside, so a half-filled form is not lost).
 */
export default function AdminModal({ title, onClose, children, footer, width = 760 }: AdminModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-4)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ width: '100%', maxWidth: width, maxHeight: '92vh', display: 'flex', flexDirection: 'column', background: 'var(--color-bg)', borderRadius: 'var(--radius-lg)', boxShadow: '0 20px 50px rgba(0,0,0,0.3)', overflow: 'hidden' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-4) var(--space-5, 20px)', borderBottom: '1px solid var(--color-border)' }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" onClick={onClose} aria-label="닫기" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)', display: 'flex' }}>
            <X size={22} />
          </button>
        </div>
        <div style={{ padding: 'var(--space-5, 20px)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-5, 20px)' }}>
          {children}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)', padding: 'var(--space-3) var(--space-5, 20px)', borderTop: '1px solid var(--color-border)', background: 'var(--color-bg)' }}>
          {footer}
        </div>
      </div>
    </div>
  );
}

/** A titled block of fields inside the dialog. */
export function FormSection({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <div>
        <h4 style={{ margin: 0, fontSize: '0.95rem' }}>{title}</h4>
        {hint && <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** Fields side by side on a wide dialog, stacked on a narrow one. */
export function FieldRow({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 'var(--space-3)' }}>{children}</div>;
}

/** Label above, control below, optional hint under it: the same layout as the other forms on the site. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactElement<{ id?: string }> }) {
  const id = useId();
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      {React.cloneElement(children, { id })}
      {hint && <small style={{ color: 'var(--color-text-muted)', lineHeight: 1.4 }}>{hint}</small>}
    </div>
  );
}
