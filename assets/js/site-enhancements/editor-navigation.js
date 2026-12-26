// Wiki suggestions are open to signed-in profiles; privileged authoring remains restricted.
export function isLocalEditorHost(hostname){return /^(localhost|.*\.localhost|127(?:\.\d{1,3}){3}|\[?::1\]?)$/i.test(hostname||'');}
export function canShowEditors(hostname,account){return isLocalEditorHost(hostname)||account?.authenticated===true;}
export const editorLinks=[
 {label:'Wiki Editor',href:'/wiki/wiki-editor/index.html',wiki:true},
 {label:'Wiki Review Queue',href:'/wiki/wiki-editor/review.html',review:true},
 {label:'Relations Edit',href:'/wiki/wiki-editor/relations.html'},
 {label:'Skill Editor',href:'/webpages/apps/skill_editor.html'},
 {label:'JScratch Editor',href:'/JScratch/editor/index.html'},
 {label:'Info Export',href:'/webpages/info-export/info-export.html'},
 {label:'Profile Card Maker',href:'/webpages/apps/tcg/card_maker.html'}
];

export function visibleEditorLinks(hostname,account){const local=isLocalEditorHost(hostname),name=account?.authenticated===true?account.username:null;return editorLinks.filter(item=>item.wiki?(local||!!name):item.review?(name==='Avery'||name==='Admin'||local):local||name==='Avery');}
