import database from '../tcg-cards.json' with {type:'json'};
// Card-game adaptations: flat values, explicit turn durations, no real-time timers.
const rows=[
 ['true-light','True Light','Gain X ATK and DEF.','buff',{atk:1,def:1}],
 ['lightning','Lightning','Lose X DEF and INT.','debuff',{def:-1,int:-1}],
 ['glass','Glass','Gain X DEF.','buff',{def:1}],
 ['ice','Ice','Cannot block and lose X ATK.','debuff',{atk:-1}],
 ['burn','Burn','Lose X HP at the start of each affected turn.','debuff'],
 ['frozen','Frozen','Cannot attack or activate abilities during the affected turn.','debuff'],
 ['marked','Marked','Take X extra attack damage.','debuff'],
 ['charged','Charged','Stacks to five; the next Water attack discharges for +5 damage.','debuff'],
 ['electrocute','Electrocute','Lose X HP each turn; a Water hit converts this to Frozen.','debuff'],
 ['scorch','Scorch','Lose X HP at the start of each affected turn, then increase the next tick by 1 (maximum 4).','debuff'],
 ['blind','Blind','Cannot declare attacks; can still block and use abilities.','debuff'],
 ['midnight-frost','Midnight Frost','Cannot block. Attacks and abilities remain available.','debuff'],
 ['angel-touch',"Angel’s Touch",'Gain +X ATK and heal X HP when declaring an attack.','buff',{atk:1}],
 ['attack-up','Attack Up','Increase ATK by X.','buff',{atk:1}],
 ['attack-down','Attack Down','Decrease ATK by X.','debuff',{atk:-1}],
 ['defense-up','Defense Up','Increase DEF by X.','buff',{def:1}],
 ['defense-down','Defense Down','Decrease DEF by X.','debuff',{def:-1}],
 ['int-up','Intelligence Up','Increase INT by X.','buff',{int:1}],
 ['int-down','Intelligence Down','Decrease INT by X.','debuff',{int:-1}],
 ['hp-increase','HP Increase','Increase maximum HP by X and gain that much current HP. Expiry clamps HP to its normal pool.','buff',{hp:1}],
 ['rapid-recovery','Rapid Recovery','Heal X HP at the start of each affected turn.','buff'],
 ['black-ice','Black Ice','Water attacks gain +X damage and apply Midnight Frost after damaging a target.','buff'],
 ['crit','Crit','Roll visible dice before attack resolution; add its result to this attack. One roll covers all recipients.','buff'],
 ['super-shield','Super Shield','Reduce each incoming attack by X, in addition to DEF and shields.','buff'],
 ['invincibility','Invincibility','Prevent incoming damage while active. Does not prevent destroy, exile or return effects.','buff'],
 ['indestructible','Indestructible','Prevent damage and destroy effects. Return and exile still work.','buff'],
 ['life-drain','Life Drain','Lose X HP each turn; heal the source character by the HP actually lost.','debuff'],
 ['fatigue','Fatigue','Reduce ATK and DEF by X.','debuff',{atk:-1,def:-1}],
 ['enlightened','Enlightened','Gain X ATK and DEF.','buff',{atk:1,def:1}],
 ['armor-weakness','Armor Weakness','Ignore this character’s DEF for incoming attacks.','debuff'],
 ['rouge','Rouge Bean','Gain X ATK; lose 1 HP at the start of each affected turn.','buff',{atk:1}],
 ['jaune','Jaune Bean','At turn start, deal X effect damage to every opposing character.','buff'],
 ['vert','Vert Bean','Heal X HP each turn.','buff'],
 ['bleu','Bleu Bean','Card adaptation: gain X DEF.','buff',{def:1}],
 ['violet','Violet Bean','Card adaptation: gain X INT.','buff',{int:1}],
 ['blanc','Blanc Bean','Card adaptation: Light attacks gain +X damage.','buff'],
 ['noir','Noir Bean','Card adaptation: Shadow attacks gain +X damage.','buff'],
 ['infinity-beans','Infinity Beans','Gain X maximum HP, ATK, DEF and INT permanently. Bean variants do not expire while this remains. Cannot be cleansed.','buff',{atk:1,def:1,int:1,hp:1}],
];
export const builtinStatuses=Object.fromEntries(rows.map(([id,name,description,kind,stats])=>[id,{id,name,description,kind,stats}]));
export const statusCodex={};
export const statusIds=[];
export function configureStatuses(definitions={}){
 for(const key of Object.keys(statusCodex))delete statusCodex[key];
 Object.assign(statusCodex,structuredClone(builtinStatuses));
 for(const [id,d]of Object.entries(definitions))statusCodex[id]={...statusCodex[id],...d,id};
 statusIds.splice(0,statusIds.length,...Object.keys(statusCodex));
}
configureStatuses(database.statusDefinitions);
export const hasStatus=(card,id)=>(card?.statuses||[]).some(s=>s.id===id);
export const statusAmount=(card,id)=>(card?.statuses||[]).find(s=>s.id===id)?.amount||0;
export const beanIds=['rouge','jaune','vert','bleu','violet','blanc','noir'];
export function statusStats(card){const stats={};for(const s of card.statuses||[])for(const [key,ratio]of Object.entries(statusCodex[s.id]?.stats||{}))stats[key]=(stats[key]||0)+ratio*s.amount;return stats;}
export function codexStatusText(effect){const d=statusCodex[effect.id];if(!d)return '';return '['+d.name+']: '+d.description.replace(/\bX\b/g,String(effect.amount??1))+(effect.id==='infinity-beans'?'':' Lasts '+(effect.turns||1)+' affected turn(s).');}
const statusSlug=value=>String(value||'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const statusAliases=Object.fromEntries(Object.values(statusCodex).flatMap(d=>[[statusSlug(d.id),d.id],[statusSlug(d.name),d.id]]));
export const statusIdFromName=value=>Object.values(statusCodex).find(d=>statusSlug(d.name)===statusSlug(value)||d.id===statusSlug(value))?.id||statusAliases[statusSlug(value)]||'';
// Readable lines for a named effect's additional abilities (used by explanations).
export function statusAbilityLines(definition,describe){return (definition?.abilities||[]).map(a=>describe(a));}
