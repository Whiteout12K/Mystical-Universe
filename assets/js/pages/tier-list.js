const DATA_PATH="/images/mlg-assets/data-character.json",$=s=>document.querySelector(s),
defaultNames=["S","A","B","C","D","F","G","H","I","J"],
defaultColors=["#e96b6b","#e39b63","#e2c45f","#89bc70","#63aaa5","#7184b5","#876faa","#a96f9d","#826f72","#66666b"],
rarityColors={c:"#777",un:"#83c76a",r:"#5555ff",sr:"#bb55ff",ssr:"#ffb733",ur:"#ff5555",lr:"#e8b9d2"};

let characters={},dragId=null,selectedId=null,tierSerial=0;

const esc=MLPage.escapeHTML,
rarityClass=r=>(r=String(r||"c").toLowerCase(),rarityColors[r]?r:"c"),
rarityColor=r=>rarityColors[rarityClass(r)],
getCharacters=d=>Object.fromEntries(Object.entries(d||{}).filter(([id,c])=>/^c\d+$/i.test(id)&&c?.id)),
charNumber=id=>+(String(id).match(/\d+/)?.[0]||0);

function makeTier(name,color){
 const wrap=document.createElement("div"),row=document.createElement("div");
 wrap.className="tier-wrapper";
 row.className="tier-row";
 row.dataset.tier=++tierSerial;
 row.style.setProperty("--tier",color);
 wrap.style.setProperty("--tier",color);

 row.innerHTML=`<div class="tier-label"><div class="tier-name" contenteditable="true" spellcheck="false">${esc(name)}</div></div><div class="tier-drop" data-drop="tier"></div>`;
 wrap.appendChild(row);

 const tools=document.createElement("div");
 tools.className="tier-tools";
 tools.innerHTML=`<label class="color-wrap" title="Tier color"><input class="tier-color" type="color" value="${esc(color)}"></label><button class="tier-delete" type="button" title="Delete tier">×</button>`;
 wrap.appendChild(tools);

 bindDrop(row.querySelector(".tier-drop"));

 tools.querySelector(".tier-color").addEventListener("input",e=>{
  row.style.setProperty("--tier",e.target.value);
  wrap.style.setProperty("--tier",e.target.value)
 });

 tools.querySelector(".tier-delete").addEventListener("click",()=>{
  if(document.querySelectorAll(".tier-row").length<=2)return;
  [...row.querySelectorAll(".character-card")].forEach(c=>$("#unranked").appendChild(c));
  wrap.remove();
  $("#tier-count").value=document.querySelectorAll(".tier-row").length;
  updateCount()
 });

 return wrap
}

function setTierCount(count){
 count=Math.max(2,Math.min(10,+count||6));
 const list=$("#tier-list");
 let rows=[...list.querySelectorAll(".tier-wrapper")];

 while(rows.length<count){
  const i=rows.length;
  list.appendChild(makeTier(defaultNames[i]||`Tier ${i+1}`,defaultColors[i]||"#777777"));
  rows=[...list.querySelectorAll(".tier-wrapper")]
 }

 while(rows.length>count){
  const wrap=rows.pop();
  [...wrap.querySelectorAll(".character-card")].forEach(c=>$("#unranked").appendChild(c));
  wrap.remove()
 }

 $("#tier-count").value=count;
 updateCount()
}

function characterCard(id,c){
 const b=document.createElement("button"),r=rarityClass(c.rarity);
 b.type="button";
 b.className=`character-card rarity-${r}`;
 b.dataset.character=id;
 b.draggable=true;
 b.title=`${c.name||id} — ${String(c.rarity||"C").toUpperCase()}`;
 b.style.setProperty("--rarity-glow",`${rarityColor(r)}70`);

 b.innerHTML=c.profile_image?`<img class="character-image" src="${esc(c.profile_image)}" alt="${esc(c.name)}" draggable="false">`:"";

 b.addEventListener("dragstart",()=>{
  dragId=id;selectedId=null;clearSelected();b.classList.add("dragging")
 });

 b.addEventListener("dragend",()=>{
  dragId=null;b.classList.remove("dragging");
  document.querySelectorAll(".drag-over").forEach(x=>x.classList.remove("drag-over"));
  updateCount()
 });

 b.addEventListener("click",e=>{
  if(e.detail===0)return;
  if(selectedId===id){selectedId=null;b.classList.remove("selected");return}
  clearSelected();selectedId=id;b.classList.add("selected")
 });

 return b
}

function clearSelected(){
 document.querySelectorAll(".character-card.selected").forEach(x=>x.classList.remove("selected"))
}

function moveCharacter(id,target,before=null){
 const card=document.querySelector(`.character-card[data-character="${CSS.escape(id)}"]`);
 if(!card||!target)return;
 before&&before!==card?target.insertBefore(card,before):target.appendChild(card);
 selectedId=null;clearSelected();updateCount()
}

function getInsertBefore(zone,x,y){
 const cards=[...zone.querySelectorAll(".character-card:not(.dragging)")];
 if(!cards.length)return null;

 for(const c of cards){
  const r=c.getBoundingClientRect(),midX=r.left+r.width/2,midY=r.top+r.height/2;
  if(y<r.bottom&&y<midY+5)return x<midX?c:c.nextElementSibling
 }

 return null
}

function bindDrop(zone){
 zone.addEventListener("dragover",e=>{
  e.preventDefault();
  zone.classList.add("drag-over");
  if(!dragId)return;

  const dragged=document.querySelector(`.character-card[data-character="${CSS.escape(dragId)}"]`);
  if(!dragged)return;

  const before=getInsertBefore(zone,e.clientX,e.clientY);
  before&&before!==dragged?zone.insertBefore(dragged,before):zone.appendChild(dragged)
 });

 zone.addEventListener("dragleave",e=>{
  if(!zone.contains(e.relatedTarget))zone.classList.remove("drag-over")
 });

 zone.addEventListener("drop",e=>{
  e.preventDefault();
  zone.classList.remove("drag-over");
  if(dragId)moveCharacter(dragId,zone)
 });

 zone.addEventListener("click",e=>{
  if(!selectedId||e.target.closest(".character-card"))return;
  moveCharacter(selectedId,zone)
 })
}

function renderCharacters(){
 const box=$("#unranked");
 box.innerHTML="";

 Object.entries(characters)
 .sort((a,b)=>charNumber(a[0])-charNumber(b[0]))
 .forEach(([id,c])=>box.appendChild(characterCard(id,c)));

 updateCount()
}

function updateCount(){
 const n=$("#unranked").querySelectorAll(".character-card").length;
 $("#unranked-count").textContent=`${n} ${n===1?"Character":"Characters"}`
}

function resetList(){
 document.querySelectorAll(".character-card").forEach(c=>$("#unranked").appendChild(c));
 selectedId=null;dragId=null;clearSelected();
 $("#tier-title").textContent="Mystical Legends Character Tier List";

 [...document.querySelectorAll(".tier-wrapper")].forEach((wrap,i)=>{
  const row=wrap.querySelector(".tier-row"),color=defaultColors[i]||"#777777";
  row.querySelector(".tier-name").textContent=defaultNames[i]||`Tier ${i+1}`;
  row.style.setProperty("--tier",color);
  wrap.style.setProperty("--tier",color);
  wrap.querySelector(".tier-color").value=color
 });

 updateCount()
}

async function waitImages(root){
 await Promise.all([...root.querySelectorAll("img")].map(img=>
  img.complete?Promise.resolve():new Promise(r=>{img.onload=img.onerror=r})
 ))
}

async function exportTierList(){
 const btn=$("#export-list"),area=$("#export-area"),shell=$("#export-shell"),old=btn.textContent;
 btn.disabled=true;
 btn.textContent="Exporting...";

 try{
  if(typeof html2canvas!=="function")throw Error("html2canvas failed to load");

  selectedId=null;
  clearSelected();
  shell.classList.add("exporting");

  await waitImages(area);
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));

  const canvas=await html2canvas(area,{
   backgroundColor:"#100e0f",
   scale:2,
   useCORS:true,
   allowTaint:false,
   logging:false,
   width:area.scrollWidth,
   height:area.scrollHeight,
   windowWidth:Math.max(document.documentElement.clientWidth,area.scrollWidth),
   windowHeight:Math.max(document.documentElement.clientHeight,area.scrollHeight)
  });

  const title=($("#tier-title").textContent.trim()||"mlg-tier-list")
  .replace(/[<>:"/\\|?*\x00-\x1F]/g,"")
  .replace(/\s+/g,"-")
  .toLowerCase();

  const a=document.createElement("a");
  a.download=`${title}.png`;
  a.href=canvas.toDataURL("image/png");
  a.click()
 }catch(e){
  console.error(e);
  alert("Unable to export the tier list image.")
 }finally{
  shell.classList.remove("exporting");
  btn.disabled=false;
  btn.textContent=old
 }
}

$("#tier-count").addEventListener("change",e=>setTierCount(e.target.value));

$("#add-tier").addEventListener("click",()=>{
 const n=document.querySelectorAll(".tier-row").length;
 if(n<10)setTierCount(n+1)
});

$("#reset-list").addEventListener("click",resetList);
$("#export-list").addEventListener("click",exportTierList);

document.addEventListener("keydown",e=>{
 if(e.key==="Escape"){selectedId=null;clearSelected()}
});

async function init(){
 setTierCount(5);
 bindDrop($("#unranked"));

 try{
  const r=await fetch(DATA_PATH,{cache:"no-cache"});
  if(!r.ok)throw Error(`HTTP ${r.status}`);

  characters=getCharacters(await r.json());
  renderCharacters()
 }catch(e){
  console.error(e);
  $("#unranked").innerHTML='<div class="loading">Unable to load characters.</div>'
 }
}

init();
