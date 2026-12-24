'use client';

import { reportProblem } from './Problem';

import { useEffect, useRef, useState } from 'react';

const DB_NAME = 'slop.tex.files';
const STORE = 'files';
export const ALLOWED = /\.(png|jpe?g|gif|webp|svg|pdf|eps|bib|tex|sty|cls|bst|csv|tsv|txt|dat|json|md|lua|py|c|cpp|h|java|r|m|sh|tikz)$/i;
const mb = (n) => (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB';
export const MAX_ASSET_SIZE = 20 * 1024 * 1024;
export const MAX_ASSET_TOTAL = 50 * 1024 * 1024;

let opening;
function database() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('File storage is unavailable.'));
        return;
      }
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        opening = null;
        reject(request.error || new Error('File storage is unavailable.'));
      };
    });
  }
  return opening;
}

function store(mode, action) {
  return database().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    let result;
    if (request) request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('File storage failed.'));
    tx.onabort = () => reject(tx.error || new Error('File storage failed.'));
  }));
}

async function readAssets(docId) {
  const record = await store('readonly', (s) => s.get(docId));
  return Array.isArray(record?.assets) ? record.assets : [];
}

async function writeAssets(docId, assets) {
  if (!assets.length) {
    await store('readwrite', (s) => s.delete(docId));
    return;
  }
  await store('readwrite', (s) => s.put({ docId, assets }, docId));
}

export async function deleteTeXAssets(docId) {
  try {
    await writeAssets(docId, []);
  } catch {
    // A draft can still be deleted when browser file storage is unavailable.
  }
}

export function safeFileName(input, fallback = 'file') {
  const leaf = String(input || '').split(/[\\/]/).pop().trim();
  let name = leaf.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^[.-]+/, '');
  if (!name) name = fallback;
  const dot = name.lastIndexOf('.');
  let stem = dot > 0 ? name.slice(0, dot) : name;
  let ext = dot > 0 ? name.slice(dot).toLowerCase() : '';
  if (stem.length > 64) stem = stem.slice(0, 64);
  stem = stem.replace(/[.-]+$/, '') || fallback;
  if (ext === '.') ext = '';
  if (ext.length > 20) ext = '';
  return stem + ext;
}

function availableName(input, taken) {
  const base = safeFileName(input);
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : '';
  let candidate = base;
  if (candidate.toLowerCase() === 'main.tex') candidate = stem + '-file' + ext;
  let index = 2;
  while (taken.has(candidate.toLowerCase())) {
    candidate = stem + '-' + index + ext;
    index += 1;
  }
  return candidate;
}

export function formatAssetSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1) + ' MB';
}

export function useTeXAssets(docId, enabled) {
  const [assets, setAssets] = useState([]);
  const [loaded, setLoaded] = useState(!enabled);
  const [error, setError] = useState('');
  const assetsRef = useRef([]);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    assetsRef.current = [];
    setAssets([]);
    setError('');
    if (!enabled || !docId) {
      setLoaded(true);
      return;
    }
    setLoaded(false);
    readAssets(docId).then((list) => {
      if (cancelled) return;
      assetsRef.current = list;
      setAssets(list);
      setLoaded(true);
    }).catch(() => {
      if (cancelled) return;
      setError('Couldn’t load this draft’s files.');
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, [docId, enabled]);

  async function commit(next) {
    assetsRef.current = next;
    setAssets(next);
    try {
      await writeAssets(docId, next);
    } catch {
      if (alive.current) { setError('Couldn’t store files.'); reportProblem({ title: 'Your files couldn’t be saved', message: 'This browser refused to store the added files (its storage may be full or blocked). They will disappear when you close the app.', hint: 'Use Export ▸ LaTeX project (.zip) to keep a copy.' }); }
    }
  }

  async function addFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setError('');
    const current = assetsRef.current;
    const taken = new Set(current.map((asset) => asset.name.toLowerCase()));
    let total = current.reduce((sum, asset) => sum + asset.size, 0);
    const added = [];
    const problems = [];
    let unsupported = false;
    for (const file of files) {
      if (!ALLOWED.test(file.name || '')) {
        const ext = /\.([^.]+)$/.exec(file.name || '')?.[1];
        problems.push(`“${file.name}” can’t be added${ext ? ` — .${ext} files aren’t something LaTeX can use` : ' — it has no file type'}.`);
        unsupported = true;
        continue;
      }
      if (file.size > MAX_ASSET_SIZE) {
        problems.push(`“${file.name}” is ${mb(file.size)}, over the ${mb(MAX_ASSET_SIZE)} limit for one file. Try compressing the image or splitting the file.`);
        continue;
      }
      if (total + file.size > MAX_ASSET_TOTAL) {
        problems.push(`Adding “${file.name}” would take this draft over its ${mb(MAX_ASSET_TOTAL)} total. Remove a file you no longer need first.`);
        continue;
      }
      try {
        const name = availableName(file.name || 'file', taken);
        taken.add(name.toLowerCase());
        const bytes = new Uint8Array(await file.arrayBuffer());
        added.push({
          name,
          type: file.type || 'application/octet-stream',
          size: bytes.length,
          bytes,
        });
        total += bytes.length;
      } catch {
        problems.push(`Slop Sans couldn’t read “${file.name}”. It may be open in another program or no longer exist.`);
      }
    }
    if (added.length) await commit([...current, ...added]);
    if (problems.length) {
      setError(problems.join(' '));
      reportProblem({
        title: problems.length === 1 ? 'That file couldn’t be added' : `${problems.length} files couldn’t be added`,
        message: problems.length === 1 ? problems[0] : 'These were skipped:',
        items: problems.length === 1 ? undefined : problems,
        hint: unsupported ? 'You can add images (PNG, JPG, PDF), .bib bibliographies, .tex, .sty, .cls and .bst files, and plain data files such as .csv or .txt.' : undefined,
      });
    }
  }

  async function removeAsset(name) {
    setError('');
    const next = assetsRef.current.filter((asset) => asset.name !== name);
    await commit(next);
  }

  return { assets, loaded, error, addFiles, removeAsset };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// A small store-only ZIP writer so LaTeX projects need no dependency.
export function latexProjectZip(source, assets = []) {
  const encoder = new TextEncoder();
  const now = new Date();
  const time = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
  const date = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
  const entries = [
    { name: 'main.tex', bytes: encoder.encode(source) },
    ...assets.map((asset) => ({ name: asset.name, bytes: asset.bytes instanceof Uint8Array ? asset.bytes : new Uint8Array(asset.bytes) })),
  ];
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const data = entry.bytes;
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    chunks.push(local, data);
    const folder = new Uint8Array(46 + name.length);
    const cv = new DataView(folder.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    folder.set(name, 46);
    central.push(folder);
    offset += local.length + data.length;
  }
  const centralSize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end], { type: 'application/zip' });
}
