// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VideoAdMask } from './video-ad-mask';

let host: HTMLElement;
let mount: HTMLElement;
let root: Root;
function render(source = 'source-a') {
  act(() => root.render(createElement(VideoAdMask, { key: source, host, source })));
}
function click(text: string) {
  const button = [...host.querySelectorAll('button')].find(b => b.textContent === text);
  if (!button) throw new Error('Missing button: ' + text);
  act(() => button.click());
}
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  localStorage.clear();
  host = document.createElement('div');
  Object.defineProperties(host, { clientWidth: { value: 640 }, clientHeight: { value: 360 } });
  host.append(document.createElement('video'));
  mount = document.createElement('div');
  document.body.append(host, mount);
  root = createRoot(mount);
});
afterEach(() => { act(() => root.unmount()); host.remove(); mount.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('picture advertisement masks', () => {
  it('persists masks per source, restores on return, and can disable coverage', () => {
    render(); click('画面遮挡'); click('右上角'); click('黑色遮挡');
    expect(host.querySelector<HTMLElement>('[data-ad-mask]')?.style.background).toBe('rgb(0, 0, 0)');
    expect(JSON.parse(localStorage.getItem('libretv-ad-mask:v1:source-a')!).regions).toHaveLength(1);
    render('source-b');
    expect(host.querySelectorAll('[data-ad-mask]')).toHaveLength(0);
    render('source-a');
    expect(host.querySelectorAll('[data-ad-mask]')).toHaveLength(1);
    click('画面遮挡 · 1'); click('已开启');
    expect(host.querySelectorAll('[data-ad-mask]')).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem('libretv-ad-mask:v1:source-a')!).enabled).toBe(false);
  });

  it('draws a normalized region without forwarding click to the video player', () => {
    const playerClick = vi.fn(); host.addEventListener('click', playerClick);
    render(); click('画面遮挡'); click('框选区域');
    const layer = host.querySelector<HTMLElement>('[role="group"]')!;
    layer.setPointerCapture = vi.fn();
    vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 640, height: 360 } as DOMRect);
    act(() => layer.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 400, clientY: 36 })));
    act(() => layer.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 600, clientY: 108 })));
    const region = JSON.parse(localStorage.getItem('libretv-ad-mask:v1:source-a')!).regions[0];
    expect(region.x).toBeCloseTo(.625); expect(region.y).toBeCloseTo(.1);
    expect(region.w).toBeCloseTo(.3125); expect(region.h).toBeCloseTo(.2);
    expect(playerClick).not.toHaveBeenCalled();
  });

  it('limits masks to six and removes the selected region', () => {
    render(); click('画面遮挡');
    for (let i = 0; i < 7; i++) click('右上角');
    expect(host.querySelectorAll('[data-ad-mask]')).toHaveLength(6);
    click('删除所选区域');
    expect(host.querySelectorAll('[data-ad-mask]')).toHaveLength(5);
    expect(JSON.parse(localStorage.getItem('libretv-ad-mask:v1:source-a')!).regions).toHaveLength(5);
  });

  it('rejects malformed or out-of-frame saved regions', () => {
    localStorage.setItem('libretv-ad-mask:v1:source-a', JSON.stringify({ mode: 'blur', regions: [null, {x:-1,y:0,w:1,h:1}, {x:.9,y:.9,w:.5,h:.5}, {x:0,y:0,w:.1,h:.1}] }));
    render(); expect(host.querySelectorAll('[data-ad-mask]')).toHaveLength(1);
  });
});
