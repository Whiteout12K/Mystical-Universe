import test from 'node:test';
import assert from 'node:assert/strict';
import {historyShortcut} from '../assets/js/skill-editor-shortcuts.js';
test('history shortcuts work on macOS and Windows',()=>{
 for(const modifier of ['metaKey','ctrlKey']){
  assert.equal(historyShortcut({key:'z',[modifier]:true}),'undo');
  assert.equal(historyShortcut({key:'Z',shiftKey:true,[modifier]:true}),'redo');
 }
 assert.equal(historyShortcut({key:'y',ctrlKey:true}),'redo');
});
test('plain typing, composition, and alternate shortcuts are left alone',()=>{
 for(const event of [{key:'z'},{key:'y'},{key:'a',ctrlKey:true},{key:'z',ctrlKey:true,altKey:true},{key:'z',metaKey:true,isComposing:true}])assert.equal(historyShortcut(event),null);
});
