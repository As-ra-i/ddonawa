// 수집한 원자료(data/weeks)를 화면에 필요한 것만 남겨 data/pack.json 으로 줄인다
import { writeFileSync } from 'node:fs';
import { compute, saved, totals } from '../src/analysis.mjs';
const data = saved();
const out = JSON.stringify(compute(data));
writeFileSync(new URL('../data/pack.json', import.meta.url), out);
console.log(totals(data), Buffer.byteLength(out), 'bytes');
