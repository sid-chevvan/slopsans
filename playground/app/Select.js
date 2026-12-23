import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from './Icons';

// A branded dropdown that replaces the browser's default <select> list.
export default function Select({ label, value, options, onChange, placeholder, disabled, className = '' }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [box, setBox] = useState(null);
  const trigger = useRef(null);
  const list = useRef(null);
  const id = useId();
  const current = options.find((o) => String(o.value) === String(value));

  function show() {
    if (disabled) return;
    setActive(Math.max(0, options.findIndex((o) => String(o.value) === String(value))));
    setOpen(true);
  }
  function choose(option) {
    if (option.disabled) return;
    setOpen(false);
    onChange(option.value);
    trigger.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (!open) return;
    const r = trigger.current.getBoundingClientRect();
    const below = innerHeight - r.bottom, height = Math.min(options.length * 38 + 12, 320);
    setBox({ left: Math.min(r.left, innerWidth - 220), minWidth: Math.max(r.width, 160),
      ...(below < height + 12 && r.top > below ? { bottom: innerHeight - r.top + 6, origin: 'bottom left' } : { top: r.bottom + 6, origin: 'top left' }) });
  }, [open, options.length]);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!trigger.current?.contains(e.target) && !list.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('resize', () => setOpen(false), { once: true });
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  useEffect(() => {
    if (open) list.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active, box]);

  function key(e) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    const step = (d) => { let n = active; do n = (n + d + options.length) % options.length; while (options[n].disabled); setActive(n); };
    if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(options[active]); }
    else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.stopPropagation(); setOpen(false); }
  }
  const keep = (e) => e.preventDefault();
  const host = typeof document !== 'undefined' && (document.querySelector('.workspace') || document.body);
  return (
    <>
      <button type="button" ref={trigger} className={'select ' + className} role="combobox" aria-label={label}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} disabled={disabled}
        data-placeholder={!current || undefined} onMouseDown={keep} onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}>
        <span>{current?.label ?? placeholder ?? ''}</span><ChevronDown />
      </button>
      {open && box && host && createPortal(
        <div className="select-menu" id={id} role="listbox" aria-label={label} ref={list} onMouseDown={keep}
          style={{ left: box.left, top: box.top, bottom: box.bottom, minWidth: box.minWidth, transformOrigin: box.origin }}>
          {options.map((o, i) => (
            <button type="button" key={o.value} role="option" aria-selected={String(o.value) === String(value)}
              data-active={i === active} disabled={o.disabled} onMouseEnter={() => setActive(i)} onClick={() => choose(o)}>
              <span>{o.label}</span>{String(o.value) === String(value) && <Check />}
            </button>
          ))}
        </div>, host)}
    </>
  );
}
