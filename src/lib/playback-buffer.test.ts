import { expect, it } from 'vitest';
import { bufferedAhead } from './playback-buffer';
const ranges={length:2,start:(i:number)=>[0,50][i],end:(i:number)=>[20,80][i]};
it('does not count disconnected buffered islands after a seek',()=>{
 expect(bufferedAhead(10,ranges)).toBe(10);expect(bufferedAhead(30,ranges)).toBe(0);expect(bufferedAhead(60,ranges)).toBe(20);
});
