import {computeCharacterStats,DATA_PATHS,getCharacterInfo,STAT_ORDER,rankingStatKeys} from '../../data/character-stats.mjs';

const reply=(payload,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'no-store'}});
const parseBuild=value=>{try{const build=JSON.parse(value);return build&&typeof build==='object'&&!Array.isArray(build)?build:{};}catch{return {};}};

// Equal weight for each displayed stat: rank every build by its average stat percentile.
function overallRanking(builds,keys){
 const total=builds.length;
 if(total<2||!keys.length)return null;
 const scores=new Float64Array(total),indices=builds.map((_,index)=>index);
 for(const key of keys){
  const value=index=>builds[index][key]??0;
  indices.sort((a,b)=>value(a)-value(b));
  for(let start=0;start<total;){
   let end=start+1;
   while(end<total&&Math.abs(value(indices[end])-value(indices[start]))<=1e-8)end++;
   const midRank=(start+end-1)/2;
   for(let i=start;i<end;i++)scores[indices[i]]+=midRank;
   start=end;
  }
 }
 let rank=1,tied=0;
 for(const score of scores){if(score>scores[0])rank++;else if(score===scores[0])tied++;}
 return {rank,total,topPercent:100*rank/total,tied};
}

export async function onRequestGet({request,env}){
 const {searchParams:params}=new URL(request.url),key=params.get('character')||'',username=params.get('username')||'';
 if(!/^c[1-9]\d{0,3}[a-z]?$/.test(key)||!username||username.length>32)return reply({error:'Invalid character or profile.'},400);
 let reference;
 try{reference=JSON.parse(params.get('stats')||'{}');}catch{return reply({error:'Invalid stats.'},400);}
 if(!reference||typeof reference!=='object'||Array.isArray(reference)||Object.keys(reference).some(k=>!STAT_ORDER.includes(k)||!Number.isFinite(reference[k])))return reply({error:'Invalid stats.'},400);
 if(!env.DB||!env.ASSETS)return reply({error:'Rankings database unavailable.'},503);
 try{
  const dbs=Object.fromEntries(await Promise.all(Object.entries(DATA_PATHS).map(async ([name,path])=>{
   const response=await env.ASSETS.fetch(new URL(path,request.url));
   if(!response.ok)throw Error('Stat catalog unavailable');
   return [name,await response.json()];
  })));
  const info=getCharacterInfo(dbs.character,key);
  if(!info.base_stats)return reply({error:'Character stats unavailable.'},404);
  const baseKey=key.replace(/[a-z]$/,''),alter=baseKey!==key;
  const ownerPath=alter?'$.c_alter_owned.'+key:'$.c_owned['+(Number(key.slice(1))-1)+']';
  // Only read the selected character's saved build, not account details or entire saves.
  const {results=[]}=await env.DB.prepare(`
   WITH profiles AS (SELECT CASE WHEN json_valid(save_data) THEN save_data ELSE '{}' END AS data
     FROM users WHERE username <> ?)
   SELECT json_extract(data, ?) AS build, json_extract(data, ?) AS base_build
   FROM profiles WHERE CAST(COALESCE(json_extract(data, ?), json_extract(data, ?), 0) AS REAL) > 0
  `).bind(username,'$.'+key,'$.'+baseKey,ownerPath,alter?'$.'+key+'.owned':ownerPath).all();
  const keys=STAT_ORDER.filter(k=>Object.hasOwn(reference,k)),totals=Object.fromEntries(keys.map(k=>[k,{sum:0,below:0,tied:0}]));
  const rankingKeys=rankingStatKeys(info),canRank=rankingKeys.every(k=>Object.hasOwn(reference,k)),builds=[reference];
  let count=0;
  for(const row of results){
   const build=parseBuild(row.build),base=parseBuild(row.base_build);
   let stats;
   try{stats=computeCharacterStats(dbs,{[baseKey]:base,[key]:build},key).stats;}catch{continue;}
   if(keys.some(k=>!Number.isFinite(stats[k]??0)))continue;
   count++;
   if(canRank)builds.push(Object.fromEntries(rankingKeys.map(k=>[k,stats[k]??0])));
   for(const k of keys){
    const value=stats[k]??0,stat=totals[k],target=reference[k];
    stat.sum+=value;
    if(Math.abs(value-target)<=1e-8)stat.tied++;
    else if(value<target)stat.below++;
   }
  }
  return reply({count,overall:canRank?overallRanking(builds,rankingKeys):null,stats:Object.fromEntries(keys.map(k=>[k,{
   average:count?totals[k].sum/count:null,
   percentile:count?100*(totals[k].below+totals[k].tied/2)/count:null
  }]))});
 }catch(error){console.error('Rankings unavailable:',error);return reply({error:'Rankings database unavailable.'},503);}
}
