// Placeholder logo for the sample contractor "Sunline Energy" (invented mark for the prototype).
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb347"/><stop offset="1" stop-color="#ff7a1a"/></linearGradient></defs>
<rect width="64" height="64" rx="14" fill="#12284a"/>
<g stroke="#ffb347" stroke-width="3" stroke-linecap="round">
<line x1="32" y1="11" x2="32" y2="16"/><line x1="17" y1="17" x2="20.5" y2="20.5"/><line x1="47" y1="17" x2="43.5" y2="20.5"/>
<line x1="11" y1="32" x2="16" y2="32"/><line x1="53" y1="32" x2="48" y2="32"/></g>
<path d="M19 36a13 13 0 0 1 26 0z" fill="url(#g)"/>
<g stroke="#fff" stroke-linecap="round"><line x1="13" y1="42" x2="51" y2="42" stroke-width="3"/><line x1="19" y1="48" x2="45" y2="48" stroke-width="3" opacity=".7"/><line x1="25" y1="54" x2="39" y2="54" stroke-width="3" opacity=".45"/></g>
</svg>`;
export const SUNLINE_MARK = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
