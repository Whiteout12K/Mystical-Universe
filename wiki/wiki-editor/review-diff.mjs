// Line-based change groups; cap quadratic work for long or entirely rewritten pages.
export function wikiChanges(before,after){
 const lines=text=>String(text).replace(/\r\n?/g,'\n').trim().split('\n').map(line=>line.trimEnd());
 const a=lines(before),b=lines(after);let start=0,endA=a.length,endB=b.length;
 while(start<endA&&start<endB&&a[start]===b[start])start++;
 while(endA>start&&endB>start&&a[endA-1]===b[endB-1]){endA--;endB--;}
 const old=a.slice(start,endA),next=b.slice(start,endB);
 if(!old.length&&!next.length)return [];
 if(old.length*next.length>1000000)return [{line:start+1,removed:old,added:next}];
 const width=next.length+1,table=new Uint32Array((old.length+1)*width);
 for(let i=old.length-1;i>=0;i--)for(let j=next.length-1;j>=0;j--)table[i*width+j]=old[i]===next[j]?1+table[(i+1)*width+j+1]:Math.max(table[(i+1)*width+j],table[i*width+j+1]);
 const changes=[];let i=0,j=0,group;
 const add=(kind,line)=>{if(!group){group={line:start+i+1,removed:[],added:[]};changes.push(group);}group[kind].push(line);};
 while(i<old.length||j<next.length){
  if(i<old.length&&j<next.length&&old[i]===next[j]){group=null;i++;j++;}
  else if(i<old.length&&(j===next.length||table[(i+1)*width+j]>=table[i*width+j+1])){add('removed',old[i]);i++;}
  else{add('added',next[j]);j++;}
 }
 return changes;
}
