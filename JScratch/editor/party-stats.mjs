import {PARTY_STAT_GROUPS,PARTY_ELEMENTS,PARTY_STAT_KEYS} from '../../data/party-stat-catalog.mjs';
import {DATA_PATHS,characterKey,computeCharacterStats,getCharacterInfo} from '../../data/character-stats.mjs';
import {createInitialData,ensureActiveTeam} from '../../data/player-registration.mjs';
import {loadEditorPlayerSave} from './player-data-keys.mjs';

const number=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const signed=new Intl.NumberFormat(undefined,{maximumFractionDigits:2,signDisplay:'exceptZero'});
const knownKeys=new Set(PARTY_STAT_KEYS);
const sourceLabel={live:'Live preview',paused:'Paused preview',stopped:'Stopped preview',saved:'Saved profile',guest:'Guest baseline'};
const el=(tag,className,value)=>{
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(value!==undefined)node.textContent=value;
    return node;
};
const titleCase=value=>String(value).replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const statText=(value,percent=false)=>Number.isFinite(value)?number.format(value)+(percent?'%':''):'—';
const effectTime=seconds=>seconds===null?'Until removed':seconds>=60?
    Math.floor(Math.ceil(seconds)/60)+':'+String(Math.ceil(seconds)%60).padStart(2,'0'):
    (seconds<10?Math.ceil(seconds*10)/10:Math.ceil(seconds))+'s';

export function partyStatDelta(base,modified,percent=false){
    if(!Number.isFinite(base)||!Number.isFinite(modified)||Math.abs(base-modified)<1e-7)return {text:'—',direction:''};
    const diff=modified-base;
    const text=percent?signed.format(diff)+' pp':base>0?signed.format(diff/base*100)+'%':signed.format(diff);
    return {text,direction:diff>0?'up':'down'};
}

function portrait(node,path,label,className){
    const fallback=el('span',className,String(label).split(/\s+/).slice(0,2).map(word=>word[0]).join('')||'?');
    fallback.setAttribute('aria-hidden','true');
    node.append(fallback);
    // Only content images from this project belong in the editor preview.
    if(!/^\/images\/[^\s<>"']+$/.test(path??''))return;
    const image=el('img',className);image.alt='';image.src=path;image.decoding='async';image.hidden=true;
    image.addEventListener('load',()=>{image.hidden=false;fallback.hidden=true;},{once:true});
    image.addEventListener('error',()=>image.remove(),{once:true});
    node.append(image);
}

let databaseRequest;
async function loadBaseline(){
    databaseRequest??=Promise.all(Object.entries(DATA_PATHS).map(async([key,url])=>{
        const response=await fetch(url);
        if(!response.ok)throw new Error('Could not load the party stat data.');
        return [key,await response.json()];
    })).then(Object.fromEntries).catch(error=>{databaseRequest=null;throw error;});
    const [dbs,saved]=await Promise.all([databaseRequest,loadEditorPlayerSave()]);
    const data=ensureActiveTeam(saved?.data??createInitialData()),team=data.active_team;
    const slots=[...team.main.slice(0,3).map((id,i)=>[id,'Main '+(i+1)]),...team.support.slice(0,1).map(id=>[id,'Support'])];
    const members=[];
    for(const [id,slot] of slots){
        if(id==null||id==='')continue;
        let key;try{key=characterKey(id);}catch{continue;}
        const info=getCharacterInfo(dbs.character,key);
        if(!info.name)continue;
        const stats=computeCharacterStats(dbs,data,key);
        members.push({id:key,slot,name:stats.name,level:stats.level,portrait:info.profile_image,affinity:info.affinity,
            active:false,base:stats.stats,modified:null,current:{},effects:[]});
    }
    return {state:saved?'saved':'guest',members};
}

function effectList(member,catalog){
    const section=el('section','party-section');
    section.append(el('h3','', 'Active effects'));
    if(!member.modified){
        section.append(el('p','party-muted','Run the game to see applied effects and modified stats.'));
    }else if(!member.effects.length){
        section.append(el('p','party-muted','No active effects'));
    }else{
        const list=el('ul','party-effects');
        for(const effect of member.effects){
            const badge=el('li','party-effect');
            badge.dataset.kind=String(effect.type).toLowerCase().includes('debuff')?'debuff':'buff';
            const description=catalog?.[effect.id]?.description;
            const textDescription=description?new DOMParser().parseFromString(description,'text/html').body.textContent?.trim():'';
            const descriptionLine=[effect.type,effect.source&&'From '+effect.source,effectTime(effect.seconds)].filter(Boolean).join(' · ');
            badge.title=textDescription?descriptionLine+'\n'+textDescription:descriptionLine;
            portrait(badge,effect.icon,effect.name,'party-effect-icon');
            const text=el('span','party-effect-text');
            text.append(el('strong','',effect.name),el('small','',(effect.stacks>1?'×'+effect.stacks+' · ':'')+effectTime(effect.seconds)));
            badge.append(text);list.append(badge);
        }
        section.append(list);
    }
    return section;
}
function tableHead(table,titles){
    const row=el('tr');
    for(const title of titles){const header=el('th','',title);header.scope='col';row.append(header);}
    const head=el('thead');head.append(row);table.append(head);
}
function statGroup(member,group){
    const section=el('section','party-section'),heading=el('h3','',group.title);
    section.append(heading);
    const table=el('table','party-table');
    table.setAttribute('aria-label',group.title);
    tableHead(table,['Stat','Base','Modified','Change']);
    const body=el('tbody');
    for(const spec of group.rows){
        const row=el('tr'),label=el('th','',spec.label);
        label.scope='row';
        if(spec.resource&&member.modified)label.append(el('small','','Current '+statText(member.current[spec.key])));
        const base=member.base[spec.key]??0,modified=member.modified?.[spec.key];
        const delta=partyStatDelta(base,modified,spec.percent),change=el('td','party-change',delta.text);
        if(delta.direction)change.dataset.direction=delta.direction;
        row.append(label,el('td','party-base',statText(base,spec.percent)),el('td','party-modified',statText(modified,spec.percent)),change);
        body.append(row);
    }
    table.append(body);section.append(table);
    return section;
}
function elementGroup(member){
    const section=el('section','party-section'),table=el('table','party-table party-elements');
    table.setAttribute('aria-label','Elemental stats');
    section.append(el('h3','','Elemental stats'));
    tableHead(table,['Element','Resistance / Weakness','Damage bonus']);
    const body=el('tbody');
    for(const element of PARTY_ELEMENTS){
        const row=el('tr'),label=el('th'),dot=el('span','party-element-dot');
        label.scope='row';dot.style.backgroundColor=element.color;
        label.append(dot,document.createTextNode(element.label));row.append(label);
        for(const suffix of ['_resistance','_damage']){
            const key=element.id+suffix;
            const base=member.base[key]??(element.id==='shadow'?member.base['dark'+suffix]:0)??0;
            const live=member.modified?.[key]??0;
            const cell=el('td','party-element-value',statText(member.modified?live:base,true));
            if(member.modified){
                cell.append(el('small','','Base '+statText(base,true)));
                const direction=partyStatDelta(base,live,true).direction;
                if(direction)cell.dataset.direction=direction;
            }
            row.append(cell);
        }
        body.append(row);
    }
    table.append(body);
    section.append(table,el('p','party-muted','Negative resistance means weakness. Reactions use their parent element’s stats.'));
    return section;
}

export function setupPartyStats(button,popup,getCatalog){
    const source=popup.querySelector('[data-source]'),party=popup.querySelector('[data-members]'),details=popup.querySelector('[data-details]');
    let baseline,live,selected,channel,requestId=0,interval,deadline=0, baselineRequest;
    let rosterSignature='',memberSignature='',hoverTimer,leaveTimer,pinned=false;
    const displayed=()=>live?.members.length?live:baseline;
    const showMessage=text=>{
        party.replaceChildren();rosterSignature=memberSignature='';
        details.replaceChildren(el('p','party-empty',text));
    };
    function render(){
        if(popup.hidden)return;
        const snapshot=displayed();
        if(!snapshot){
            source.textContent=channel?'Connecting…':'';
            showMessage('Loading party stats…');
            return;
        }
        source.textContent=sourceLabel[snapshot.state]??'';
        source.dataset.state=snapshot.state;
        const slots=snapshot.members;
        if(!slots.length){showMessage('The active team has no characters.');return;}
        const member=slots.find(item=>item.slot===selected)??slots.find(item=>item.active)??slots[0];
        selected=member.slot;
        const roster=JSON.stringify(slots.map(({id,name,slot,portrait:img,active})=>[id,name,slot,img,active]));
        if(roster!==rosterSignature){
            rosterSignature=roster;party.replaceChildren();
            for(const item of slots){
                const tab=el('button','party-member');
                tab.type='button';tab.dataset.slot=item.slot;
                tab.setAttribute('aria-label',item.name+', '+item.slot+(item.active?', on field':''));
                portrait(tab,item.portrait,item.name,'party-portrait');
                const caption=el('span','party-member-caption');
                caption.append(el('strong','',item.name),el('small','',item.slot+(item.active?' · On field':'')));
                tab.append(caption);
                tab.addEventListener('click',()=>{selected=item.slot;details.scrollTop=0;render();});
                party.append(tab);
            }
        }
        for(const tab of party.children)tab.setAttribute('aria-pressed',String(tab.dataset.slot===selected));
        // Keep selection, keyboard focus and scroll position while live effects tick.
        const signature=JSON.stringify({...member,effects:member.effects.map(effect=>({...effect,time:effectTime(effect.seconds),seconds:null}))});
        if(signature===memberSignature)return;
        memberSignature=signature;
        const scroll=details.scrollTop,hero=el('header','party-character');
        const identity=el('div');identity.append(el('h3','',member.name));
        const affinity=Array.isArray(member.affinity)?member.affinity.join(' · '):member.affinity;
        identity.append(el('p','party-muted',['Lv. '+member.level,affinity].filter(Boolean).join(' · ')));
        hero.append(identity);
        const additions=[...new Set([...Object.keys(member.base),...Object.keys(member.modified??{})])]
            .filter(key=>!knownKeys.has(key)&&!/(?:_damage|_resistance)$/.test(key))
            .map(key=>({key,label:titleCase(key)}));
        const groups=[...PARTY_STAT_GROUPS];
        if(additions.length)groups.push({title:'Additional stats',rows:additions});
        details.replaceChildren(hero,effectList(member,getCatalog()),...groups.map(group=>statGroup(member,group)),elementGroup(member));
        details.scrollTop=scroll;
    }
    function refreshBaseline(){
        if(baselineRequest)return;
        baselineRequest=loadBaseline().then(snapshot=>{baseline=snapshot;render();}).catch(()=>{
            if(!live&&!baseline&&!popup.hidden)showMessage('Party stats could not load. Open the panel again to retry.');
        }).finally(()=>{baselineRequest=null;});
    }
    function poll(){
        if(popup.hidden||document.hidden||!channel)return;
        if(deadline&&Date.now()-deadline>2200&&live){live=null;render();}
        if(!deadline)deadline=Date.now();
        channel.postMessage({type:'party-stats',requestId:++requestId});
    }
    function open(){
        clearTimeout(leaveTimer);
        if(!popup.hidden)return;
        button.setAttribute('aria-expanded','true');
        popup.hidden=false;deadline=0;
        refreshBaseline();render();poll();
        interval=setInterval(poll,750);
    }
    function close(focus=false){
        clearTimeout(hoverTimer);clearTimeout(leaveTimer);clearInterval(interval);
        button.setAttribute('aria-expanded','false');
        popup.hidden=true;pinned=false;deadline=0;
        if(focus)button.focus();
    }
    const delayedClose=()=>{if(!pinned)leaveTimer=setTimeout(()=>{if(!popup.contains(document.activeElement))close();},300);};
    button.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')hoverTimer=setTimeout(open,280);});
    button.addEventListener('pointerleave',()=>{clearTimeout(hoverTimer);delayedClose();});
    popup.addEventListener('pointerenter',()=>clearTimeout(leaveTimer));
    popup.addEventListener('pointerleave',delayedClose);
    button.addEventListener('click',()=>{
        if(pinned){close();return;}
        pinned=true;open();popup.querySelector('[data-close]').focus();
    });
    popup.querySelector('[data-close]').addEventListener('click',()=>close(true));
    document.addEventListener('pointerdown',event=>{if(!popup.contains(event.target)&&!button.contains(event.target))close();});
    window.addEventListener('keydown',event=>{if(event.key==='Escape'&&!popup.hidden)close(true);});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});
    window.addEventListener('pagehide',()=>{close();channel?.close();});
    return function connect(session){
        channel?.close();live=null;deadline=0;
        if(typeof BroadcastChannel==='undefined')return;
        channel=new BroadcastChannel('jscratch-inspector:'+session);
        channel.onmessage=({data})=>{
            if(data?.type==='closed'){deadline=0;live=null;render();return;}
            if(data?.type!=='party-stats'||data.requestId!==requestId)return;
            deadline=0;
            live=data.snapshot?.members?.length?data.snapshot:null;
            render();
        };
        render();poll();
    };
}
