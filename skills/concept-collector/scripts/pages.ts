import { bullets, copyButton, day, empty, entries, filters, html, label, labels, link, madeBy, page, paragraphs, placeholder, plural, section, table } from "./html.ts";
import type { Entry, Html, Page } from "./html.ts";
import { FOLDERS, IDEA_STATUSES, STATES, STEPS } from "./schema.ts";
import type { AssetTerm, CalendarEntry, Concept, Correction, Fact, Idea, Playlist, Run, Source } from "./schema.ts";
import { guidePage } from "./guide.ts";
import { assetSummary, conceptAssets, libraryPage } from "./library-pages.ts";
import type { Asset } from "./library.ts";
import { PARTS, currentPart, partsOf } from "./state.ts";
import type { Part, PartNow, PartState } from "./state.ts";
import { wordCount } from "./validate.ts";
import { boardPage, videoPage, videoSummary } from "./video.ts";
import type { Video } from "./video.ts";

export interface ConceptFolder { concept: Concept; folder: (typeof FOLDERS)[number]; script: string | null; assets: AssetTerm[] | null; stamp: string }
export interface SiteData {
  /** The text of skills/README.md. */
  guide: string;
  playlists: Playlist[]; topics: Record<string, string>; ideas: Idea[]; sources: Source[]; calendar: CalendarEntry[];
  corrections: Correction[]; keywords: Record<string, string>[]; runs: Run[]; youtube: Record<string, string>[]; concepts: ConceptFolder[]; library: Asset[]; videos: Video[];
}

const NOT_STARTED = "not started yet.";
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Turns the few bits of Markdown the data uses into HTML: headings, bullets, paragraphs, links and source tags. */
function markdown(text: string, tag: (id: string, url?: string) => Html, level: "h2" | "h3" = "h2"): Html {
  const inline = (line: string): Html => {
    const out: Html[] = [];
    let from = 0;
    for (const match of line.matchAll(/\[(S\d+)\](?:\((https?:\/\/[^)\s]+)\))?|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)) {
      out.push(html`${line.slice(from, match.index)}${match[1] ? tag(match[1], match[2]) : link(match[4]!, match[3]!)}`);
      from = match.index + match[0].length;
    }
    return html`${out}${line.slice(from)}`;
  };
  const bullet = (line: string): Html => {
    const marked = /^(Lead|Placeholder): (.*)$/.exec(line);
    return marked ? html`${label(marked[1]!)} ${inline(marked[2]!)}` : inline(line);
  };
  return html`${text.split(/\n\s*\n/).map((block) => {
    const lines = block.trim().split("\n");
    if (!lines[0]) return null;
    if (lines[0].startsWith("#")) {
      const text = lines[0].replace(/^#+ /, "");
      return level === "h2" ? html`<h2>${text}</h2>` : html`<h3>${text}</h3>`;
    }
    if (lines[0].startsWith("- ")) return bullets(lines.map((l) => bullet(l.replace(/^- /, ""))));
    return html`<p>${inline(lines.join(" "))}</p>`;
  })}`;
}

const STATE_NAMES: Record<PartState, string> = { created: "Created", "needs-approval": "Needs approval", accepted: "Accepted", "not-started": "Not started", later: "Comes later" };
/** Where concept-collector serves the site. The copied link uses it, so it works wherever the page was opened from. */
const SITE_URL = "http://localhost:8796";

/** What a page needs to know about where a concept is. */
interface Now { entry: ConceptFolder; video: Video | undefined; parts: PartNow[]; now: PartNow }
/** Only active concepts wait on Robyn. A saved one waits until it's brought back. */
const waiting = ({ entry, now }: Now) => entry.folder === "active" && now.state === "needs-approval";
/** A concept is only finished once its video is accepted. */
const stateText = ({ entry, now }: Now): string =>
  entry.folder === "saved" ? "Saved for later" : now.state === "accepted" ? `Finished ${day(now.date)}` : `${capital(now.part)}: ${STATE_NAMES[now.state].toLowerCase()}`;

/** The check that has to pass before a part can be approved, if it has one. */
function checkOf({ entry, video }: Now, part: Part): Html | null {
  if (part === "script") {
    const f = entry.concept.sections.factcheck;
    return link("script.html#factcheck", f ? `Fact-check ${f.result === "pass" ? "passed" : "failed"} ${day(f.date)}` : "Fact-check not run yet");
  }
  if (part === "storyboard" && video?.board != null) return link("storyboard.html#storyboard", video.gaps.length ? `${plural(video.gaps.length, "place")} to fill` : "No places left to fill");
  if (part === "video" && video) return link("video.html#video-qa", !video.qa ? "QA not run yet" : !video.qa.current ? "QA needs to run again" : `QA ${video.qa.result === "pass" ? "passed" : "found things to fix"} ${day(video.qa.date)}`);
  return null;
}

/** Each part's state and the link to copy, on every page of a concept. state.js shows the buttons when they can be saved. */
function stateBar(n: Now, tab: string): Html {
  const { entry: { concept: c, folder }, parts, now, video } = n;
  const shown = parts.find((p) => p.part === tab) ?? now;
  const active = folder === "active";
  const title = (p: PartNow) => html`<b>${capital(p.part)}</b> <span>${STATE_NAMES[p.state]}</span>`;
  return html`
<div class="state-bar" data-concept="${c.slug}"><div class="row"><div class="parts" role="group" aria-label="Approvals">${parts.map((p) => html`<button type="button" data-part="${p.part}" data-state="${p.state}" aria-pressed="${String(p === shown)}">${title(p)}</button>`)}</div>
${copyButton("link", `${SITE_URL}/${c.site}/index.html`)}</div>
${parts.map((p) => {
    const can = active && !p.held && p.state !== "later" && p.state !== "not-started";
    const check = checkOf(n, p.part);
    return html`<div class="part" data-panel="${p.part}"${p !== shown && html` hidden`}><p><b>${capital(p.part)}:</b> ${STATE_NAMES[p.state]}${p.date && ` ${day(p.date)}`}</p>
${can && html`<div class="states live" role="group" aria-label="${capital(p.part)} state" hidden>${STATES.map((to) => html`<button type="button" data-to="${to}" data-step="${p.part}" data-seen="${p.seen}"${p.state === "accepted" && html` data-approved`} aria-pressed="${String(to === p.state)}">${STATE_NAMES[to]}</button>`)}</div>`}
${check && html`<p>${check}</p>`}${active && p.held && p.state !== "later" && html`<p class="small">${p.held}</p>`}</div>`;
  })}
${active && html`<form hidden><p><label for="state-note">Note</label><input id="state-note" name="note" maxlength="500" autocomplete="off"></p>
${video && video.thumbs.length > 0 && html`<p class="thumb" hidden><label for="state-thumb">Thumbnail</label><select id="state-thumb" name="thumb"><option value="">Pick one</option>${video.thumbs.map((t, i) => html`<option value="${i + 1}">${i + 1}. ${t.words}</option>`)}</select></p>`}
<button type="submit" class="go">Save</button><button type="button">Cancel</button></form>
<p class="offline small" hidden>The state can’t be changed right now. Ask Claude to start the site.</p>
<p class="failed lines" role="alert" hidden></p>`}</div>`;
}

export function allPages(d: SiteData): Page[] {
  const nameOf = (id: string) => d.playlists.find((p) => p.id === id)?.name ?? id;
  const sourceOf = new Map(d.sources.map((s) => [s.id, s]));
  const bySlug = new Map(d.concepts.map((c) => [c.concept.slug, c.concept]));
  const conceptLink = (slug: string, up = "") => (bySlug.has(slug) ? link(`${up}${bySlug.get(slug)!.site}/index.html`, bySlug.get(slug)!.title) : slug);
  const byPlaylist = { name: "playlist", label: "Playlist", options: d.playlists.map((p) => [p.id, p.name] as const) };
  const also = (ids: string[]) => ids.length > 0 && html`<p class="small">Also fits ${ids.map(nameOf).join(", ")}</p>`;

  const sourceEntry = (s: Source, up = ""): Entry => ({
    id: s.id, title: html`${s.id}: ${link(s.url, s.title)}`,
    tags: labels(label(capital(s.type), s.type === "primary" ? "navy" : "plain"), s.score !== null && label(`Usefulness ${s.score} of 5`), s.problems.length > 0 && label("Has a problem", "coral")),
    body: html`<p>${[s.author, s.date].filter(Boolean).join(", ")}</p>${s.note && html`<p>${s.note}</p>`}${s.goodFor && html`<p>Good for: ${s.goodFor}</p>`}
${s.scoreReason && html`<p>Why that score: ${s.scoreReason}</p>`}${s.problems.length > 0 && html`<p>Problems: ${s.problems.join(", ")}</p>`}
<p class="small">Last opened: ${day(s.lastOpened)}</p>${s.usedBy.some((u) => bySlug.has(u)) && html`<p class="small">Used in ${s.usedBy.filter((u) => bySlug.has(u)).map((u, i) => html`${i > 0 && ", "}${conceptLink(u, up)}`)}</p>`}`,
    filter: { type: s.type, score: String(s.score ?? "") },
  });

  const nowOf = new Map(d.concepts.map((entry): [ConceptFolder, Now] => {
    const video = d.videos.find((v) => v.concept === entry.concept.slug);
    const parts = partsOf(entry.concept, entry.stamp, video);
    return [entry, { entry, video, parts, now: currentPart(parts) }];
  }));
  const home: Page = {
    path: "index.html", title: "Concept Collection", description: "Every concept for Yesterday’s Everything, with its playlist, status and the step it’s on.",
    heading: "Concept Collection", left: plural(d.concepts.length, "concept"), right: `${[...nowOf.values()].filter(waiting).length} waiting on you`,
    body: d.concepts.length === 0 ? empty("No concepts yet. Ask Claude to suggest a topic, and the first one shows up here.") : html`<h2 class="hide">All concepts</h2>${filters("concepts", [
      byPlaylist,
      { name: "status", label: "Status", options: FOLDERS.map((f) => [f, capital(f)]) },
      { name: "state", label: "State", options: [...STATES, "not-started" as const].map((s) => [s, STATE_NAMES[s]]) },
      { name: "step", label: "Step", options: PARTS.map((s) => [s, capital(s)]) },
    ])}${entries([...nowOf.values()].map((n) => ({ n, c: n.entry.concept, folder: n.entry.folder })).map(({ n, c, folder }) => ({
      title: link(`${c.site}/index.html`, c.title),
      tags: labels(label(nameOf(c.playlist), "navy"), label(capital(folder))),
      body: html`${also(c.alsoFits)}<p class="${waiting(n) || c.needsOk.length ? "state yours" : "state"}">${stateText(n)}${c.needsOk.length > 0 && html`<br>${plural(c.needsOk.length, "thing")} to OK`}</p>`,
      filter: { playlist: c.playlist, status: folder, step: n.now.part, state: n.now.state },
    })), "cards")}`,
  };

  const conceptPages = d.concepts.flatMap((entry): Page[] => {
    const { concept: c, folder, script, assets } = entry;
    const n = nowOf.get(entry)!;
    const { video } = n;
    const s = c.sections;
    const up = "../../";
    const tag = (id: string) => (s.sources?.includes(id) ? link(`sources.html#${id}`, id) : html`${id}`);
    const scriptTag = (id: string) => (s.sources?.includes(id) ? link(`sources.html#${id}`, `[${id}]`) : html`[${id}]`);
    const tags = (ids: string[]) => html`${ids.map((id, i) => html`${i > 0 && ", "}${tag(id)}`)}`;
    const make = (file: string, tab: string, what: string, body: Html): Page => ({
      path: `${c.site}/${file}.html`, title: `${tab}: ${c.title}`, description: `${what} for the concept “${c.title}”.`, heading: c.title,
      left: link(`${up}${c.playlist}/index.html`, nameOf(c.playlist)), right: stateText(n), bar: stateBar(n, file), body, scripts: ["state.js"],
      tabs: [["index.html", "Overview"], ["facts.html", "Facts and timeline"], ["sources.html", "Sources"], ["script.html", "Script"], ["keywords.html", "Keywords and assets"], ["assets.html", "Assets"], ["storyboard.html", "Storyboard"], ["video.html", "Video"]],
    });
    const mine = d.library.filter((a) => a.concept === c.slug);

    const u = s.uniqueness;
    const overview = make("index", "Overview", "Titles, description, summary, scores and approvals", html`
${c.needsOk.length > 0 && html`<div class="ok">${section("needs-ok", "Needs your OK", bullets(c.needsOk))}</div>`}
${section("approvals", "Approvals", table("Approvals", ["Part", "Status", "Check"], n.parts.map((p) => [capital(p.part), p.state === "accepted" ? label(`Approved by Robyn, ${day(p.date)}`, "navy") : p.state === "needs-approval" && folder === "active" ? label("Waiting on you", "coral") : label(STATE_NAMES[p.state]), checkOf(n, p.part) ?? "None"])))}
${section("summary", "Summary", s.summary ? html`${madeBy(s.summary.by, c.approvals.concept)}${paragraphs(s.summary.story)}<h3>Why it matters today</h3>${paragraphs(s.summary.whyToday)}` : placeholder(NOT_STARTED))}
${section("collected", "Assets", assetSummary(mine))}
${section("video", "Video", videoSummary(video))}
${s.direction?.length ? section("direction", "Direction", entries(s.direction.map((q) => ({ title: q.question, tags: madeBy(q.by), body: paragraphs(q.answer) })))) : null}
${s.plan && section("plan", "The plan", html`${madeBy(s.plan.by, c.approvals.concept)}<h3>Where it started</h3>${paragraphs(s.plan.started)}<h3>Questions to answer</h3>${bullets(s.plan.questions)}<h3>Chapters</h3>${bullets(s.plan.chapters)}${s.plan.risks.length > 0 && html`<h3>Risks</h3>${bullets(s.plan.risks)}`}`)}
${section("titles", "Titles", html`<p><b>${c.title}</b></p>${s.titles ? html`${madeBy(s.titles.by, c.approvals.script)}<p>Other options:</p>${bullets(s.titles.options)}` : placeholder("four other titles come with the script.")}`, copyButton("title", c.title))}
${section("description", "YouTube description", s.description ? html`${madeBy(s.description.by, c.approvals.script)}${paragraphs(s.description.text)}` : placeholder(NOT_STARTED), s.description && copyButton("description", s.description.text))}
${section("unique", "What makes it ours", u ? html`${madeBy(u.by, c.approvals.pitch)}<p>Angle: <b>${u.angle}</b></p>${paragraphs(u.howOursDiffers)}
<h3>The surprising fact</h3><p>${u.surprise.text} ${link(u.surprise.url, "See the source")}</p>${u.tags.length > 0 && bullets(u.tags.map((t) => link(t.url, capital(t.name))))}
<h3>Closest videos</h3>${u.closest.length ? bullets(u.closest.map((v) => link(v.url, v.title))) : empty("None found.")}
<h3>Scores</h3>${table("Scores", ["Score", "Out of 5", "Why"], Object.entries(u.scores).map(([name, score]) => [capital(name), score.score ?? "No data", html`${score.reason}${name === "popular" && u.scores.popular.evidence.map((e) => html` ${link(e.url, `Evidence from ${day(e.date)}`)}`)}`]))}
<h3>Thumbnail idea</h3>${paragraphs(u.thumbnail)}` : placeholder(NOT_STARTED))}
${section("history", "History", html`<p class="small">In the ${folder} folder.${c.alsoFits.length > 0 && html` Also fits ${c.alsoFits.map(nameOf).join(", ")}.`}</p>${bullets(c.history.map((h) => `${day(h.date)}: ${h.event}`))}`)}`);

    const factList = (kind: Fact["kind"], none: string) => {
      const facts = s.facts?.filter((f) => f.kind === kind) ?? [];
      const tone = { fact: "navy", disputed: "coral", opinion: "plain" } as const;
      return facts.length ? entries(facts.map((f) => ({
        id: f.id, title: f.text, tags: labels(label(capital(kind), tone[kind]), madeByAi, f.holder !== null && label(`Held by ${f.holder}`)),
        body: html`${f.citations.map((x) => html`<blockquote>${x.side && html`<p><b>${x.side}</b></p>`}<p>“${x.quote}”</p><p class="small">Quoted from ${tag(x.source)}, ${x.where}</p></blockquote>`)}`,
      }))) : empty(none);
    };
    const madeByAi = label("AI draft", "ai");
    const facts = make("facts", "Facts and timeline", "Sourced facts, disputed points, opinions and dates", html`
${section("facts", "Facts", s.facts ? factList("fact", "No facts yet.") : placeholder("no facts collected yet."))}
${s.facts && section("disputed", "Disputed", factList("disputed", "Nothing disputed so far."))}
${s.facts && section("opinions", "Opinions", factList("opinion", "No opinions collected."))}
${section("timeline", "Timeline", s.timeline?.length ? table("Timeline", ["Date", "What happened", "Source"], s.timeline.map((t) => [`${t.approximate ? "About " : ""}${day(t.date)}`, t.event, tags(t.sources)])) : placeholder("no dates collected yet."))}
${s.notes && section("notes", "People, places and names", html`${madeBy(s.notes.by)}${([["People", s.notes.people], ["Places", s.notes.places], ["Names used at the time", s.notes.oldNames], ["Ways to tell it", s.notes.storyIdeas]] as const).map(([name, items]) => items.length > 0 && html`<h3>${name}</h3>${bullets(items)}`)}`)}`);

    const used = (s.sources ?? []).flatMap((id) => sourceOf.get(id) ?? []).sort((a, b) => a.type.localeCompare(b.type));
    const sources = make("sources", "Sources", "Every source used, primary ones first,", section("list", "Sources", used.length ? entries(used.map((x) => sourceEntry(x, up))) : placeholder("no sources collected yet.")));

    const parts = script?.split(/^(?=## )/m) ?? [];
    const isShort = (part: string) => part.startsWith("## Short");
    const f = s.factcheck;
    const scriptPage = make("script", "Script", "The full script, two Shorts and the fact-check", html`
${section("script", "Script", script ? html`${madeBy("ai", c.approvals.script)}<p class="small">${plural(wordCount(parts.filter((p) => !isShort(p)).join("\n").replace(/^## .*$/gm, "")), "word")}. ${c.approvals.script ? "Your approval clears it for video. No script pull request is needed." : "Not approved yet."}</p>` : placeholder("no script yet."), script && copyButton("script", script))}
${script && html`<div class="script">${[...parts.filter((p) => !isShort(p)), ...parts.filter(isShort)].map((part, i) => part.startsWith("## ")
      ? section(`part-${i + 1}`, part.split("\n", 1)[0]!.slice(3), markdown(part.slice(part.indexOf("\n")).trim(), scriptTag)) : markdown(part, scriptTag))}</div>`}
${section("factcheck", "Fact-check", f ? html`${labels(label(f.result === "pass" ? "Passed" : "Failed", f.result === "pass" ? "navy" : "coral"))}<p>Checked ${day(f.date)} by ${f.checkedBy}.</p>
${f.flags.length > 0 && html`<h3>For you to look at</h3>${bullets(f.flags)}`}${table("Fact-check results", ["Claim", "Result", "Note"], f.lines.map((l) => [l.claim, capital(l.verdict), l.note]))}` : placeholder("not checked yet."))}`);

    const y = s.youtube;
    const assetText = (assets ?? []).map((a) => [`${a.term} (backup: ${a.backup})`, `  Shows: ${a.shows}`, `  Years: ${a.years}`, `  Places: ${a.places.join(", ")}`, `  Old names: ${a.oldNames.join(", ")}`, `  Avoid: ${a.avoid.join(", ")}`].join("\n")).join("\n\n");
    const factText = (id: string) => s.facts?.find((x) => x.id === id);
    const keywords = make("keywords", "Keywords and assets", "YouTube keywords, tags and the asset search list", html`
${section("youtube", "YouTube", y ? html`${madeBy(y.by, c.approvals.script)}<h3>Keywords</h3>${bullets(y.keywords)}<h3>Tags</h3><p>${y.tags.join(", ")}</p><h3>Search descriptions</h3>${bullets(y.searchDescriptions)}` : placeholder(NOT_STARTED), y && copyButton("tags", y.tags.join(", ")))}
${section("assets", "Asset search list", assets?.length ? html`${labels(madeByAi)}${entries(assets.map((a) => ({
      title: a.term, body: html`<p>${a.shows}</p><p>Backup: ${a.backup}</p>${factText(a.fact) && html`<p>Supports: ${link(`facts.html#${a.fact}`, factText(a.fact)!.text)}</p>`}
<p class="small">${[a.years && `Years: ${a.years}`, a.places.length && `Places: ${a.places.join(", ")}`, a.oldNames.length && `Old names: ${a.oldNames.join(", ")}`, a.avoid.length && `Avoid: ${a.avoid.join(", ")}`].filter(Boolean).join(". ")}</p>`,
    })))}` : placeholder("the list comes after the research."), assets?.length ? copyButton("asset list", assetText) : null)}`);
    const collected: Page = { ...make("assets", "Assets", "Pictures, film, documents, graphics and sounds collected", conceptAssets(mine, assets, up)), scripts: ["state.js", "library.js"] };
    const videoTab = make("video", "Video", "Where the video has got to, with its pictures, credits and log", videoPage(video, up));
    const boardTab = make("storyboard", "Storyboard", "Every shot in order, with its picture, narration, sound and transition", boardPage(video, up, c.approvals.script !== null));
    return [overview, facts, sources, scriptPage, keywords, collected, boardTab, videoTab];
  });

  const count = (id: string) => ({ ideas: d.ideas.filter((i) => i.playlist === id).length, concepts: d.concepts.filter((c) => c.concept.playlist === id).length });
  const on = d.playlists.filter((p) => p.status === "on").length;
  const playlists: Page = {
    path: "playlists.html", title: "Playlists", description: "Every playlist with its rotation weight and the date it was last chosen.", heading: "Playlists",
    left: `${on} on`, right: `${d.playlists.filter((p) => p.status === "paused").length} paused`,
    body: d.playlists.length ? table("Playlists", ["Playlist", "Status", "Weight", "Last chosen", "Ideas", "Concepts"], d.playlists.map((p) => [link(`${p.id}/index.html`, p.name), capital(p.status), p.weight, day(p.lastChosen), count(p.id).ideas, count(p.id).concepts]))
      : empty("No playlists yet. Ask Claude to add one."),
  };
  const topicPages = d.playlists.map((p): Page => {
    const mine = d.concepts.filter((c) => c.concept.playlist === p.id || c.concept.alsoFits.includes(p.id));
    const ideas = d.ideas.filter((i) => i.playlist === p.id);
    return {
      path: `${p.id}/index.html`, title: `${p.name} playlist`, description: `What the ${p.name} playlist covers, its angle, leads to explore and concepts so far.`, heading: p.name,
      left: plural(ideas.length, "idea"), right: plural(mine.length, "concept"),
      body: html`${mine.length > 0 && section("concepts", "Concepts", bullets(mine.map((c) => conceptLink(c.concept.slug, "../"))))}
${section("about", "About this playlist", html`${madeBy("ai")}<div class="topic">${markdown((d.topics[p.id] ?? "").replace(/^# .*\n/, ""), (id, url) => (url ? link(url, id) : html`${id}`), "h3")}</div>`)}
${ideas.length > 0 && section("ideas", "Ideas", bullets(ideas.map((i) => link(`../ideas.html#${i.id}`, i.title))))}`,
    };
  });

  const ideas: Page = {
    path: "ideas.html", title: "Ideas", description: "Every topic and pitch offered so far, with its playlist and status.", heading: "Ideas",
    left: plural(d.ideas.length, "idea"), right: `${d.ideas.filter((i) => i.status === "saved").length} saved for later`,
    body: d.ideas.length ? html`<h2 class="hide">All ideas</h2>${filters("ideas", [byPlaylist, { name: "status", label: "Status", options: IDEA_STATUSES.map((x) => [x, capital(x)]) }])}${entries(d.ideas.map((i) => ({
      id: i.id, title: i.title, tags: labels(label(nameOf(i.playlist), "navy"), label(capital(i.status)), i.kind === "pitch" && label("Pitch")),
      body: html`${i.note && html`<p class="lines">${i.note.replace(/\[([^\]]+)\]\(https?:[^)]+\)/g, "$1").replace(/https?:\/\/\S+ ?/g, "").trim()}</p>`}${i.links.length > 0 && html`<p>${i.links.map((l, n) => html`${n > 0 && ", "}${link(l, new URL(l).hostname.replace(/^www\./, ""))}`)}</p>`}
${bySlug.has(i.id) && html`<p>Concept: ${conceptLink(i.id)}</p>`}${i.reason && html`<p>Reason: ${i.reason}</p>`}${also(i.alsoFits)}<p class="small">${day(i.date)}${i.from && `, from ${i.from}`}</p>`,
      filter: { playlist: i.playlist, status: i.status },
    })))}` : empty("No ideas yet. Paste one into inbox.md, or ask Claude to add it."),
  };

  const sourceLink = (id: string) => link(`sources.html#${id}`, id);
  const calendar: Page = {
    path: "calendar.html", title: "Calendar", description: "Sourced anniversaries for each playlist, in order through the year.", heading: "Calendar",
    left: plural(d.calendar.length, "anniversary", "anniversaries"), right: plural(new Set(d.calendar.map((c) => c.playlist)).size, "playlist"),
    body: d.calendar.length ? table("Anniversaries", ["Date", "What happened", "Playlist", "Source"], [...d.calendar].sort((a, b) => a.date.slice(5).localeCompare(b.date.slice(5))).map((c) => [day(c.date), c.event, nameOf(c.playlist), sourceLink(c.source)]))
      : empty("No anniversaries yet. Dates get added once a source has been opened for each one."),
  };
  const primary = d.sources.filter((x) => x.type === "primary").length;
  const allSources: Page = {
    path: "sources.html", title: "All sources", description: "Every source used or tried, with its type and a usefulness score.", heading: "All sources",
    left: `${primary} primary`, right: `${d.sources.length - primary} secondary`,
    body: d.sources.length ? html`<h2 class="hide">Every source</h2>${filters("sources", [
      { name: "type", label: "Type", options: [["primary", "Primary"], ["secondary", "Secondary"]] },
      { name: "score", label: "Usefulness", options: [5, 4, 3, 2, 1].map((n) => [String(n), `${n} of 5`]) },
    ])}${entries(d.sources.map((x) => sourceEntry(x)))}` : empty("No sources yet. Each one is added when it’s opened during research."),
  };
  const allKeywords: Page = {
    path: "keywords.html", title: "All keywords", description: "Every search run so far, what it was for and whether to use it again.", heading: "All keywords",
    left: plural(d.keywords.length, "search", "searches"), right: `${d.keywords.filter((k) => k.reuse === "yes").length} worth reusing`,
    body: d.keywords.length ? table("Searches", ["Search", "Looking for", "For", "Purpose", "Found", "Use again"], d.keywords.map((k) => [k.term, k.description, k.concept ? conceptLink(k.concept) : k.playlist && nameOf(k.playlist), capital(k.purpose!), k.found, capital(k.reuse!)]))
      : empty("No searches yet."),
  };
  const corrections: Page = {
    path: "corrections.html", title: "Corrections", description: "Every correction made after publishing, with the fix and the source behind it.", heading: "Corrections",
    left: plural(d.corrections.length, "correction"), right: plural(new Set(d.corrections.map((c) => c.concept)).size, "video"),
    body: d.corrections.length ? table("Corrections", ["Date", "Video", "What was wrong", "The fix", "Source"], d.corrections.map((c) => [day(c.date), conceptLink(c.concept), c.wrong, c.fix, sourceLink(c.source)]))
      : empty("Nothing to correct so far. If a viewer spots a mistake, ask Claude to log it."),
  };
  const logs: Page = {
    path: "logs.html", title: "Logs", description: "Each run of the skill with its tokens and estimated cost, and YouTube results by video.", heading: "Logs",
    left: plural(d.runs.length, "run"), right: `${plural(d.youtube.length, "video")} published`,
    body: html`${section("runs", "Runs", d.runs.length ? table("Runs", ["Date", "Offered", "Chosen", "Approved", "Searches", "Links opened", "Tokens", "Estimated cost"], d.runs.map((r) => [
      day(r.date), r.offered.length, r.chosen ?? "Nothing", r.approvals.map(capital).join(", ") || "Nothing", r.searches, r.opened,
      typeof r.tokens === "string" ? "Not available" : Object.values(r.tokens).reduce((a, b) => a + b, 0).toLocaleString("en-US"), typeof r.costEstimateUsd === "string" ? "Not available" : `$${r.costEstimateUsd.toFixed(2)}`,
    ])) : empty("No runs yet."))}
${section("videos", "Videos in progress", d.videos.length ? table("Videos in progress", ["Concept", "Next", "Last logged", "Updated"], d.videos.map((v) => [conceptLink(v.concept), v.next, v.log.at(-1)?.what ?? "Nothing yet", day(v.updated)])) : empty("No videos started yet."))}
${section("youtube", "YouTube results", d.youtube.length ? table("YouTube results", ["Video", "Published", "Views", "Watch hours", "Click-through", "Retention"], d.youtube.map((v) => [link(v.link!, v.title!), day(v.published!), Number(v.views).toLocaleString("en-US"), v.watch_hours, `${v.ctr_percent}%`, `${v.retention_percent}%`]))
      : empty("Nothing published yet. Results get added after the first video."))}`,
  };
  return [home, libraryPage(d.library, d.concepts.map((c) => c.concept), d.playlists), ...conceptPages, playlists, ...topicPages, ideas, calendar, allSources, allKeywords, corrections, logs, guidePage(d.guide)];
}

export const pageText = page;
