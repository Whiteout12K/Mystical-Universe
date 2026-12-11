// Writes webpages/apps/tcg/HOW-TO-PLAY.md from game/how-to-play.js (the in-game guide).
// Run from the repository root after changing the guide: node scripts/tcg-how-to-play.mjs
import {writeFileSync} from 'node:fs';
import {howToPlay} from '../webpages/apps/tcg/game/how-to-play.js';
const lines=['# How to Play — Mystical Legends Card Game','','_Generated from `game/how-to-play.js`, the same text players see under Menu → How to Play. It is also the reference for how the game works when planning changes; edit the module, then rerun `node scripts/tcg-how-to-play.mjs`._',''];
for(const section of howToPlay){lines.push('## '+section.title,'');for(const p of section.paragraphs)lines.push(p.startsWith('• ')?p.split(/\s*•\s*/).filter(Boolean).map(x=>'- '+x).join('\n'):p,'');}
writeFileSync(new URL('../webpages/apps/tcg/HOW-TO-PLAY.md',import.meta.url),lines.join('\n'));
console.log('HOW-TO-PLAY.md written:',howToPlay.length,'sections');
