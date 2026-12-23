import { useEffect, useRef, useState } from 'react';
import { Moon, Sun } from './Icons';

const system = () => matchMedia('(prefers-color-scheme: dark)').matches ? 'Night' : 'Paper';
export function useTheme(preference) {
  const [mode, setMode] = useState('System');
  const [os, setOs] = useState('Paper');
  const [light, setLight] = useState('Paper');
  const [flip, setFlip] = useState(null);
  const clock = useRef([]);
  const theme = mode === 'System' ? os : mode;
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setOs(system());
    sync();
    try {
      const stored = localStorage.getItem('slop.theme');
      if (['Night','Paper','Sage','Mist'].includes(stored)) setMode(stored);
      setLight(localStorage.getItem('slop.light') || 'Paper');
    } catch {}
    query.addEventListener('change', sync);
    return () => {
      query.removeEventListener('change', sync);
      clock.current.forEach(clearTimeout);
    };
  }, []);
  useEffect(() => {
    document.documentElement.style.colorScheme = theme === 'Night' ? 'dark' : 'light';
  }, [theme]);

  function choose(next) {
    const target = next === 'System' ? os : next;
    clock.current.forEach(clearTimeout);
    preference('theme',next);
    if (target !== 'Night') {
      setLight(target);
      preference('light',target);
    }
    if (flip || theme === target || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMode(next);
      setFlip(null);
      return;
    }
    const size = Math.max(86, innerWidth/12, innerHeight/10);
    const cols = Math.ceil(innerWidth/size), rows = Math.ceil(innerHeight/size);
    const delays = Array.from({length:rows*cols}, (_,i) => {
      const x = 1 - (i%cols)/cols, y = Math.floor(i/cols)/rows;
      return Math.round(155*Math.hypot(x,y));
    });
    setFlip({theme,target,cols,rows,delays});
    // All tiles are opaque at the midpoint. Leave the live editor and selection mounted.
    clock.current = [setTimeout(() => setMode(next), 295), setTimeout(() => setFlip(null), 630)];
  }
  const dark = theme === 'Night';
  const name = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return {
    theme, mode, choose,
    button: <button type="button" aria-label={name} title={name} className="theme-toggle"
      onClick={() => choose(dark ? light : 'Night')}>{dark ? <Sun/> : <Moon/>}</button>,
    tiles: flip && <div className="theme-flip" aria-hidden="true" style={{'--cols':flip.cols,'--rows':flip.rows}}>
      {flip.delays.map((delay,i) => <div key={i} style={{'--delay':delay+'ms'}}>
        <i data-theme={flip.theme}/><i data-theme={flip.target}/>
      </div>)}
    </div>,
  };
}
