export function matchFeedback(game){
 return {turns:game.turn,complete:!!game.metricsComplete,players:game.players.map((p,index)=>({name:p.name,...(game.metrics?.[index]||{}),unusedMana:Object.values(p.mana||{}).reduce((n,v)=>n+v,0)}))};
}
export function feedbackView(game,{node}){
 const result=matchFeedback(game),section=node('section','tcg-match-feedback'),grid=node('div','tcg-feedback-players');section.append(node('h3','','Match Feedback'),node('p','',result.turns+' turn'+(result.turns===1?'':'s')+' played. '+(!result.complete?'Older saves may have incomplete totals.':'')));
 for(const p of result.players){const card=node('section','tcg-feedback-player'),list=node('dl');card.append(node('h4','',p.name));for(const [label,key]of [['Attacks declared','attacks'],['HP lost','damageTaken'],['HP restored','healing'],['Shield absorbed','shield'],['Cards drawn after opening','drawn'],['Mana remaining','unusedMana']])list.append(node('dt','',label),node('dd','',p[key]===undefined?'—':String(p[key])));card.append(list);grid.append(card);}
 const exportButton=node('button','','Download Summary');exportButton.type='button';exportButton.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='mystical-legends-match-summary.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};section.append(grid,exportButton);return section;
}
