// Layout is independent of source formatting and never changes script order.
const finite=Number.isFinite;
function fingerprint(text){let a=2166136261,b=5381;for(let i=0;i<text.length;i++){const code=text.charCodeAt(i);a=Math.imul(a^code,16777619);b=Math.imul(b,33)^code;}return text.length+':'+(a>>>0).toString(16)+':'+(b>>>0).toString(16);}
const normalizedFingerprint=value=>typeof value==='string'&&value.startsWith('{')?fingerprint(value):value;
export function blockIdentity(block){
    const child=block.getInputTargetBlock?.('ARG0');
    return child?.type==='js_expression'?String(child.getFieldValue('VALUE')):block.type==='js_code'?block.getFieldValue('CODE'):'';
}
export function scriptColumns(blocks){
    let column=null;
    return blocks.map(block=>{
        const marker=block.getCommentText?.()?.match(/^\s*\/\/\s*@column\s+([^\r\n]+)$/m);
        if(marker)column=marker[1].trim();
        return column;
    });
}
export function capturePositions(workspace,bridge){
    return workspace.getTopBlocks(false).map((block,index)=>{
        const {x,y}=block.getRelativeToSurfaceXY();let signature=null;try{signature=fingerprint(JSON.stringify(bridge.fromBlock(block)));}catch{}
        return {type:block.type,identity:blockIdentity(block),fingerprint:signature,index,x,y};
    });
}
export function statePositions(state){
    return (Array.isArray(state?.blocks?.blocks)?state.blocks.blocks:[]).filter(b=>finite(b.x)&&finite(b.y)).map((b,index)=>({type:b.type,identity:String((b.inputs?.ARG0?.block??b.inputs?.ARG0?.shadow)?.fields?.VALUE??b.fields?.CODE??''),fingerprint:null,index,x:b.x,y:b.y}));
}
export function restorePositions(workspace,bridge,positions){
    const saved=(Array.isArray(positions)?positions:[]).filter(p=>typeof p.type==='string'&&finite(p.x)&&finite(p.y)),blocks=workspace.getTopBlocks(false),now=capturePositions(workspace,bridge),used=new Set(),matched=new Map();
    // Reserve exact matches before fallback matches, so a newly inserted script
    // cannot steal the position of an unchanged script later in the file.
    for(const match of [(a,b)=>a.fingerprint&&a.fingerprint===normalizedFingerprint(b.fingerprint),(a,b)=>a.type===b.type&&a.identity===b.identity,(a,b)=>a.type===b.type]){
        now.forEach((position,index)=>{if(matched.has(index))return;const candidates=saved.map((value,i)=>({value,i})).filter(({value,i})=>!used.has(i)&&match(position,value)).sort((a,b)=>Math.abs(a.value.index-index)-Math.abs(b.value.index-index));if(candidates.length){used.add(candidates[0].i);matched.set(index,candidates[0].value);}});
    }
    let right=48;
    const columns=scriptColumns(blocks),columnBounds=new Map();
    const place=(block,index,x,y)=>{
        const current=block.getRelativeToSurfaceXY();block.moveBy(x-current.x,y-current.y);
        const size=block.getHeightWidth?.()??{width:600,height:100};
        right=Math.max(right,x+size.width+96);
        const column=columns[index],previous=columnBounds.get(column);
        if(column)columnBounds.set(column,{x:previous?.x??x,bottom:Math.max(previous?.bottom??y,y+size.height+48)});
    };
    // Visit anchors in source order so a column uses its first positioned stack as its left edge.
    blocks.forEach((block,index)=>{const p=matched.get(index);if(p)place(block,index,p.x,p.y);});
    blocks.forEach((block,index)=>{
        if(matched.has(index))return;
        const bounds=columnBounds.get(columns[index]);
        place(block,index,bounds?.x??right,bounds?.bottom??48);
    });
}
export function captureView(workspace){return {scale:workspace.scale,scrollX:workspace.scrollX,scrollY:workspace.scrollY};}
export function validView(view){return !!view&&finite(view.scale)&&view.scale>0&&finite(view.scrollX)&&finite(view.scrollY);}
export function restoreView(workspace,view){if(!validView(view))return false;workspace.setScale(view.scale);workspace.scroll(view.scrollX,view.scrollY);return true;}
