import { useEffect, useRef, useState } from 'react';
import { FolderOpen, FolderPlus, X } from './Icons';
import { generateText } from '@tiptap/core';
import { MarkdownManager } from '@tiptap/markdown';

const desktop = () => !!window.slopDesktop;
const requests = new Map();
let counter = 0;
function native(op, data = {}) {
  return new Promise((resolve, reject) => {
    const request = ++counter;
    requests.set(request, { resolve, reject });
    window.chrome.webview.postMessage({ op, request, ...data });
  });
}

const fileFormat = (name) => /\.(tex|latex|ltx)$/i.test(name) ? 'tex' :
  /\.(md|markdown)$/i.test(name) ? 'md' : /\.slop$/i.test(name) ? 'slop' : 'txt';

// Browser preview uses only handles explicitly picked in the browser.
let db;
async function handles() {
  if (!db) db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('slop.files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('handles');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return db;
}
async function record(id, value) {
  const storage = await handles();
  return new Promise((resolve, reject) => {
    const tx = storage.transaction('handles', value ? 'readwrite' : 'readonly');
    const store = tx.objectStore('handles');
    const request = value ? store.put(value, id) : id ? store.get(id) : store.getAll();
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
async function writable(handle) {
  const opts = {mode: 'readwrite'};
  if (await handle.queryPermission(opts) !== 'granted' && await handle.requestPermission(opts) !== 'granted') {
    throw new Error('Grant write access to this file or choose Save a copy.');
  }
}
async function browser(op, data) {
  if (op === 'status') {
    const rows = await record();
    const home = rows.find((r) => r.id === 'home');
    return { home: home?.handle.name, files: rows.filter((r) => r.id !== 'home').map((r) => r.info) };
  }
  if (op === 'folder' || op === 'default') {
    let handle = await window.showDirectoryPicker({mode:'readwrite',startIn:'documents'});
    if (op === 'default') handle = await handle.getDirectoryHandle('SlopSans',{create:true});
    await record('home',{id:'home',handle});
    return handle.name;
  }
  if (op === 'open') {
    const [handle] = await window.showOpenFilePicker({types:[{description:'Writing files',accept:{
      'text/plain':['.md','.markdown','.tex','.ltx','.latex','.txt'],
    }}],excludeAcceptAllOption:true});
    await writable(handle);
    const file = await handle.getFile();
    if (file.size > 9000000) throw new Error('Choose a file smaller than 9 MB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const contents = new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    let id = crypto.randomUUID();
    for (const entry of await record()) {
      if (entry.id !== 'home' && await handle.isSameEntry(entry.handle)) { id=entry.id; break; }
    }
    const info = { id, name:file.name, path:file.name, format:fileFormat(file.name) };
    await record(id,{id,handle,info,modified:file.lastModified,size:file.size,
      crlf:contents.includes('\r\n'),bom:bytes[0]===239 && bytes[1]===187 && bytes[2]===191});
    return { file:info, contents };
  }
  const id=data.key;
  let entry=await record(id);
  if (!entry) {
    const directory=(await record('home')).handle;
    await writable(directory);
    const stem=(data.title || 'Untitled').replace(/[\\/:*?"<>|]/g,'_').slice(0,75);
    let name=stem+'.'+data.fileType;
    for (let i=2; ;i++) {
      try { await directory.getFileHandle(name); name=stem+' '+i+'.'+data.fileType; }
      catch(err){ if(err.name==='NotFoundError') break; throw err; }
    }
    const handle=await directory.getFileHandle(name,{create:true});
    entry={id,handle,info:{id,name,path:name,format:data.fileType},size:0};
  }
  await writable(entry.handle);
  const before=await entry.handle.getFile();
  if (before.size!==entry.size || (entry.modified && before.lastModified!==entry.modified)) {
    throw new Error('File changed outside Slop Sans. Save a copy or reopen it.');
  }
  const stream=await entry.handle.createWritable();
  const text=entry.crlf ? data.contents.replace(/\r?\n/g,'\r\n') : data.contents;
  await stream.write((entry.bom ? '\ufeff' : '')+text);
  await stream.close();
  const after=await entry.handle.getFile();
  await record(id,{...entry,modified:after.lastModified,size:after.size});
  return entry.info;
}
function request(op, data) {
  return desktop() ? native(op,data) : browser(op,data);
}

export function useFiles(extensions) {
  const [home,setHome] = useState('');
  const [suggested,setSuggested] = useState('');
  const [chooser,setChooser] = useState(false);
  const [available,setAvailable] = useState(false);
  const [warning,setWarning] = useState('');
  const [,setRevision] = useState(0);
  const entries = useRef(new Map());
  const waiting = useRef(new Map());
  const running = useRef(new Set());
  const failures = useRef(new Map());
  const baselines = useRef(new Map());
  const activeHome = useRef('');
  const refresh = () => {
    window.slopPending = !!(running.current.size || waiting.current.size);
    window.slopWriteError = failures.current.size>0;
    setRevision((n) => n+1);
  };
  const details = (id) => ({
    ...entries.current.get(id), pending: waiting.current.has(id) || running.current.has(id),
    error: failures.current.get(id),
  });

  async function flush(id) {
    if (running.current.has(id) || !waiting.current.has(id)) return;
    const {doc,timer} = waiting.current.get(id);
    clearTimeout(timer);
    waiting.current.delete(id);
    running.current.add(id);
    refresh();
    try {
      const fileType=entries.current.get(id)?.format || (doc.tex?'tex':'md');
      let contents;
      if (fileType==='slop') {
        const {id:unused,saved,unsaved,...fields}=doc;
        contents=JSON.stringify({version:1,...fields},null,2);
      } else if (fileType==='tex') {
        contents=doc.content.content[0]?.content?.map((n)=>n.text).join('') || '';
      } else if (fileType==='md') {
        contents=new MarkdownManager({extensions}).serialize(doc.content);
      } else contents=generateText(doc.content,extensions);
      const original = baselines.current.get(id);
      if (original && original.format === fileType && original.snapshot === JSON.stringify(doc.content)) {
        // Preserve byte-for-byte input when the editor only changed page metadata.
        contents = original.source;
      }
      const info=await request('write',{ key:id,title:doc.title.trim(),fileType,contents });
      entries.current.set(id,info);
      if (fileType!=='slop') baselines.current.set(id, {format:fileType,snapshot:JSON.stringify(doc.content),source:contents});
      failures.current.delete(id);
    } catch(err) {
      failures.current.set(id,err.message || 'Saving failed. Use Save a copy.');
    } finally {
      running.current.delete(id);
      refresh();
      if (waiting.current.has(id)) flush(id);
    }
  }
  function schedule(doc, immediate=false) {
    if (!activeHome.current && !entries.current.has(doc.id)) return;
    const id=doc.id;
    clearTimeout(waiting.current.get(id)?.timer);
    waiting.current.set(id,{doc,timer:setTimeout(()=>flush(id),immediate?0:420)});
    failures.current.delete(id);
    refresh();
    if (immediate) flush(id);
  }
  function flushAll() { for(const id of waiting.current.keys()) flush(id); }
  useEffect(()=>{
    const isDesktop=desktop();
    if (!isDesktop && !window.showDirectoryPicker) return;
    setAvailable(true);
    function reply({data}) {
      const pending=requests.get(data?.request);
      if(!pending) return;
      requests.delete(data.request);
      if(data.error) pending.reject(new Error(data.error)); else pending.resolve(data.result);
    }
    if(isDesktop) window.chrome.webview.addEventListener('message',reply);
    let cancelled=false;
    request('status').then((status)=>{
      if(cancelled) return;
      for(const file of status.files) entries.current.set(file.id,file);
      activeHome.current=status.home || '';
      setHome(activeHome.current);
      setSuggested(status.suggested || '');
      if (isDesktop && !status.home) setChooser(true);
      refresh();
    }).catch((err)=>setWarning(err.message));
    window.flushSlopFiles=flushAll;
    function beforeUnload(event) {
      if(!window.slopPending && !window.slopWriteError) return;
      flushAll();
      event.preventDefault();
      event.returnValue=true;
    }
    window.addEventListener('beforeunload',beforeUnload);
    return ()=>{
      cancelled=true;
      if(isDesktop) window.chrome.webview.removeEventListener('message',reply);
      window.removeEventListener('beforeunload',beforeUnload);
      delete window.flushSlopFiles;
    };
  },[]);
  async function choose(op) {
    setWarning('');
    try {
      const path=await request(op);
      if (!path) return;
      activeHome.current=path;
      setHome(path);
      setChooser(false);
    } catch(err){if(err.name!=='AbortError')setWarning(err.message);}
  }
  async function pick() {
    if (window.slopPending) {
      flushAll();
      for (let i=0;i<40 && window.slopPending;i++) await new Promise((resolve)=>setTimeout(resolve, 35));
      if (window.slopPending) throw new Error('Still saving. Please try again.');
    }
    const result=await request('open');
    if(result) {
      entries.current.set(result.file.id,result.file);
      failures.current.delete(result.file.id);
      refresh();
    }
    return result;
  }
  function forget(id) {
    failures.current.delete(id);
    refresh();
  }
  function remember(doc,format,source) {
    if (format!=='slop') baselines.current.set(doc.id,{format,source,snapshot:JSON.stringify(doc.content)});
  }
  return {home,available,details,schedule,flushAll,forget,pick,remember,show:()=>setChooser(true),
    dialog:chooser && <HomeDialog {...{home,suggested,warning,choose}} close={()=>setChooser(false)}/>,
    warning};
}

function HomeDialog({home,suggested,warning,choose,close}) {
  const ref=useRef(null);
  useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close();},[]);
  return (
    <dialog className="organize home" ref={ref} aria-label="Home folder" onCancel={close}>
      <div>
        <header><h2>{home?'Home folder':'Where should new pages go?'}</h2>
          <button className="icon" aria-label="Close" onClick={close}><X size={18}/></button>
        </header>
        <p>{home || 'New pages save here. Files you open stay in their original folders.'}</p>
        <button onClick={()=>choose('default')} title={suggested}>
          <FolderPlus/>{suggested?'Use Documents\\SlopSans':'Create SlopSans in a folder…'}
        </button>
        <button onClick={()=>choose('folder')}><FolderOpen/>Choose folder…</button>
        {!home && <button onClick={close}>Decide later</button>}
        {warning && <p role="alert">{warning}</p>}
      </div>
    </dialog>
  );
}

export { native };
