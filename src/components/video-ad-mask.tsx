'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';

type Region = { x: number; y: number; w: number; h: number };
type Settings = { enabled: boolean; mode: 'blur' | 'cover'; regions: Region[] };
const EMPTY: Settings = { enabled: true, mode: 'blur', regions: [] };
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
  const button = 'rounded-lg border border-white/20 bg-black/70 px-2 py-1.5 text-xs text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';

/** Local visual masks; no video upload, pixel extraction, or transcoding. */
export function VideoAdMask({ host, source }: { host: HTMLElement; source: string }) {
  const storageKey = `libretv-ad-mask:v1:${source}`;
  const [settings, setSettings] = useState<Settings>(EMPTY);
  const [open, setOpen] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<Region | null>(null);
  const [selected, setSelected] = useState(0);
  const [message, setMessage] = useState('');
  const [bounds, setBounds] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    // ArtPlayer uses native listeners. A dedicated portal boundary lets React
    // process its controls before bubbling is stopped at the native player.
    const element = document.createElement('div');
    element.style.cssText = 'position:absolute;inset:0;z-index:25;pointer-events:none';
    const events = ['click', 'dblclick', 'pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'keydown'];
    const stop = (event: Event) => event.stopPropagation();
    for (const event of events) element.addEventListener(event, stop);
    host.append(element);
    setPortalHost(element);
    return () => { for (const event of events) element.removeEventListener(event, stop); element.remove(); };
  }, [host]);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) || 'null') as Settings | null;
      if (raw && Array.isArray(raw.regions)) {
        const regions = raw.regions.filter(r => r && [r.x, r.y, r.w, r.h].every(Number.isFinite)
          && r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0 && r.x + r.w <= 1.001 && r.y + r.h <= 1.001).slice(0, 6);
        setSettings({ enabled: raw.enabled !== false, mode: raw.mode === 'cover' ? 'cover' : 'blur', regions });
      }
    } catch { setMessage('保存的遮挡配置无法读取，可以重新框选。'); }
  }, [storageKey]);

  useEffect(() => {
    const video = host.querySelector('video');
    const measure = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      const ratio = video?.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : width / (height || 1);
      const w = Math.min(width, height * ratio);
      const h = w / (ratio || 1);
      setBounds({ left: (width - w) / 2, top: (height - h) / 2, width: w, height: h });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    video?.addEventListener('loadedmetadata', measure);
    video?.addEventListener('resize', measure);
    measure();
    return () => { observer.disconnect(); video?.removeEventListener('loadedmetadata', measure); video?.removeEventListener('resize', measure); };
  }, [host]);

  function save(next: Settings) {
    setSettings(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setMessage('已按此片源保存到当前浏览器'); }
    catch { setMessage('浏览器禁止保存，当前页面仍可使用。'); }
  }
  function add(region: Region) {
    if (settings.regions.length >= 6) return;
    setSelected(settings.regions.length);
    save({ ...settings, enabled: true, regions: [...settings.regions, region] });
  }
  function point(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: clamp((e.clientX - box.left) / box.width, 0, 1), y: clamp((e.clientY - box.top) / box.height, 0, 1) };
  }
  function rectangle(a: { x: number; y: number }, b: { x: number; y: number }): Region {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
  }
  function cancel() { setDrawing(false); setDraft(null); origin.current = null; }
  const region = settings.regions[selected];

  if (!portalHost) return null;
  return createPortal(
    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 25 }}>
      <div style={{ position: 'absolute', ...bounds }}>
        {settings.enabled && settings.regions.map((r, i) => (
          <div key={i} data-ad-mask="region" aria-hidden="true" style={{
            position: 'absolute', left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`,
            background: settings.mode === 'cover' ? '#000' : 'rgba(0,0,0,.35)',
            backdropFilter: settings.mode === 'blur' ? 'blur(24px)' : undefined,
            WebkitBackdropFilter: settings.mode === 'blur' ? 'blur(24px)' : undefined,
            outline: open && i === selected ? '1px solid #22d3ee' : undefined,
          }} />
        ))}
        {drawing && (
          <div className="absolute inset-0 pointer-events-auto cursor-crosshair" style={{ touchAction: 'none', background: 'rgba(0,0,0,.08)' }}
            onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') cancel(); }}
            tabIndex={0} role="group" aria-label="拖动画面框选广告，或取消后使用预设位置及坐标输入"
            onPointerDown={e => { e.preventDefault(); e.stopPropagation(); origin.current = point(e); setDraft(null); e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={e => { e.stopPropagation(); if (origin.current) setDraft(rectangle(origin.current, point(e))); }}
            onPointerUp={e => {
              e.stopPropagation();
              if (!origin.current) return;
              const r = rectangle(origin.current, point(e));
              if (r.w >= .01 && r.h >= .01) { add(r); cancel(); }
              else { origin.current = null; setDraft(null); setMessage('框选区域太小，请重新拖动。'); }
            }}
            onPointerCancel={cancel} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
            onTouchStart={e => e.stopPropagation()} onTouchMove={e => e.stopPropagation()}>
            {draft && <div className="absolute border-2 border-cyan-400 bg-cyan-400/20" style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%`, width: `${draft.w * 100}%`, height: `${draft.h * 100}%` }} />}
          </div>
        )}
      </div>
      <div className="absolute left-3 top-3 pointer-events-auto max-w-[calc(100%-1.5rem)]" onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
        <button type="button" className={button} aria-expanded={open} onClick={() => { setOpen(!open); cancel(); }}>
          画面遮挡{settings.enabled && settings.regions.length ? ` · ${settings.regions.length}` : ''}
        </button>
        {open && (
          <section aria-label="画面广告遮挡设置" className="mt-2 w-72 max-w-full max-h-[min(60vh,360px)] overflow-y-auto rounded-xl border border-white/20 bg-slate-950/95 p-3 text-xs text-white shadow-xl">
            <div className="mb-2 flex items-center justify-between gap-2">
              <strong>画面广告遮挡</strong>
              <button type="button" className={button} onClick={() => { setOpen(false); cancel(); }}>收起</button>
            </div>
            <p className="mb-3 leading-relaxed text-slate-300">手动遮住内嵌广告，无法还原原画。位置按片源保存在本机；画中画不支持。</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} aria-pressed={settings.enabled} onClick={() => save({ ...settings, enabled: !settings.enabled })}>{settings.enabled ? '已开启' : '已关闭'}</button>
              <button type="button" className={button} aria-pressed={settings.mode === 'blur'} onClick={() => save({ ...settings, mode: 'blur' })}>模糊</button>
              <button type="button" className={button} aria-pressed={settings.mode === 'cover'} onClick={() => save({ ...settings, mode: 'cover' })}>黑色遮挡</button>
            </div>
            <div className="my-3 flex flex-wrap gap-2">
              <button type="button" className={button} disabled={settings.regions.length >= 6} onClick={() => { setDrawing(!drawing); setDraft(null); }}>{drawing ? '取消框选' : '框选区域'}</button>
              <button type="button" className={button} disabled={settings.regions.length >= 6} onClick={() => add({ x: .73, y: .02, w: .25, h: .14 })}>右上角</button>
              <button type="button" className={button} disabled={settings.regions.length >= 6} onClick={() => add({ x: .73, y: .8, w: .25, h: .15 })}>右下角</button>
            </div>
            {drawing && <p className="mb-2 text-cyan-300">在画面空白处拖动框选；按 Esc 取消。</p>}
            <div className="flex flex-wrap gap-2">
              {settings.regions.map((_, i) => <button type="button" key={i} className={button} aria-pressed={i === selected} onClick={() => setSelected(i)}>区域 {i + 1}</button>)}
            </div>
            {region && <>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(['x', 'y', 'w', 'h'] as const).map((field, i) => <label key={field} className="flex items-center justify-between gap-2">
                  {['左侧 %', '顶部 %', '宽度 %', '高度 %'][i]}
                  <input className="w-16 rounded border border-white/30 bg-black p-1 text-white" type="number" min={field === 'w' || field === 'h' ? 1 : 0} max="100" step="1" value={Math.round(region[field] * 100)} onChange={e => {
                    if (e.target.value === '') return;
                    const next = { ...region, [field]: clamp(Number(e.target.value) / 100, field === 'w' || field === 'h' ? .01 : 0, 1) };
                    next.x = Math.min(next.x, .99); next.y = Math.min(next.y, .99);
                    next.w = Math.min(next.w, 1 - next.x); next.h = Math.min(next.h, 1 - next.y);
                    save({ ...settings, regions: settings.regions.map((r, n) => n === selected ? next : r) });
                  }} />
                </label>)}
              </div>
              <button type="button" className={`${button} mt-3`} onClick={() => { save({ ...settings, regions: settings.regions.filter((_, i) => i !== selected) }); setSelected(0); }}>删除所选区域</button>
            </>}
            <p className="mt-3 text-slate-300" role="status">{message || '最多 6 个区域；可随时关闭或删除。'}</p>
          </section>
        )}
      </div>
    </div>, portalHost,
  );
}
