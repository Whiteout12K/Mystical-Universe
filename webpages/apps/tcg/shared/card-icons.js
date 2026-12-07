// Shared silhouettes for card faces, field attachments and expanded details.
export const cardIconKind=card=>card.type==='skill'?(card.spellMode||'skill'):card.type==='equipment'?card.subtype:'';
const paths={
 mage:'M3 4h8v16H3V4Zm10 0h8v16h-8V4ZM5 7v2h4V7H5Zm10 0v2h4V7h-4ZM5 12v2h4v-2H5Zm10 0v2h4v-2h-4Z',
 sage:'M12 2 22 12 12 22 2 12 12 2Zm0 4-6 6 6 6 6-6-6-6Zm-1 3h2v6h-2V9Z',
 skill:'M12 2 14.6 9.4 22 12 14.6 14.6 12 22 9.4 14.6 2 12 9.4 9.4Z',
 weapon:'M21 2 20.5 7.5 12.4 15.6 9.4 12.6 17.5 4.5 21 2ZM7.8 10.2 14 16.4 12.6 17.8 10.4 15.6 5.5 20.5 3.5 18.5 8.4 13.6 6.4 11.6 7.8 10.2Z',
 artifact:'M12 2 21 5v6c0 5-3 8.7-9 11-6-2.3-9-6-9-11V5L12 2Zm0 3L6 7v4c0 3.7 2.1 6.5 6 8.4 3.9-1.9 6-4.7 6-8.4V7l-6-2Z'
};
export function cardIcon(card){
 const kind=cardIconKind(card);if(!paths[kind])return null;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','tcg-type-icon tcg-type-'+kind);svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 path.setAttribute('d',paths[kind]);path.setAttribute('fill-rule','evenodd');svg.append(path);return svg;
}
