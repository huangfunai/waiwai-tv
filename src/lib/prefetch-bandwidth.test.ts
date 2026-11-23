import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { canPrefetchWhilePaused, VideoPrefetcher } from './video-prefetcher';
const mocks=vi.hoisted(()=>({has:vi.fn(),put:vi.fn()}));
vi.mock('./video-cache',()=>({
  buildSegmentCacheKey:(s:string)=>s, loadCacheSettings:()=>({enabled:true,horizonSeconds:300}),
  hasCachedSegment:mocks.has,putCachedSegmentResilient:mocks.put,enforceQuota:vi.fn(),ensurePersistentStorage:vi.fn(),
}));
vi.mock('./m3u8-parse',()=>({parseM3u8Playlist:vi.fn().mockResolvedValue({byterange:false,segments:[{url:'https://cdn.example/1.ts',duration:5},{url:'https://cdn.example/2.ts',duration:5}]})}));
beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('navigator',{});mocks.put.mockResolvedValue('ok');});
afterEach(()=>vi.unstubAllGlobals());
it('allows speculative downloads only on a visible, non-seeking pause',()=>{
 expect(canPrefetchWhilePaused({paused:false,ended:false,seeking:false},false)).toBe(false);
 expect(canPrefetchWhilePaused({paused:true,ended:false,seeking:false},false)).toBe(true);
 expect(canPrefetchWhilePaused({paused:true,ended:false,seeking:true},false)).toBe(false);
 expect(canPrefetchWhilePaused({paused:true,ended:true,seeking:false},false)).toBe(false);
 expect(canPrefetchWhilePaused({paused:true,ended:false,seeking:false},true)).toBe(false);
});
it('skips previously cached fragments instead of downloading them again',async()=>{
 mocks.has.mockImplementation(async(key:string)=>key.endsWith('/1.ts'));
 const network=vi.fn().mockResolvedValue(new Response(new ArrayBuffer(24)));vi.stubGlobal('fetch',network);
 const pf=new VideoPrefetcher();pf.ensure({m3u8Url:'https://cdn.example/index.m3u8',currentTime:0,episodeKey:'episode'});
 await vi.waitFor(()=>expect(pf.getStats().state).toBe('done'));
 expect(network).toHaveBeenCalledTimes(1);expect(network.mock.calls[0][0]).toBe('https://cdn.example/2.ts');pf.stop();
});
it('aborts an in-flight prefetch when playback takes priority',async()=>{
 mocks.has.mockResolvedValue(false);
 const network=vi.fn().mockImplementation(()=>new Promise(()=>{}));vi.stubGlobal('fetch',network);
 const pf=new VideoPrefetcher();pf.ensure({m3u8Url:'https://cdn.example/index.m3u8',currentTime:0,episodeKey:'episode'});
 await vi.waitFor(()=>expect(network).toHaveBeenCalledTimes(1));
 const signal=network.mock.calls[0][1].signal as AbortSignal;pf.stop();expect(signal.aborted).toBe(true);
});
