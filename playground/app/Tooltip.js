import { useEffect } from 'react';

// One shared bubble for every icon: it glides between targets, resizes smoothly, and rolls its words like an odometer.
export default function Tooltip() {
  useEffect(() => {
    const host = document.querySelector('.workspace') || document.body;
    const bubble = document.createElement('div');
    bubble.className = 'tip';
    bubble.setAttribute('role', 'tooltip');
    bubble.innerHTML = '<div class="tip-text"></div>';
    host.appendChild(bubble);
    const text = bubble.firstChild;
    let shown = '', target = null, timer = null, visible = false;
    const measure = document.createElement('span');
    measure.className = 'tip-measure';
    bubble.appendChild(measure);

    function write(next) {
      const prev = shown;
      shown = next;
      measure.textContent = next;
      bubble.style.setProperty('--w', (Math.ceil(measure.offsetWidth) + 4) + 'px');
      text.textContent = next;
      if (prev && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        text.classList.remove('swap'); void text.offsetWidth; text.classList.add('swap');
      }
    }
    function place(el) {
      if (!el.isConnected) return;
      const r = el.getBoundingClientRect();
      const w = parseFloat(bubble.style.getPropertyValue('--w')) + 20 || 80;
      const x = Math.min(Math.max(r.left + r.width / 2 - w / 2, 8), innerWidth - w - 8);
      const below = r.top < 44;
      bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(below ? r.bottom + 8 : r.top - 34)}px)`;
      bubble.style.transformOrigin = `${Math.round(r.left + r.width / 2 - x)}px ${below ? '0' : '100%'}`;
    }
    function labelOf(el) {
      if (el.hasAttribute('title')) { el.dataset.tip = el.getAttribute('title'); el.removeAttribute('title'); }
      let tip = el.dataset.tip;
      if (!tip && el.matches('button, [role=button]') && el.getAttribute('aria-label') && !el.textContent.trim()) tip = el.getAttribute('aria-label');
      return tip && tip.trim() ? tip.trim() : '';
    }
    function show(el) {
      const tip = labelOf(el);
      if (!tip) { hide(); return; }
      target = el;
      clearTimeout(timer);
      const go = () => {
        if (target !== el) return;
        write(tip);
        place(el);
        if (!visible) { bubble.classList.add('on'); visible = true; }
      };
      if (visible) go(); else timer = setTimeout(go, 380);
    }
    function hide() {
      clearTimeout(timer);
      target = null;
      timer = setTimeout(() => { bubble.classList.remove('on'); visible = false; shown = ''; }, 90);
    }
    // Resolve the tooltip-owning element for a node, or null when the node has no tooltip.
    function tipOwner(node) {
      const el = node instanceof Element ? node.closest('[title],[data-tip],button[aria-label],[role=button][aria-label]') : null;
      if (!el || el.closest('.tip, .select-menu')) return null;
      if (el.disabled && !el.dataset.tip) return null;
      return labelOf(el) ? el : null;
    }
    const over = (e) => {
      const el = tipOwner(e.target);
      if (!el) { hide(); return; }
      if (el === target) return;
      show(el);
    };
    // Moving between tooltip controls swaps the bubble; leaving them closes it.
    const out = (e) => { if (!tipOwner(e.relatedTarget)) hide(); };
    const focus = (e) => { if (e.target.matches?.(':focus-visible')) show(e.target); };
    const away = () => hide();
    // The hovered control can be replaced while open (for example after creating a draft).
    // pointerout never fires for a removed node, so watch the tree and drop the bubble.
    const observer = new MutationObserver(() => {
      if (target && !target.isConnected) hide();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerout', out);
    document.addEventListener('focusin', focus);
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('scroll', away, true);
    document.addEventListener('keydown', away, true);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerout', out);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('scroll', away, true);
      document.removeEventListener('keydown', away, true);
      bubble.remove();
    };
  }, []);
  return null;
}
