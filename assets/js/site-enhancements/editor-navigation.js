// Authoring shortcuts are available locally and to signed-in Avery.
export function isLocalEditorHost(hostname){return /^(localhost|.*\.localhost|127(?:\.\d{1,3}){3}|\[?::1\]?)$/i.test(hostname||'');}
export function canShowEditors(hostname,account){return isLocalEditorHost(hostname)||account?.authenticated===true&&account.username==='Avery';}
export const editorLinks=[
 {label:'Wiki Editor',href:'/wiki/wiki-editor/index.html'},
 {label:'Relations Edit',href:'/wiki/wiki-editor/relations.html'},
 {label:'Skill Editor',href:'/webpages/apps/skill_editor.html'},
 {label:'JScratch Editor',href:'/JScratch/editor/index.html'},
 {label:'Info Export',href:'/webpages/info-export/info-export.html'},
 {label:'Profile Card Maker',href:'/webpages/apps/tcg/card_maker.html'}
];
