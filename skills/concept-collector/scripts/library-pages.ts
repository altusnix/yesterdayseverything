import { bullets, empty, filters, html, label, link, plural, section } from "./html.ts";
import type { Html, Page } from "./html.ts";
import { isHidden, isTop, listItem } from "./library.ts";
import type { Asset } from "./library.ts";
import type { AssetTerm, Concept, Playlist } from "./schema.ts";
import { slugify } from "./store.ts";

const icon = (path: string) => html`<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
const STAR = icon("M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z");
const X = icon("M5 5l14 14M19 5L5 19");
const BULB = icon("M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z");
const RIGHTS: Record<string, string> = { use: "Free to use", check: "Check first" };

/** Every filter value a find answers to. library.js works these out the same way after a click. */
const statuses = (a: Asset) => [!isHidden(a) && "active", isTop(a) && "top", a.mark.used && "used", a.savedAs ? "saved" : "found", a.fit === "off" && "off", a.mark.declined && "declined"].filter(Boolean).join(" ");
/** The concept a find belongs to. It's only a link when the site has that concept. */
const conceptTag = (title: string, href?: string): Html => {
  const inside = html`${BULB}<span><span class="hide">Concept: </span>${title}</span>`;
  return href ? html`<a class="concept" href="${href}">${inside}</a>` : html`<p class="concept">${inside}</p>`;
};
const shownIf = (name: string, on: unknown, tag: Html) => html`<span data-when="${name}"${!on && html` hidden`}>${tag}</span> `;

function card(a: Asset, up: string, concept: Html | null): Html {
  const top = isTop(a);
  const button = (mark: string, on: boolean, name: string, inside: Html | string) =>
    html`<button type="button" class="mark ${mark}" data-mark="${mark}" aria-pressed="${String(on)}" aria-label="${name}: ${a.title}" title="${name}">${inside}</button>`;
  const line = (name: string, value: string | null | undefined | false) => value && html`<dt>${name}</dt><dd>${value}</dd>`;
  return html`
<li class="asset" data-item data-uid="${a.uid}" data-concept="${a.concept}" data-playlist="${slugify(a.playlistName)}" data-type="${slugify(a.type)}" data-rights="${a.status}" data-status="${statuses(a)}"${a.suggested && html` data-suggested`}>
<div class="picture">${a.preview ? html`<img src="${up}site-files/previews/${a.preview.name}" alt="${a.keywords?.length ? a.keywords.join(", ") : a.title}" loading="lazy">` : html`<p>No preview</p>`}</div>
<h3>${/^https?:\/\//.test(a.url) ? link(a.url, a.title) : a.title}</h3>
<p class="labels">${shownIf("star", top && a.mark.star, label("Top pick", "coral"))}${shownIf("suggested", top && !a.mark.star, label("Top pick, suggested by AI", "ai"))}${shownIf("used", a.mark.used, label("Used", "navy"))}${shownIf("declined", a.mark.declined, label("Declined"))}
${label(a.type)} ${label(RIGHTS[a.status] ?? "Check first")} ${a.fit === "off" && label("Off topic")} ${!a.savedAs && label("Not saved yet")}</p>
${a.fit_why && html`<p>${a.fit_why}</p>`}${concept}${a.alsoUsedIn.length > 0 && html`<p class="small">Also used in ${plural(a.alsoUsedIn.length, "other concept")}</p>`}
<details><summary>Rights and file</summary><dl>${line("Rights", a.rights || "Not listed")}${line("On-screen credit", a.credit)}${line("Creator", a.creator)}${line("Date", a.date)}${line("Collection", a.collection)}
${line("Size", a.width > 0 && `${a.width.toLocaleString("en-US")} x ${a.height.toLocaleString("en-US")} px`)}${line("Good for", a.uses.join(", "))}${line("Saved in", a.savedAs && `Playlists Assets/${a.savedAs}`)}${line("Found by", [...new Set(a.found_by.map((h) => `${h.term} (${h.archive})`))].join(", "))}</dl></details>
<div class="marks" hidden>${button("star", top, "Top pick", STAR)}${a.savedAs && button("used", Boolean(a.mark.used), "Used", "Used")}${button("declined", Boolean(a.mark.declined), "Decline", X)}</div></li>`;
}
const grid = (assets: Asset[], up: string, concept: (a: Asset) => Html | null = () => null) => html`<ul class="cards assets">${assets.map((a) => card(a, up, concept(a)))}</ul>`;
const readOnly = html`<p class="empty readonly" hidden>You can look, but marks can’t be saved right now. Ask Claude to start the library.</p>`;

const tally = (assets: Asset[]) => ({ saved: assets.filter((a) => a.savedAs).length, top: assets.filter(isTop).length, used: assets.filter((a) => a.mark.used).length });

export function libraryPage(assets: Asset[], concepts: Concept[], playlists: Playlist[]): Page {
  const { saved, top, used } = tally(assets);
  const known = new Map(concepts.map((c) => [c.slug, c]));
  const names = new Map(assets.map((a) => [a.concept, known.get(a.concept)?.title ?? a.episode]));
  const options = (values: string[]) => [...new Set(values)].sort().map((v) => [slugify(v), v] as const);
  return {
    path: "library.html", title: "Library", description: "Every picture, film, document, graphic and sound found for a concept, with its rights and whether it’s been used.", heading: "Library",
    left: `${saved} saved`, right: html`<span data-count="top">${plural(top, "top pick")}</span>, <span data-count="used">${used} used</span>`, scripts: ["library.js"],
    body: assets.length === 0 ? empty("No assets yet. They show up here after the first asset search.") : html`<h2 class="hide">All assets</h2>${readOnly}${filters("assets", [
      { name: "status", label: "Show", start: "active", options: [["active", "On topic"], ["top", "Top picks"], ["used", "Used"], ["saved", "Saved"], ["found", "Not saved yet"], ["off", "Off topic"], ["declined", "Declined"]] },
      { name: "concept", label: "Concept", options: [...names] },
      { name: "playlist", label: "Playlist", options: playlists.filter((p) => assets.some((a) => slugify(a.playlistName) === slugify(p.name))).map((p) => [slugify(p.name), p.name]) },
      { name: "type", label: "Type", options: options(assets.map((a) => a.type)) },
      { name: "rights", label: "Rights", options: Object.entries(RIGHTS) },
    ])}${grid(assets, "", (a) => (known.has(a.concept) ? conceptTag(names.get(a.concept)!, `${known.get(a.concept)!.site}/assets.html`) : conceptTag(a.episode)))}`,
  };
}

/** The body of a concept's Assets tab, grouped by its asset list so the gaps show. */
export function conceptAssets(mine: Asset[], list: AssetTerm[] | null, up: string): Html {
  if (!mine.length) return empty(list?.length ? "Nothing collected yet. The asset search list is under Keywords and assets." : "Nothing collected yet. Assets come after the script and its asset list.");
  const shown = mine.filter((a) => !isHidden(a));
  const hidden = mine.filter(isHidden);
  const itemOf = new Map(shown.map((a) => [a, listItem(a, list ?? [])]));
  const groups = (list ?? []).map((item) => ({ item, found: shown.filter((a) => itemOf.get(a) === item) }));
  const rest = shown.filter((a) => !itemOf.get(a));
  const missing = groups.filter((g) => !g.found.length);
  return html`${readOnly}${groups.filter((g) => g.found.length).map((g) => section(`for-${slugify(g.item.term)}`, g.item.term, html`<p>${g.item.shows}</p>${grid(g.found, up)}`))}
${rest.length > 0 && section("more", "More for this story", grid(rest, up))}
${missing.length > 0 && section("missing", "Nothing found yet", bullets(missing.map((g) => html`<b>${g.item.term}:</b> ${g.item.shows}`)))}
${hidden.length > 0 && section("hidden", "Off topic and declined", html`<details class="more"><summary>Show ${plural(hidden.length, "asset")}</summary>${grid(hidden, up)}</details>`)}`;
}

export function assetSummary(mine: Asset[]): Html {
  if (!mine.length) return empty("Nothing collected yet.");
  const { saved, top, used } = tally(mine);
  return html`<p>${saved} saved, ${plural(top, "top pick")} and ${used} used. ${link("assets.html", "See the assets")}</p>`;
}
