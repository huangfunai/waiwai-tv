import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Hls from 'hls.js';
import { createHlsLoader } from './hls-loader';
const cache = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), touch: vi.fn() }));
vi.mock('./video-cache', () => ({
  buildSegmentCacheKey: (s: string) => s,
  readCachedSegment: cache.read,
  putCachedSegmentResilient: cache.write,
  touchMeta: cache.touch,
  loadCacheSettings: () => ({enabled:true}),
  enforceQuota:vi.fn().mockResolvedValue(0),
}));
class NetworkLoader {
  stats = {loading:{start:10,first:11,end:30}};
  load = vi.fn((_context, _config, callbacks) => callbacks.onSuccess({data:new ArrayBuffer(24)}, this.stats, _context));
  abort() {}
  destroy() {}
}
const HlsStub = {DefaultConfig:{loader:NetworkLoader}} as unknown as typeof Hls;
beforeEach(() => { vi.clearAllMocks(); cache.read.mockResolvedValue(null); cache.write.mockResolvedValue('ok'); });
afterEach(()=>vi.unstubAllGlobals());
describe('request-scoped relay fallback',()=>{
 class SelectiveLoader extends NetworkLoader {
   load=vi.fn((context,config,callbacks)=>{
     if(context.url.includes('blocked'))callbacks.onError({code:0,text:'CORS'},context,null,this.stats);
     else callbacks.onSuccess({data:new ArrayBuffer(16)},this.stats,context);
   });
 }
 const SelectiveHls={DefaultConfig:{loader:SelectiveLoader}} as unknown as typeof Hls;
 it('relays only the failed fragment and keeps subsequent fragments direct',async()=>{
   const network=vi.fn().mockResolvedValue(new Response(new ArrayBuffer(16)));vi.stubGlobal('fetch',network);
   const route=vi.fn();const Loader=createHlsLoader(SelectiveHls,{cacheEnabled:false,proxyFallback:true,onFragmentRoute:route});
   const success=vi.fn(),error=vi.fn();
   new Loader({}).load({url:'https://cdn.example/blocked.ts',frag:{sn:1}},{},{onSuccess:success,onError:error});
   await vi.waitFor(()=>expect(success).toHaveBeenCalledOnce());
   expect(network.mock.calls[0][0]).toBe('/api/proxy?url=https%3A%2F%2Fcdn.example%2Fblocked.ts');
   expect(route).toHaveBeenLastCalledWith('proxy');expect(error).not.toHaveBeenCalled();
   new Loader({}).load({url:'https://cdn.example/good.ts',frag:{sn:2}},{},{onSuccess:success,onError:error});
   expect(network).toHaveBeenCalledOnce();expect(route).toHaveBeenLastCalledWith('direct');
 });
 it('requests a lightweight manifest so healthy media URLs stay direct',async()=>{
   const response=new Response('#EXTM3U\nhttps://cdn.example/good.ts');
   Object.defineProperty(response,'url',{value:'https://app.example/api/proxy?direct=1&url=upstream'});
   const network=vi.fn().mockResolvedValue(response);vi.stubGlobal('fetch',network);
   const Loader=createHlsLoader(SelectiveHls,{proxyFallback:true});const success=vi.fn();
   new Loader({}).load({url:'https://cdn.example/blocked.m3u8',type:'manifest'},{},{onSuccess:success,onError:vi.fn()});
   await vi.waitFor(()=>expect(success).toHaveBeenCalledOnce());
   expect(network.mock.calls[0][0]).toContain('/api/proxy?direct=1&url=');
   expect(success.mock.calls[0][0].url).toBe('https://app.example/api/proxy?direct=1&url=upstream');
 });
 it('reports a relay error once without recursive or global retries',async()=>{
   const network=vi.fn().mockResolvedValue(new Response('unavailable',{status:503}));vi.stubGlobal('fetch',network);
   const Loader=createHlsLoader(SelectiveHls,{proxyFallback:true,cacheEnabled:false});const error=vi.fn();
   new Loader({}).load({url:'https://cdn.example/blocked.ts',frag:{sn:1}},{},{onSuccess:vi.fn(),onError:error});
   await vi.waitFor(()=>expect(error).toHaveBeenCalledOnce());expect(network).toHaveBeenCalledOnce();
 });
});

describe('HLS fragment cache', () => {
  it('stores a network fragment from the playback response without a second download', async () => {
    const Loader = createHlsLoader(HlsStub, {episodeKey:'episode'});
    const loader = new Loader({}); const success = vi.fn();
    loader.load({url:'https://cdn.example/1.ts',frag:{sn:1}}, {}, {onSuccess:success});
    await vi.waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(cache.write).toHaveBeenCalledTimes(1);
    expect(cache.write.mock.calls[0][1].byteLength).toBe(24);
  });
  it('does not start a network download on a cache hit', async () => {
    cache.read.mockResolvedValue({data:new ArrayBuffer(10),costMs:80});
    const Loader = createHlsLoader(HlsStub, {episodeKey:'episode'});
    const loader = new Loader({}); const success=vi.fn();
    loader.load({url:'https://cdn.example/1.ts'}, {}, {onSuccess:success});
    await vi.waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(cache.write).not.toHaveBeenCalled();
    expect(cache.touch).toHaveBeenCalledOnce();
    expect(loader.stats.loaded).toBe(10);
  });
  it('keeps cache bytes intact when the decoder transfers the playback buffer to a worker',async()=>{
    const Loader=createHlsLoader(HlsStub,{episodeKey:'episode'});const loader=new Loader({});
    loader.load({url:'https://cdn.example/1.ts',frag:{sn:1}}, {}, {onSuccess:(response:{data:ArrayBuffer})=>structuredClone(response.data,{transfer:[response.data]})});
    await vi.waitFor(()=>expect(cache.write).toHaveBeenCalledOnce());expect(cache.write.mock.calls[0][1].byteLength).toBe(24);
  });
  it('bypasses cache reads and writes when caching is disabled', () => {
    const Loader=createHlsLoader(HlsStub,{cacheEnabled:false,episodeKey:'episode'});
    const loader=new Loader({}); const success=vi.fn();
    loader.load({url:'https://cdn.example/1.ts',frag:{sn:1}}, {}, {onSuccess:success});
    expect(success).toHaveBeenCalledOnce(); expect(cache.read).not.toHaveBeenCalled(); expect(cache.write).not.toHaveBeenCalled();
  });
  it('does not resurrect a fragment request after abort during cache lookup', async () => {
    let release!: (value: null) => void;
    cache.read.mockReturnValue(new Promise(resolve => {release=resolve;}));
    const Loader=createHlsLoader(HlsStub,{episodeKey:'episode'});const loader=new Loader({});const success=vi.fn();
    loader.load({url:'https://cdn.example/1.ts'}, {}, {onSuccess:success});
    loader.abort();release(null);await Promise.resolve();
    expect(success).not.toHaveBeenCalled();expect(cache.write).not.toHaveBeenCalled();
  });
});
