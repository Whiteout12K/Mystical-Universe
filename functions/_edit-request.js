// Bound request size before parsing editor JSON; callers must authorize first.
export async function readEditRequest(request,limit=250000){
 const reader=request.body?.getReader();if(!reader)throw Error('Missing edit.');
 let size=0,chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Object.assign(Error('Edit too large.'),{status:413});}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 const body=JSON.parse(new TextDecoder().decode(bytes));
 if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid edit request.');
 return body;
}
