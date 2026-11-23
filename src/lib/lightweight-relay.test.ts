import { expect, it } from 'vitest';
import { rewriteM3u8 } from './m3u8';
it('keeps video media and variant URLs direct while relaying small key/init resources',()=>{
 const result=rewriteM3u8('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:4,\nsegment.ts\n','https://cdn.example/path/index.m3u8',0,undefined,true);
 expect(result).toContain('\nhttps://cdn.example/path/segment.ts\n');
 expect(result).toContain('URI="/api/proxy?direct=1&url=https%3A%2F%2Fcdn.example%2Fpath%2Fkey.bin"');
 expect(result).toContain('URI="/api/proxy?direct=1&url=https%3A%2F%2Fcdn.example%2Fpath%2Finit.mp4"');
 expect(rewriteM3u8('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000000\nlow/index.m3u8','https://cdn.example/master.m3u8',0,undefined,true)).toContain('https://cdn.example/low/index.m3u8');
});
