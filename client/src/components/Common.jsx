import { useEffect, useState } from 'react';
import { useTheme } from '../theme.js';

export function Flash({ msg }) {
  if (!msg) return null;
  return <div className={`flash ${msg.type === 'ok' ? 'ok' : 'err'}`}>{msg.text}</div>;
}

export function StatusBadge({ active }) {
  return active ? <span className="badge on">On</span> : <span className="badge off">Off</span>;
}

export function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn sm light"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        });
      }}
    >
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

// Confirm popup
export function Modal({ open, title, children, confirmText = 'Yes', cancelText = 'Cancel', danger, busy, onConfirm, onCancel }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="modal-back" onMouseDown={onCancel}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onMouseDown={(e) => e.stopPropagation()}>
        <h2 id="modal-title">{title}</h2>
        <div className="modal-body">{children}</div>
        <div className="modal-actions">
          <button className="btn light" onClick={onCancel} disabled={busy}>{cancelText}</button>
          <button className={`btn ${danger ? 'red' : ''}`} onClick={onConfirm} disabled={busy} autoFocus>{confirmText}</button>
        </div>
      </div>
    </div>
  );
}

export function ThemeToggle({ className = '' }) {
  const [theme, toggle] = useTheme();
  const dark = theme === 'dark';
  return (
    <button type="button" className={`theme-btn ${className}`} onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
      {dark ? (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  );
}

// Simple SVG bar chart: data = [{ label, value }]
export function BarChart({ data }) {
  const w = 700, h = 180, pad = 26;
  const max = Math.max(1, ...data.map((d) => d.value));
  const bw = (w - pad * 2) / data.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ maxWidth: w }} className="chart">
      {data.map((d, i) => {
        const bh = Math.round(((h - pad * 2) * d.value) / max);
        const x = pad + i * bw + bw * 0.15;
        const y = h - pad - bh;
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw * 0.7} height={bh} rx="4" className="bar" />
            <text x={x + bw * 0.35} y={y - 5} fontSize="11" textAnchor="middle" className="val">{d.value}</text>
            <text x={x + bw * 0.35} y={h - 8} fontSize="11" textAnchor="middle" className="lbl">{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function fmtDate(v) {
  if (!v) return '';
  return new Date(v).toLocaleString();
}
