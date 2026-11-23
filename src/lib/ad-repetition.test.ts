import { expect, it } from 'vitest';
import { filterAdsWithReport, rewriteM3u8, stripAdGroups } from './m3u8';
const body=(name:string,seconds:number,count=4)=>Array.from({length:count},(_,i)=>`#EXTINF:${seconds/count},\nhttps://cdn.example/${name}/${i}.ts`).join('\n');
const fixture=(groups:string[])=>['#EXTM3U',groups.join('\n#EXT-X-DISCONTINUITY\n'),'#EXT-X-ENDLIST'].join('\n');
it('removes the same verified interstitial at an early short scene and at the tail',()=>{
 const short=body('same-clip',17.64,6);
 const input=fixture([body('opening',53.12),short,body('scene-a',1927.04),short,body('scene-b',820.2),short]);
 const report=filterAdsWithReport(input);
 expect(report.removedSegments).toBe(18);expect(report.removedSeconds).toBe(52.92);
 expect(report.content).not.toContain('/same-clip/');expect(report.content).toContain('/opening/');expect(report.content).toContain('/scene-b/');
 expect(report.content).toContain('#EXT-X-ENDLIST');
});
it('removes all four repeated 17.64s groups in the episode-one structure',()=>{
 const short=body('same-clip',17.64,6);
 const report=filterAdsWithReport(fixture([body('a',985),short,body('b',749.52),short,body('c',984.28),short,body('d',802.72),short]));
 expect(report.removedSeconds).toBe(70.56);expect(report.removedSegments).toBe(24);
});
it('keeps unverified repeated short scenes and a different ending',()=>{
 const short=body('repeat',17.64,6);
 expect(stripAdGroups(fixture([body('a',40),short,body('b',40),short]))).toContain('/repeat/');
 const result=stripAdGroups(fixture([body('a',300),short,body('b',300),body('ending',17.64,6)]));
 expect(result).not.toContain('/repeat/');expect(result).toContain('/ending/');
});
it('recognizes explicit ad paths through percent-encoded proxy URLs',()=>{
 const input=fixture([body('a',100),'#EXTINF:5,\nhttps://cdn.example/ads/spot.ts',body('b',100)]);
 const result=stripAdGroups(rewriteM3u8(input,'https://cdn.example/index.m3u8'));
 expect(result).not.toContain('spot.ts');expect(result).toContain(encodeURIComponent('/a/0.ts'));
});
