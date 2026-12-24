import { extname } from "node:path";
import { Marked } from "marked";
import { COMPARE, KIT, LOOKS, type Color, type Group, type GuidePage, type Look, type Piece } from "./kit.ts";

const SAFE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escape = (text: string): string => text.replace(/[&<>"']/g, (c) => SAFE[c]!);
export const fileUrl = (path: string): string => `/files/${path.split("/").map(encodeURIComponent).join("/")}`;
const sentence = (name: string): string => {
  const words = name.replace(/-/g, " ").replace(/\bai\b/g, "AI");
  return words.charAt(0).toUpperCase() + words.slice(1);
};
// An SVG attribute, because the page's security policy blocks inline styles.
const swatch = (hex: string): string =>
  `<svg class="swatch" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><rect width="1" height="1" fill="${hex}"/></svg>`;

const markdown = new Marked({
  renderer: {
    // Shows any HTML typed into a guide page as text instead of running it.
    html: ({ text }) => escape(text),
  },
});

type Nav = { path: string; guide: GuidePage[] };

function layout(nav: Nav, title: string, body: string, theme = "navy"): string {
  const link = (href: string, label: string) =>
    `<li><a href="${href}"${href === nav.path ? ' aria-current="page"' : ""}>${escape(label)}</a></li>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} | Yesterday’s Everything brand kit</title>
<link rel="icon" href="${fileUrl(`${KIT}/assets/Navy-and-coral/navy-mark.svg`)}">
<link rel="stylesheet" href="${fileUrl(`${KIT}/tokens.css`)}">
<link rel="stylesheet" href="/viewer.css">
</head>
<body data-theme="${theme}">
<a class="skip" href="#main">Skip to content</a>
<header class="menu" data-theme="navy">
<a class="home" href="/"${nav.path === "/" ? ' aria-current="page"' : ""}><img src="${fileUrl(`${KIT}/assets/One-color/one-stacked-white.svg`)}" alt="Yesterday’s Everything brand kit, home"></a>
<nav aria-label="Brand kit">
<div><h2>Looks</h2><ul>${LOOKS.map((l) => link(`/looks/${l.id}`, l.name)).join("")}${link(fileUrl(COMPARE), "Compare all three")}</ul></div>
<div><h2>Guide</h2><ul>${nav.guide.map((g) => link(`/guide/${encodeURIComponent(g.slug)}`, LOOKS.some((l) => l.guide === g.slug) ? `${g.title} rules` : g.title)).join("")}</ul></div>
<div><h2>Shared</h2><ul>${link("/shared", "Objects, photos, logos and drawings")}</ul></div>
</nav>
</header>
<main id="main" tabindex="-1">
${body}
</main>
</body>
</html>`;
}

function pieceTile(piece: Piece, context: string): string {
  const [first] = piece.files;
  const show = piece.files.find((f) => f.endsWith(".svg")) ?? first!;
  const label = `${sentence(piece.name)}, ${context}`;
  const poster = show.replace(/\.mp4$/, ".jpg");
  const media = show.endsWith(".mp4")
    ? `<video controls muted playsinline preload="none" poster="${fileUrl(poster)}" src="${fileUrl(show)}" aria-label="${escape(label)}"></video>`
    : `<a class="open" href="${fileUrl(show)}"><img src="${fileUrl(show)}" alt="${escape(label)}, full size" loading="lazy"></a>`;
  const links = piece.files
    .map((f) => `<a href="${fileUrl(f)}" aria-label="${escape(`${label}, ${extname(f).slice(1).toUpperCase()}`)}">${escape(f.split("/").at(-1)!)}</a>`)
    .join(" ");
  return `<li class="piece${/\.jpe?g$|\.mp4$/.test(show) ? "" : " clear"}${/white$/.test(piece.name) ? " on-dark" : ""}">${media}<p><b>${escape(sentence(piece.name))}</b> ${links}</p></li>`;
}

const section = (title: string, pieces: Piece[], context: string): string =>
  `<section><h2>${escape(title)}</h2><ul class="pieces ${title.toLowerCase().replace(/ /g, "-")}">${pieces.map((p) => pieceTile(p, context)).join("")}</ul></section>`;

export function homePage(nav: Nav): string {
  const looks = LOOKS.map(
    (l) => `<li data-theme="${l.id}"><a href="/looks/${l.id}"><img src="${fileUrl(`${KIT}/assets/${l.folder}/${l.id}-banner.jpg`)}" alt=""><span>${l.name}</span></a></li>`,
  ).join("");
  return layout(
    nav,
    "Home",
    `<div class="intro"><h1>Three looks, one name</h1><p>This page reads the Branding folder on your Desktop. Change a file there, then refresh.</p></div><ul class="looks">${looks}</ul>`,
  );
}

export function lookPage(nav: Nav, look: Look, palette: Color[], groups: Group[]): string {
  const chips = palette
    .map((c) => `<li>${swatch(c.hex)}<p><b>${escape(c.name)}</b> <code>${c.hex}</code><span>${escape(c.use)}</span></p></li>`)
    .join("");
  return layout(
    nav,
    look.name,
    `<div class="title"><h1>${look.name}</h1><p><a href="/guide/${look.guide}">Read the rules for this look</a></p></div>` +
      (chips ? `<section><h2>Colors</h2><ul class="palette">${chips}</ul></section>` : "") +
      groups.map((g) => section(g.title, g.pieces, look.name)).join(""),
    look.id,
  );
}

export function sharedPage(nav: Nav, objects: Piece[], photos: Piece[], logos: Piece[], drawings: Piece[]): string {
  return layout(
    nav,
    "Shared pieces",
    `<div class="title"><h1>Shared pieces</h1><p>These work with every look.</p></div>` +
      section("Museum objects", objects, "museum object") +
      section("Archive photos", photos, "archive photo") +
      section("One-color logos", logos, "one-color logo") +
      section("Series drawings", drawings, "series drawing"),
  );
}

export function guidePage(nav: Nav, page: GuidePage): string {
  const look = LOOKS.find((l) => l.guide === page.slug);
  const html = (markdown.parse(page.text) as string)
    .replace(/<td>(#[0-9A-Fa-f]{6})<\/td>/g, (_, hex: string) => `<td class="hex">${swatch(hex)}<code>${hex}</code></td>`)
    .replace(/<table>/g, '<div class="table" role="region" aria-label="Table" tabindex="0"><table>')
    .replace(/<pre>/g, '<pre role="region" aria-label="Code" tabindex="0">')
    .replace(/<\/table>/g, "</table></div>");
  const heading = /<h1>/.test(html) ? "" : `<h1>${escape(page.title)}</h1>`;
  const see = look ? `<p class="see"><a href="/looks/${look.id}">See every ${look.name} piece</a></p>` : "";
  return layout(nav, page.title, `<article class="guide">${heading}${see}${html}</article>`, look?.id);
}

export function messagePage(title: string, text: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><link rel="stylesheet" href="/viewer.css"></head><body class="message"><main><h1>${escape(title)}</h1><p>${escape(text)}</p><p><a href="/">Go to the brand kit</a></p></main></body></html>`;
}
