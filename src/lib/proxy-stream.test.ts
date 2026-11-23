import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { handleProxyRequest } from './proxy-handlers';
const upstream=vi.hoisted(()=>vi.fn());
vi.mock('./api-guard',()=>({guardRequest:()=>null,jsonError:vi.fn()}));
vi.mock('./ssrf',()=>({isValidProxyUrl:()=>true,isBlockedByDNS:async()=>false,checkLiveUrlAllowed:async()=>({ok:true})}));
vi.mock('./fetch-utils',()=>({fetchWithSafeRedirects:upstream}));
beforeEach(()=>{vi.clearAllMocks();upstream.mockResolvedValue({res:new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'video/mp2t'}}),finalUrl:'https://cdn.example/segment.ts'});});
afterEach(()=>vi.useRealTimers());
it('uses a separate header deadline instead of cutting a progressing body at eight seconds',async()=>{
 vi.useFakeTimers();await handleProxyRequest(new Request('https://site.example/api/proxy'),'https://cdn.example/segment.ts');
 const options=upstream.mock.calls[0][2];expect(options.headerTimeoutMs).toBe(8000);
 const signal=upstream.mock.calls[0][1].signal as AbortSignal;
 await vi.advanceTimersByTimeAsync(9000);expect(signal.aborted).toBe(false);
});
it('cancels upstream video traffic when the client disconnects',async()=>{
 const client=new AbortController();await handleProxyRequest(new Request('https://site.example/api/proxy',{signal:client.signal}),'https://cdn.example/segment.ts');
 const signal=upstream.mock.calls[0][1].signal as AbortSignal;client.abort();expect(signal.aborted).toBe(true);
});
