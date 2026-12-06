// Extracted faces use this exact stylesheet bundle on every website surface.
// Host-page selectors and missing stylesheets never alter the printed image.
export const cardThemeVersion='mobile-safe-1';
export const cardThemeSheets=['/assets/css/mlg.css','/webpages/apps/tcg/shared/card-face.css','/webpages/apps/tcg/shared/formatter.css'];
let pending;
export function cardThemeCSS(fetcher=fetch){
 if(!pending)pending=Promise.all(cardThemeSheets.map(async path=>{const response=await fetcher(path+'?v='+cardThemeVersion,{signal:AbortSignal.timeout(7000)});if(!response.ok)throw Error('Card styles could not load: '+path);return response.text();})).then(sheets=>sheets.join('\n')).catch(error=>{pending=null;throw error;});
 return pending;
}
