import fs from 'node:fs';
import {readBlockDefinitions,mergeDefinitions} from './definitions.mjs';
const base=JSON.parse(fs.readFileSync('catalog.json','utf8'));
const ext=readBlockDefinitions(fs.readFileSync('../js/extensions.js','utf8'));
const all=mergeDefinitions(base,ext);
for(const d of all)console.log(d.category.padEnd(12),(d.reporter?'R ':'C ')+d.name+'('+d.params.map(p=>p.name).join(',')+(d.rest?',…':'')+')');
