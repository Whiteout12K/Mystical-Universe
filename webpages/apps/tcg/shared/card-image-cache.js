// Share rendered faces, prioritize opened cards, and skip abandoned work.
export class CardImageCache{
 constructor(render,{limit=24,timeout=12000,revoke=url=>URL.revokeObjectURL(url)}={}){
  this.render=render;this.timeout=timeout;this.limit=limit;this.revoke=revoke;this.entries=new Map();this.jobs=[];this.running=false;
 }
 dispose(value){if(value.evicted&&!value.images.size&&value.url?.startsWith('blob:')){this.revoke(value.url);value.url='';}}
 peek(key){return this.entries.get(key);}
 async prepare(key){const consumer={},value=this.get(key,consumer,{priority:true});try{return await value.promise;}finally{this.release(value,consumer);}}
 async drain(){
  if(this.running)return;this.running=true;
  try{while(this.jobs.length){
   const job=this.jobs.shift();job.value.job=null;
   if(!job.value.images.size){job.reject(Error('Card render no longer needed.'));continue;}
   const controller=new AbortController();let timer,expired=false;
   const rendering=Promise.resolve().then(()=>this.render(job.key,{signal:controller.signal}));
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;controller.abort();reject(Error('Card render timed out.'));},this.timeout);});
   rendering.then(url=>{if(expired&&url?.startsWith('blob:'))this.revoke(url);}).catch(()=>{});
   try{job.resolve(await Promise.race([rendering,deadline]));}catch(error){job.reject(error);}finally{clearTimeout(timer);}
  }}finally{this.running=false;}
 }
 get(key,image,{priority=false}={}){
  let value=this.entries.get(key);
  if(value)this.entries.delete(key);
  else{
   value={url:'',evicted:false,images:new Set(),job:null};
   const pending=new Promise((resolve,reject)=>{value.job={key,value,resolve,reject};});
   value.promise=pending.then(url=>{value.url=url;this.dispose(value);return url;});
   value.promise.catch(()=>{if(this.entries.get(key)===value)this.entries.delete(key);});
   this.jobs.push(value.job);
  }
  value.images.add(image);this.entries.set(key,value);
  if(priority&&value.job){const index=this.jobs.indexOf(value.job);if(index>0)this.jobs.unshift(...this.jobs.splice(index,1));}
  queueMicrotask(()=>this.drain());
  while(this.entries.size>this.limit){const [oldKey,old]=this.entries.entries().next().value;this.entries.delete(oldKey);old.evicted=true;old.promise.then(()=>this.dispose(old)).catch(()=>{});}
  return value;
 }
 release(value,image){value.images.delete(image);this.dispose(value);}
}
