import { html } from "../../skills/concept-collector/scripts/html.ts";
import type { Html } from "../../skills/concept-collector/scripts/html.ts";

const CSS = `:root{color-scheme:light dark;--page:#fff;--ink:#1b1f27;--soft:#565d6b;--line:#767d8a;--card:#f4f5f7;--focus:#0b57d0}
@media(prefers-color-scheme:dark){:root{--page:#14171c;--ink:#f1f3f6;--soft:#b9c0cc;--line:#8b93a1;--card:#1f242c;--focus:#8ab4ff}}
*{box-sizing:border-box}body{margin:0 auto;max-width:1400px;padding:24px 16px;background:var(--page);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
h1,h2,h3{line-height:1.2;text-wrap:balance}h3{font-size:1rem;margin:12px 0 4px;overflow-wrap:anywhere}p{margin:4px 0}.soft{color:var(--soft)}a{color:inherit}
:focus-visible{outline:3px solid var(--focus);outline-offset:3px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:16px;list-style:none;padding:0}
.grid li{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px}
.grid img{display:block;width:100%;height:200px;object-fit:contain;background:#c9ccd2;border-radius:4px}
.run{display:flex;flex-wrap:wrap;gap:4px}.run img{flex:1 1 30%;min-width:0}.run img:not(:only-child){height:98px}
.blank{min-height:200px;padding:12px;border:2px dashed var(--line);border-radius:4px}
nav ul{display:flex;flex-wrap:wrap;gap:8px 20px;list-style:none;padding:0}nav a{display:inline-block;padding:4px 0}`;

/** A whole page on its own, for looking at work on this Mac. */
export const page = (title: string, body: Html, { head, theme }: { head?: Html; theme?: string } = {}): string => html`<!DOCTYPE html>
<html lang="en"${theme && html` data-theme="${theme}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><style>${CSS}</style>${head}</head><body><main>
<h1>${title}</h1>
${body}
</main></body></html>`.text;
