// make-page.mjs — builds index.html from page.src.html, inlining the real trace.
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync('page.src.html', 'utf8');
const trace = readFileSync('trace-real.json', 'utf8');
if (!src.includes('/*TRACE*/null')) throw new Error('placeholder missing');
writeFileSync('index.html', src.replace('/*TRACE*/null', JSON.stringify(JSON.parse(trace)).replace(/</g, '\u003c')));
console.log('index.html written');
