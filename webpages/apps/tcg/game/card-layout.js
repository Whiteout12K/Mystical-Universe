// Positions are stored from the owner's perspective. Reflection is its own
// inverse, so switching turns never rewrites or gradually drifts saved positions.
export const fieldY=(value,inverted=false)=>inverted?1-value:value;
export function fanPose(index,count){
 const position=count>1?index/(count-1)*2-1:0;
 return {angle:position*Math.min(24,Math.max(0,(count-1)*4)),drop:position*position};
}
