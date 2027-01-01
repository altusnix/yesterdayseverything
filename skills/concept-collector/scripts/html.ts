import type { By } from "./schema.ts";

// Every page is made from these parts.

/** HTML that's safe to put on a page as it is. Plain strings always get escaped. */
export class Html { readonly text: string; constructor(text: string) { this.text = text; } }
type Part = Html | string | number | null | undefined | false | readonly Part[];

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const render = (part: Part): string => {
  if (part instanceof Html) return part.text;
  if (Array.isArray(part)) return part.map(render).join("");
  return part === null || part === undefined || part === false ? "" : escape(String(part));
};
export const html = (strings: TemplateStringsArray, ...parts: Part[]): Html =>
  new Html(strings.map((s, i) => s + (i < parts.length ? render(parts[i]) : "")).join(""));

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function day(date: string | null, none = "Never"): string {
  if (!date) return none;
  const [y, m, d] = date.split("-").map(Number);
  return m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : date;
}
export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

type Tone = "plain" | "navy" | "coral" | "ai";
export const label = (text: string, tone: Tone = "plain"): Html => html`<span class="label ${tone}">${text}</span>`;
export const labels = (...items: (Html | null | false)[]): Html => html`<p class="labels">${items.map((i) => i && html`${i} `)}</p>`;

const WRITER: Record<By, Html> = { ai: label("AI draft", "ai"), robyn: label("Written by Robyn", "navy"), source: label("Quoted from a source") };
/** Who wrote something, plus Robyn's approval once there is one. */
export const madeBy = (by: By, approval: { date: string } | null = null): Html =>
  labels(WRITER[by], approval && label(`Approved by Robyn, ${day(approval.date)}`, "navy"));

export const link = (href: string, text: string): Html => html`<a href="${href}">${text}</a>`;
export const placeholder = (text: string): Html => html`<p class="placeholder">Placeholder: ${text}</p>`;
export const empty = (text: string): Html => html`<p class="empty">${text}</p>`;
export const paragraphs = (text: string): Html => html`${text.split(/\n\s*\n/).filter((p) => p.trim()).map((p) => html`<p class="lines">${p.trim()}</p>`)}`;
export const bullets = (items: readonly Part[]): Html => html`<ul class="bullets">${items.map((i) => html`<li>${i}</li>`)}</ul>`;

export const section = (id: string, title: string, body: Part, action: Part = null): Html =>
  html`<section aria-labelledby="${id}"><div class="heading"><h2 id="${id}">${title}</h2>${action}</div>${body}</section>`;

/** A button that copies text. The text sits in the page, so it works with no server. */
export const copyButton = (what: string, text: string): Html =>
  html`<button type="button" class="copy" data-copy="${text}" hidden>Copy ${what}</button>`;

export const table = (caption: string, columns: readonly string[], rows: readonly (readonly Part[])[]): Html => html`
<div class="scroll" role="region" aria-label="${caption}" tabindex="0"><table><caption class="hide">${caption}</caption>
<thead><tr>${columns.map((c) => html`<th scope="col">${c}</th>`)}</tr></thead>
<tbody>${rows.map((row) => html`<tr>${row.map((cell, i) => (i ? html`<td>${cell}</td>` : html`<th scope="row">${cell}</th>`))}</tr>`)}</tbody></table></div>`;

export interface Entry { id?: string; title: Part; tags?: Html; body?: Part; filter?: Record<string, string> }
export const entries = (items: readonly Entry[], kind: "list" | "cards" = "list"): Html => html`<ul class="${kind}">${items.map((e) => html`
<li${e.id && html` id="${e.id}"`}${e.filter && html` data-item${Object.entries(e.filter).map(([k, v]) => html` data-${k}="${v}"`)}`}><h3>${e.title}</h3>${e.tags}${e.body}</li>`)}</ul>`;

export interface Choice { name: string; label: string; options: readonly (readonly [value: string, text: string])[]; /** Picked when the page opens, instead of All. */ start?: string }
/** Search and filters for the entries below it. Hidden until the script runs. */
export const filters = (what: string, choices: readonly Choice[]): Html => html`
<form class="filters" role="search" aria-label="Filter ${what}" hidden>
<p><label for="find">Search ${what}</label><input type="search" id="find" name="text" autocomplete="off"></p>
${choices.map((c) => html`<p><label for="by-${c.name}">${c.label}</label><select id="by-${c.name}" name="${c.name}"><option value="">All</option>${c.options.map(([v, t]) => html`<option value="${v}"${v === c.start && html` selected`}>${t}</option>`)}</select></p>`)}
<p class="count" role="status"></p></form><p class="empty none" hidden>Nothing matches. Try fewer words, or set the filters back to All.</p>`;

type MenuLink = readonly [href: string, text: string];
/** The main menu. An entry with a list instead of a page opens to show its links. */
export const MENU: readonly (readonly [target: string | readonly MenuLink[], text: string])[] = [
  ["index.html", "Concepts"],
  ["library.html", "Library"],
  [[["ideas.html", "Ideas"], ["playlists.html", "Playlists"], ["calendar.html", "Calendar"]], "Planning"],
  [[["sources.html", "Sources"], ["keywords.html", "Keywords"]], "Research"],
  [[["corrections.html", "Corrections"], ["logs.html", "Logs"]], "Records"],
  ["how-this-works.html", "How this works"],
];

export interface Page {
  /** Where it goes, from the top of the site. */
  path: string;
  title: string; description: string;
  /** The big words on the split. The browser tab uses title. */
  heading: string;
  left: Part; right: Part; body: Part;
  /** Controls at the bottom of the split. */
  bar?: Part;
  /** Extra scripts from site-files, for pages that need them. */
  scripts?: readonly string[];
  tabs?: readonly (readonly [href: string, text: string])[];
}
export function page({ path, title, description, heading, left, right, bar, body, scripts = [], tabs }: Page): string {
  const up = "../".repeat(path.split("/").length - 1);
  const file = path.split("/").at(-1);
  const current = (here: boolean) => here && html` aria-current="page"`;
  const menuLink = ([href, text]: MenuLink) => html`<li><a href="${up}${href}"${current(path === href)}>${text}</a></li>`;
  const menu = MENU.map(([target, text]) => typeof target === "string" ? menuLink([target, text])
    : html`<li><details name="menu"><summary${target.some(([href]) => href === path) && html` aria-current="true"`}>${text}</summary><ul>${target.map(menuLink)}</ul></details></li>`);
  return html`<!doctype html>
<html lang="en" data-theme="navy">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${up}site-files/navy-mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="${up}site-files/tokens.css">
<link rel="stylesheet" href="${up}site-files/site.css">
<script src="${up}site-files/site.js" defer></script>${scripts.map((script) => html`
<script src="${up}site-files/${script}" defer></script>`)}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><a class="logo" href="${up}index.html"><img src="${up}site-files/navy-horizontal.svg" alt="Yesterday’s Everything, Concept Collection home" width="240" height="59"></a>
<nav aria-label="Main"><ul>${menu}</ul></nav></header>
<main id="main" tabindex="-1">
<div class="split"><h1${heading.length > 24 && html` class="long"`}>${heading}</h1><div class="halves"><p>${left}</p><p>${right}</p></div>${bar}</div>
${tabs && html`<nav class="tabs" aria-label="This concept"><ul>${tabs.map(([href, text]) => html`<li><a href="${href}"${current(href === file)}>${text}</a></li>`)}</ul></nav>`}
<div class="content"><p class="folds" hidden><button type="button" data-fold="close">Collapse all</button> <button type="button" data-fold="open">Expand all</button></p>
${body}</div>
</main>
<button type="button" class="up" hidden><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M12 20V5M5 12l7-7 7 7"/></svg>Go to top</button>
<p class="hide" role="status" id="copied"></p>
</body>
</html>
`.text;
}
