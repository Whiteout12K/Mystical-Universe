import {elements} from './elements.js';
// Every mana color, colorless first.
export const manaColors=elements;
const validMap=value=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.entries(value).every(([key,n])=>manaColors.includes(key)&&Number.isInteger(n)&&n>=0);
export function paymentPlan(pool,cost={},chosen=null){
 if(!validMap(pool)||!validMap(cost))return null;
 const payment={};
 if(chosen!==null){
  if(!validMap(chosen))return null;
  for(const color of manaColors){const n=chosen[color]||0;if(n>(pool[color]||0)||color!=='colorless'&&n<(cost[color]||0))return null;if(n)payment[color]=n;}
  if(Object.values(payment).reduce((a,b)=>a+b,0)!==Object.values(cost).reduce((a,b)=>a+b,0))return null;
 }else{
  for(const color of manaColors)if(color!=='colorless'&&cost[color]){if((pool[color]||0)<cost[color])return null;payment[color]=cost[color];}
  let generic=cost.colorless||0;
  for(const color of manaColors){const amount=Math.min(generic,(pool[color]||0)-(payment[color]||0));if(amount>0)payment[color]=(payment[color]||0)+amount;generic-=amount;}
  if(generic)return null;
 }
 return{payment,remaining:Object.fromEntries(Object.entries(pool).map(([color,n])=>[color,n-(payment[color]||0)]))};
}
// Preserve colors needed by other cards; colorless is always spent first.
export function preferredPayment(pool,cost,costs=[]){
 const plan=paymentPlan(pool,cost);if(!plan)return null;
 const payment={};for(const color of manaColors)if(color!=='colorless'&&cost[color])payment[color]=cost[color];
 const demand=color=>costs.reduce((n,c)=>n+(c?.[color]||0),0);
 const order=[...manaColors].sort((a,b)=>a===b?0:a==='colorless'?-1:b==='colorless'?1:demand(a)-demand(b));let generic=cost.colorless||0;
 for(const color of order){const n=Math.min(generic,(pool[color]||0)-(payment[color]||0));if(n>0)payment[color]=(payment[color]||0)+n;generic-=n;}
 return payment;
}
