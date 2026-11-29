export function historyShortcut(event){
 if(event.isComposing||event.altKey||!(event.ctrlKey||event.metaKey))return null;
 const key=event.key.toLowerCase();
 if(key==='z')return event.shiftKey?'redo':'undo';
 if(key==='y'&&!event.shiftKey)return 'redo';
 return null;
}
