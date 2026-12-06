import {catalog} from '../shared/cards.js';
import {exportCardPNG} from '../shared/card-image.js';
import {cardRenderKey,publishedCardPath} from '../shared/card-render-key.js';
import {cardThemeVersion} from '../shared/card-theme.js';
import {zipFiles} from './export-zip.js';
const start=document.querySelector('button'),status=document.querySelector('[role=status]');
if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){start.remove();status.textContent='This asset builder runs only on localhost.';}else start.onclick=async()=>{
 start.disabled=true;const files=[],cards=Object.values(catalog),manifest={version:cardThemeVersion,cards:{}};let count=0;
 try{for(const card of cards){manifest.cards[card.id]={key:cardRenderKey(card),files:[]};for(const scale of [1,2]){status.textContent='Rendering '+(++count)+' / '+cards.length*2+' · '+card.name+' · '+scale+'×';const url=await exportCardPNG(card,scale);try{const response=await fetch(url),blob=await response.blob();if(blob.type!=='image/png')throw Error('A card did not produce a PNG.');const path=publishedCardPath(card,scale).split('/').pop(),data=new Uint8Array(await blob.arrayBuffer());files.push({name:'rendered/'+path,data});manifest.cards[card.id].files.push({path,width:446*scale,height:618*scale,bytes:data.length});}finally{URL.revokeObjectURL(url);}}}
 files.push({name:'rendered/manifest.json',data:new TextEncoder().encode(JSON.stringify(manifest,null,2)+'\n')});const zip=zipFiles(files),link=document.createElement('a'),url=URL.createObjectURL(zip);link.href=url;link.download='tcg-rendered-cards.zip';link.textContent='Download rendered card images';document.body.append(link);link.click();status.textContent='Finished · '+count+' PNGs · '+Math.round(zip.size/1048576*10)/10+' MB';setTimeout(()=>URL.revokeObjectURL(url),60000);
 }catch(error){status.textContent='Render failed: '+error.message;start.disabled=false;}
};
