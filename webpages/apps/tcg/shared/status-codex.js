import database from '../tcg-cards.json' with {type:'json'};
// Card-game adaptations: flat values, explicit turn durations, no real-time timers.
const rows=[
 ['true-light','True Light','Gain X ATK and DEF.','buff',{atk:1,def:1}],
 ['lightning','Lightning','Lose X DEF and INT.','debuff',{def:-1,int:-1}],
 ['glass','Glass','Gain X DEF.','buff',{def:1}],
 ['ice','Ice','Cannot block and lose X ATK.','debuff',{atk:-1}],
 ['burn','Burn','Lose X HP at the start of each affected turn.','debuff'],
 ['frozen','Frozen','Cannot attack or activate abilities during the affected turn.','debuff'],
 ['marked','Marked','Incoming attacks must hit this card before any other card it could reach (characters and locations; a [Marked] leader or district is not forced).','debuff'],
 ['charged','Charged','Stacks to five; the next [Water] attack discharges for +5 damage.','debuff'],
 ['electrocute','Electrocute','Lose X HP each turn; a [Water] hit converts this to [Frozen].','debuff'],
 ['scorch','Scorch','Lose X HP at the start of each affected turn, then increase the next tick by 1 (maximum 4).','debuff'],
 ['invisible','Invisible','Opponents cannot choose this card as a target. It cannot be returned to hand by either player. Allies may still target it, it can still block, and untargeted area effects still affect it.','buff'],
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
 ['black-ice','Black Ice','[Water] attacks gain +X damage and apply [Midnight Frost] after damaging a target.','buff'],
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
 ['blanc','Blanc Bean','Card adaptation: [Light] attacks gain +X damage.','buff'],
 ['noir','Noir Bean','Card adaptation: [Shadow] attacks gain +X damage.','buff'],
 ['poison','Poison','Lose X HP at the start of each of its turns. Does not wear off until removed.','debuff'],
 ['bleed','Bleed','Take X extra damage from every attack hit.','debuff'],
 ['armor-break','Armor Break','Lose 2 DEF for each stack.','debuff',{def:-2}],
 ['silence','Silence','Its abilities cannot be used and do not trigger, including its auras.','debuff'],
 ['rooted','Rooted','Cannot rest, so it cannot attack or use abilities that rest it. It can still block.','debuff'],
 ['infinity-beans','Infinity Beans','Gain X maximum HP, ATK, DEF and INT permanently. Bean variants do not expire while this remains. Cannot be cleansed.','buff',{atk:1,def:1,int:1,hp:1}],
];
// Behaviour that used to be hard-coded now lives in each effect's data, so every
// rule (what it prevents, combat changes, timing) is editable on its effect page.
const tick=(id,effect)=>({id,trigger:'turn-start',target:'self',limit:'none',effects:[effect]});
// "While this effect is active": always-on actions edited like any ability.
const passive=(id,...effects)=>({id,trigger:'while-active',target:'self',limit:'none',effects});
const behaviour={
 burn:{rules:{expires:'start'},abilities:[tick('burn-tick',{type:'damage',amount:1,perStack:true,affinity:'fire'})]},
 electrocute:{rules:{expires:'start'},abilities:[tick('shock-tick',{type:'damage',amount:1,perStack:true,affinity:'wind'}),passive('shock-freeze',{type:'transform',affinity:'water',id:'frozen',turns:1})]},
 scorch:{rules:{expires:'start'},abilities:[tick('scorch-tick',{type:'damage',amount:1,perStack:true,affinity:'fire'}),passive('scorch-grow',{type:'grow',amount:1,max:4})]},
 invisible:{color:'#cdb5f2',rules:{noStacks:true},abilities:[passive('invisible-protection',{type:'prevent-targeting'},{type:'prevent-return-hand'})]},
 frozen:{rules:{noStacks:true},abilities:[passive('frozen-stop',{type:'prevent-actions',actions:['attack','abilities']})]},
 blind:{rules:{noStacks:true},abilities:[passive('blind-stop',{type:'prevent-actions',actions:['attack']})]},
 'midnight-frost':{rules:{noStacks:true},abilities:[passive('frost-stop',{type:'prevent-actions',actions:['block']})]},
 ice:{abilities:[passive('ice-stop',{type:'prevent-actions',actions:['block']})]},
 // [Marked]: an incoming attack must hit this card first (a taunt the opponent cannot avoid).
 marked:{rules:{noStacks:true},abilities:[passive('marked-first',{type:'must-be-hit-first'})]},
 poison:{rules:{duration:'permanent'},abilities:[tick('poison-tick',{type:'damage',amount:1,perStack:true,affinity:''})]},
 bleed:{abilities:[passive('bleed-hit',{type:'attack-damage-taken',amount:1,perStack:true,affinity:''})]},
 'armor-break':{rules:{duration:1}},
 silence:{rules:{noStacks:true},abilities:[passive('silence-stop',{type:'prevent-actions',actions:['abilities','triggers']})]},
 rooted:{rules:{noStacks:true},abilities:[passive('rooted-stop',{type:'prevent-actions',actions:['attack','rest']})]},
 charged:{rules:{duration:'permanent',maxStacks:5},abilities:[passive('charged-discharge',{type:'attack-damage-taken',amount:5,affinity:'water',minStacks:5,removeAfter:true})]},
 'angel-touch':{abilities:[{id:'angel-heal',trigger:'on-attack',target:'self',limit:'none',effects:[{type:'heal',amount:1,perStack:true}]}]},
 'rapid-recovery':{abilities:[tick('recovery-tick',{type:'heal',amount:1,perStack:true})]},
 'black-ice':{abilities:[passive('black-ice-boost',{type:'element-buff',affinity:'water',amount:1,perStack:true},{type:'attack-applies',affinity:'water',id:'midnight-frost',turns:1})]},
 crit:{rules:{noStacks:true},abilities:[passive('crit-roll',{type:'crit-roll'})]},
 'super-shield':{abilities:[passive('super-shield-guard',{type:'attack-damage-taken',amount:-1,perStack:true,affinity:''})]},
 invincibility:{rules:{noStacks:true},abilities:[passive('invincible',{type:'prevent-damage'})]},
 indestructible:{rules:{noStacks:true},abilities:[passive('indestructible',{type:'prevent-damage'},{type:'prevent-destroy'})]},
 'life-drain':{abilities:[tick('drain-tick',{type:'damage',amount:1,perStack:true,drain:true})]},
 'armor-weakness':{rules:{noStacks:true},abilities:[passive('armor-break',{type:'ignore-defense'})]},
 rouge:{abilities:[tick('rouge-tick',{type:'damage',amount:1})]},
 jaune:{abilities:[{id:'jaune-tick',trigger:'turn-start',target:'all-enemies',limit:'none',effects:[{type:'damage',amount:1,perStack:true}]}]},
 vert:{abilities:[tick('vert-tick',{type:'heal',amount:1,perStack:true})]},
 blanc:{abilities:[passive('blanc-boost',{type:'element-buff',affinity:'light',amount:1,perStack:true})]},
 noir:{abilities:[passive('noir-boost',{type:'element-buff',affinity:'shadow',amount:1,perStack:true})]},
 'infinity-beans':{rules:{duration:'permanent'},abilities:[passive('keep-beans',{type:'keep-effects',ids:['rouge','jaune','vert','bleu','violet','blanc','noir']})]},
 'hp-increase':{rules:{defaultAmount:3}}
};
// Earlier drafts stored behaviour as rule switches; turn any of those into abilities.
const basicRules=['noStacks','defaultAmount','maxStacks','duration','expires','defaultTurns'];
export function migrateStatusDefinition(definition){
 const d=structuredClone(definition||{}),r=d.rules;if(!r||typeof r!=='object')return d;
 const effects=[];
 if(r.prevents?.length)effects.push({type:'prevent-actions',actions:r.prevents});
 if(r.attackTaken)effects.push({type:'attack-damage-taken',amount:r.attackTaken,perStack:true,affinity:''});
 if(r.attackReduction)effects.push({type:'attack-damage-taken',amount:-r.attackReduction,perStack:true,affinity:''});
 if(r.discharge)effects.push({type:'attack-damage-taken',amount:r.discharge.bonus||0,affinity:r.discharge.affinity||'',minStacks:r.discharge.stacks||0,removeAfter:true});
 if(r.ignoreDefense)effects.push({type:'ignore-defense'});
 if(r.preventDamage)effects.push({type:'prevent-damage'});
 if(r.preventDestroy)effects.push({type:'prevent-destroy'});
 if(r.rollDice)effects.push({type:'crit-roll'});
 if(r.elementBoost)effects.push({type:'element-buff',affinity:r.elementBoost.affinity,amount:r.elementBoost.amount||0,perStack:true});
 if(r.attackApplies)effects.push({type:'attack-applies',affinity:r.attackApplies.affinity||'',id:r.attackApplies.id,turns:r.attackApplies.turns||1});
 if(r.convert)effects.push({type:'transform',affinity:r.convert.affinity,id:r.convert.into,turns:r.convert.turns||1});
 if(r.growth)effects.push({type:'grow',amount:r.growth.amount||1,max:r.growth.max||99});
 if(r.keeps?.length)effects.push({type:'keep-effects',ids:r.keeps});
 if(r.drain)for(const a of d.abilities||[])for(const e of a.effects||[])if(e.type==='damage')e.drain=true;
 if(r.expires==='never'){r.duration??='permanent';delete r.expires;}
 if(r.defaultTurns&&r.duration===undefined)r.duration=r.defaultTurns;
 d.rules=Object.fromEntries(Object.entries(r).filter(([key])=>basicRules.includes(key)&&key!=='defaultTurns'));
 if(effects.length)d.abilities=[...(d.abilities||[]),passive('while-active-'+(d.abilities||[]).length,...effects)];
 return d;
}
export const builtinStatuses=Object.fromEntries(rows.map(([id,name,description,kind,stats])=>[id,{id,name,description,kind,stats:stats||{},rules:{},abilities:[],...structuredClone(behaviour[id]||{})}]));
export const statusCodex={};
export const statusIds=[];
const statusAliases=new Map();
const statusSlug=value=>String(value||'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export function configureStatuses(definitions={}){
 for(const key of Object.keys(statusCodex))delete statusCodex[key];
 Object.assign(statusCodex,structuredClone(builtinStatuses));
 for(const [id,d]of Object.entries(definitions||{})){if(d?.removed){delete statusCodex[id];continue;}statusCodex[id]={...statusCodex[id],...migrateStatusDefinition(d),id};}
 for(const d of Object.values(statusCodex)){d.rules??={};d.abilities??=[];d.stats??={};}
 statusIds.splice(0,statusIds.length,...Object.keys(statusCodex));
 statusAliases.clear();for(const d of Object.values(statusCodex))for(const name of [d.id,d.name])statusAliases.set(statusSlug(name),d.id);
}
configureStatuses(database.statusDefinitions);
export const hasStatus=(card,id)=>(card?.statuses||[]).some(s=>s.id===id);
export const statusAmount=(card,id)=>(card?.statuses||[]).find(s=>s.id===id)?.amount||0;
export function statusStats(card){const stats={};for(const s of card.statuses||[])for(const [key,ratio]of Object.entries(statusCodex[s.id]?.stats||{}))stats[key]=(stats[key]||0)+ratio*s.amount;return stats;}
export const statusIdFromName=value=>statusAliases.get(statusSlug(value))||'';
// Basic settings (strength, duration) live in rules; behaviour lives in abilities.
export const statusRules=id=>statusCodex[id]?.rules||{};
const stacksOf=s=>Number(s?.amount)||0;
// Always-on actions of one active status, with per-stack amounts resolved.
export function statusPassives(status){const result=[];for(const a of statusCodex[status?.id]?.abilities||[])if(a.trigger==='while-active')for(const e of a.effects||[])result.push(e);return result;}
const scaled=(e,s)=>(Number(e.amount)||0)*(e.perStack?stacksOf(s):1);
const each=(card,fn)=>{for(const s of card?.statuses||[])for(const e of statusPassives(s))fn(e,s);};
export function statusHas(card,type){let found=false;each(card,e=>{if(e.type===type)found=true;});return found;}
export function statusPrevents(card,action){let found=false;each(card,e=>{if(e.type==='prevent-actions'&&(e.actions||[]).includes(action))found=true;});return found;}
export function statusPreventers(card,action){return (card?.statuses||[]).filter(s=>statusPassives(s).some(e=>e.type==='prevent-actions'&&(e.actions||[]).includes(action)));}
const matchesHit=(e,s,affinity)=>(!e.affinity||e.affinity===affinity)&&stacksOf(s)>=(Number(e.minStacks)||0);
// Extra (or reduced) damage an attack of this element deals to the card.
export function statusAttackDamage(card,affinity){let n=0;each(card,(e,s)=>{if(e.type==='attack-damage-taken'&&matchesHit(e,s,affinity))n+=scaled(e,s);});return n;}
// Statuses removed after an attack of this element hits (e.g. a discharge).
export function statusSpentByAttack(card,affinity){return (card?.statuses||[]).flatMap(s=>statusPassives(s).filter(e=>e.type==='attack-damage-taken'&&e.removeAfter&&matchesHit(e,s,affinity)).map(e=>({status:s,bonus:scaled(e,s)})));}
export function statusTransforms(card,affinity){return (card?.statuses||[]).flatMap(s=>statusPassives(s).filter(e=>e.type==='transform'&&(!e.affinity||e.affinity===affinity)&&statusCodex[e.id]).map(e=>({status:s,effect:e})));}
export function statusAttackApplies(card,affinity){const out=[];each(card,e=>{if(e.type==='attack-applies'&&statusCodex[e.id]&&(!e.affinity||e.affinity===affinity))out.push(e);});return out;}
export function statusGrowth(status){return statusPassives(status).find(e=>e.type==='grow')||null;}
export const statusElementBoost=(card,affinity)=>{let n=0;each(card,(e,s)=>{if(e.type==='element-buff'&&e.affinity===affinity)n+=scaled(e,s);});return n;};
export const statusKeptIds=id=>statusPassives({id}).filter(e=>e.type==='keep-effects').flatMap(e=>e.ids||[]);
export const statusKeeper=(card,id)=>(card?.statuses||[]).find(s=>s.id!==id&&statusKeptIds(s.id).includes(id))||null;
export const statusKept=(card,id)=>!!statusKeeper(card,id);
// How long an effect lasts when a card applies it: a number of turns, or 'permanent'
// (stays until another effect removes it). Cards may set their own turns for timed effects.
export function statusDuration(id){const r=statusRules(id);if(r.duration==='permanent'||r.expires==='never')return 'permanent';return Number.isInteger(r.duration)&&r.duration>0?r.duration:2;}
export const statusPermanent=status=>!!status?.permanent||statusDuration(status?.id)==='permanent';
export const statusMaxStacks=id=>Number(statusRules(id).maxStacks)||0;
// Abilities that are new or changed compared with the built-in rules; the
// built-in ones are already explained by the effect's own description.
export function addedStatusAbilities(id){const base=builtinStatuses[id]?.abilities||[],same=new Set(base.map(a=>JSON.stringify(a)));return (statusCodex[id]?.abilities||[]).filter(a=>!same.has(JSON.stringify(a)));}
// Plain sentences for an effect's basic settings (strength and duration).
export function statusRuleText(rules={}){
 const t=[];
 if(rules.noStacks)t.push('No strength: it is simply on or off.');else if(rules.maxStacks)t.push('Stacks add up, to a maximum of '+rules.maxStacks+'.');
 const duration=rules.duration==='permanent'||rules.expires==='never'?'permanent':Number.isInteger(rules.duration)?rules.duration:2;
 t.push(duration==='permanent'?'Permanent: stays until another effect removes it.':'Lasts '+duration+' turn'+(duration===1?'':'s')+' unless a card says otherwise'+(rules.expires==='start'?', counting down at the start of its turn after its turn effects.':'.'));
 return t;
}
