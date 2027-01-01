import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { html } from "../../skills/concept-collector/scripts/html.ts";
import type { Html } from "../../skills/concept-collector/scripts/html.ts";
import type { Checked } from "../intake/review.ts";
import { KIT, THEMES } from "../shared/kit.ts";
import type { Look } from "../shared/kit.ts";
import type { Cue } from "../render/sound.ts";
import type { MapPlan } from "./geo.ts";
import { FILM } from "./storyboard.ts";
import type { Cutaway, Laid, Shot, Storyboard } from "./storyboard.ts";
import { HOLD, readMove } from "./timeline.ts";

// The storyboard as a director would read it: numbered panels in the video's own frame shape, six to a page, with
// the action, narration, sound, camera and length under each one and the transition into the next panel below that.

const PANELS = 6;
/** The usual shot sizes, widest first. */
export const SIZES = { EWS: "extreme wide shot", WS: "wide shot", FS: "full shot", MS: "medium shot", MCU: "medium close-up", CU: "close-up", ECU: "extreme close-up", INSERT: "insert" } as const;
const INTO: Record<string, string> = { dissolve: "DISSOLVE TO:", match: "MATCH CUT TO:", "sound-first": "SOUND BRIDGE TO:" };
const CAMERA = { in: "Push in", out: "Pull out", left: "Pan left", right: "Pan right", still: "Static" } as const;

/** What a shot needs in its frame: footage, a picture, or something drawn for the video. */
export const mediaOf = (shot: Pick<Shot, "type" | "media" | "asset">, asset = shot.asset): string =>
  shot.type === "gap" ? (shot.media === "video" ? "Video" : "Image")
    : asset !== undefined ? (FILM.includes(extname(String(asset)).toLowerCase()) ? "Video" : "Image")
      : shot.type === "drawn-map" ? "Map" : ["opening", "end"].includes(shot.type) ? "Brand film" : shot.type === "chapter" ? "Title card" : "Graphic";
/** The transition into a shot, in the words a script uses. */
export const transitionInto = (shot: Pick<Shot, "into">): string => INTO[shot.into ?? ""] ?? "CUT TO:";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const round = (seconds: number) => `${Number(seconds.toFixed(1))} sec`;

/** Arrows over the frame. A push or pull also shows the frame it ends or starts on, drawn inside. */
function arrows(move: keyof typeof CAMERA): Html | null {
  if (move === "still") return null;
  const d = { left: "M110 45H50M62 35L50 45L62 55", right: "M50 45H110M98 35L110 45L98 55", in: "M8 6L30 17M152 6L130 17M8 84L30 73M152 84L130 73", out: "M30 17L8 6M130 17L152 6M30 73L8 84M130 73L152 84" }[move];
  const heads = { left: "", right: "", in: "M22 18L30 17L26 10M138 18L130 17L134 10M22 72L30 73L26 80M138 72L130 73L134 80", out: "M16 5L8 6L12 13M144 5L152 6L148 13M16 85L8 84L12 77M144 85L152 84L148 77" }[move];
  return html`<svg class="move" viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true">${[1, 2].map((n) => html`<path class="p${n}" d="${d}${heads}"/>`)}${(move === "in" || move === "out") && html`<rect x="32" y="18" width="96" height="54"/>`}</svg>`;
}

/** Where a map's places sit from each other, and the route between them. The video draws the real map. */
function sketch({ places }: MapPlan): Html {
  const points = places.flatMap((p) => [...(p.via ?? []), p.at]);
  const [lat, lon] = [0, 1].map((i) => points.map((p) => p[i]!)) as [number[], number[]];
  const wide = Math.max(Math.max(...lon) - Math.min(...lon), (Math.max(...lat) - Math.min(...lat)) * 1.4, 0.01);
  const x = (at: [number, number]) => 65 + ((at[1] - (Math.max(...lon) + Math.min(...lon)) / 2) / wide) * 70;
  const y = (at: [number, number]) => 45 - ((at[0] - (Math.max(...lat) + Math.min(...lat)) / 2) / wide) * 70;
  return html`<svg class="sketch" viewBox="0 0 160 90" aria-hidden="true">${places.map((p, i) => i > 0 && p.leg && html`<path${p.leg === "dashed" && html` stroke-dasharray="4 3"`} d="M${[places[i - 1]!.at, ...(p.via ?? []), p.at].map((at) => `${x(at).toFixed(1)} ${y(at).toFixed(1)}`).join("L")}"/>`)}
${places.map((p) => html`<circle cx="${x(p.at).toFixed(1)}" cy="${y(p.at).toFixed(1)}" r="2.5"/><text x="${(x(p.at) + 5).toFixed(1)}" y="${(y(p.at) + 2.5).toFixed(1)}">${p.name}</text>`)}</svg>`;
}

interface Panel { shot: Laid; id: string; picture: Cutaway | null; n: number; of: number; section: string; at: number; seconds: number }

const CSS = `
body{max-width:1500px;--ink:var(--on-surface,#171614);--paper:var(--surface,#ecece9);--red:var(--surface-alt,#9b2a1a);--soft:var(--ink);background:var(--paper);color:var(--ink);font-family:var(--font-text,Arial,sans-serif);color-scheme:light}
h1,h2{font-family:var(--font-headline,Impact,sans-serif);font-weight:900;line-height:1}h1{font-size:52px;margin:8px 0}h2{font-size:30px;margin:0}
.facts{display:flex;flex-wrap:wrap;gap:6px 28px;margin:12px 0}.key{max-width:80ch}
.sheet{margin-top:36px;border-top:4px solid var(--ink);padding-top:12px}.head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 24px}
.panels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px 20px;list-style:none;padding:0;margin:14px 0 0}
.panels li{display:flex;flex-direction:column;min-width:0}.bar{display:flex;justify-content:space-between;gap:8px;font-weight:600;margin:0 0 4px}
.frame{position:relative;aspect-ratio:16/9;border:3px solid var(--ink);background:#fff;overflow:hidden;color:#171614}.tall .frame{aspect-ratio:9/16;max-width:230px;width:100%;margin:0 auto}
.frame img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.grey img{filter:grayscale(1)}
.frame img.close{inset:0 auto auto 0;height:auto;max-width:none}
.words{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:26px 18px 10px;font:900 clamp(18px,2vw,30px)/1.05 var(--font-headline,Impact,sans-serif)}.words p{margin:3px 0}
.place{background:linear-gradient(to top right,transparent calc(50% - 1px),#171614 50%,transparent calc(50% + 1px)),linear-gradient(to bottom right,transparent calc(50% - 1px),#171614 50%,transparent calc(50% + 1px)),#fff;border-style:dashed;border-color:var(--red)}
.place .need{position:absolute;left:50%;top:50%;width:80%;transform:translate(-50%,-50%);background:#fff;padding:6px 10px;text-align:center;font-weight:600;border:2px solid #171614}
svg.move,svg.sketch{position:absolute;inset:0;width:100%;height:100%}.move path,.move rect{fill:none;vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-linejoin:round}.move .p1{stroke:#fff;stroke-width:8}.move .p2{stroke:#9b2a1a;stroke-width:4}.move rect{stroke:#9b2a1a;stroke-width:2;stroke-dasharray:6 5}
.sketch path{fill:none;stroke:#9b2a1a;stroke-width:1.5}.sketch circle{fill:#171614}.sketch text{font:600 7px Arial,sans-serif}
dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:3px 10px;margin:8px 0;font-size:15px;line-height:1.35}dt{font-weight:600}dd{margin:0;overflow-wrap:anywhere}
.next{margin:auto 0 0;padding-top:6px;border-top:2px solid var(--ink);text-align:right;font-weight:600}.next span{font-weight:400}
@media(max-width:900px){.panels{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:560px){.panels{grid-template-columns:minmax(0,1fr)}h1{font-size:38px}}
@media print{@page{size:landscape;margin:10mm}body{padding:0;max-width:none;background:#fff}nav,.key{display:none}.sheet{break-before:page;margin:0;border-top-width:2px}.panels{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 14px}.panels li{break-inside:avoid}h2{font-size:17pt}.head p,.bar,.next{font-size:9pt}.bar,.next{line-height:1.25}.next{padding-top:3px}dl{font-size:8pt;line-height:1.25;margin:4px 0;gap:0 8px}.frame{width:82%;margin:0 auto;border-width:2px;print-color-adjust:exact;-webkit-print-color-adjust:exact}.tall .frame{width:36mm}}`;

/** The page's own styles, and the brand kit's colors and fonts read from where the kit lives. */
export const boardHead = (): Html => html`${existsSync(join(KIT, "tokens.css")) && html`<link rel="stylesheet" href="${pathToFileURL(join(KIT, "tokens.css")).href}">`}<style>${CSS}</style>`;

export function boardBody({ lines, shots, gaps }: Storyboard, items: readonly Checked[], look: Look, cues: readonly Pick<Cue, "line" | "track">[]): Html {
  const from = (i: number) => shots.slice(i).find((s) => s.lines)?.lines?.[0] ?? lines.length;
  const sections = [...new Set(lines.map((l) => l.section))];
  const videoOf = new Map(lines.map((l) => [l.section, l.video]));
  let at = 0;
  let video = "Video";
  const panels = shots.flatMap((shot, i): Panel[] => {
    const section = lines[(shot.type === "end" ? shots.slice(0, i + 1).findLast((s) => s.lines)?.lines?.[1] ?? 1 : from(i)) - 1]!.section;
    if (videoOf.get(section) !== video) { video = videoOf.get(section)!; at = 0; }
    const cuts: (Cutaway | null)[] = shot.type === "b-roll" ? shot.cuts ?? [] : [shot.asset === undefined ? null : { ...shot, asset: shot.asset }];
    const seconds = (shot.seconds || (HOLD as Record<string, number>)[shot.type] || 0) / cuts.length;
    return cuts.map((picture, n) => {
      const panel = { shot, id: `${i + 1}${cuts.length > 1 ? String.fromCharCode(65 + n) : ""}`, picture, n, of: cuts.length, section, at, seconds };
      at += seconds;
      return panel;
    });
  });
  const sheets = sections.flatMap((section) => {
    const mine = panels.filter((p) => p.section === section);
    return Array.from({ length: Math.ceil(mine.length / PANELS) }, (_, i) => ({ section, first: i === 0, panels: mine.slice(i * PANELS, (i + 1) * PANELS) }));
  });
  const row = (name: string, value: Html | string | null | undefined | false) => value && html`<dt>${name}</dt><dd>${value}</dd>`;

  const draw = (p: Panel): Html => {
    const { shot, picture, n } = p;
    const item = picture && items.find((x) => x.entry.file === picture.asset);
    const media = mediaOf(shot, picture?.asset);
    const move = picture ? readMove(picture.move ?? (shot.type === "b-roll" ? ["in", "out"][n % 2] : undefined)) : null;
    // A close-up shows only its part of the picture, the way the video will.
    const close = picture?.crop && `width:${100 / picture.crop[2]}%;transform:translate(${-100 * picture.crop[0]}%,${-100 * picture.crop[1]}%)`;
    const size = picture?.size ?? (picture?.crop ? "CU" : null);
    const after = panels[panels.indexOf(p) + 1];
    const next = after && videoOf.get(after.section) === videoOf.get(p.section) ? after : null;
    const into = next ? (next.n ? "CUT TO:" : transitionInto(next.shot)) : "END";
    const note = next && !next.n ? [next.shot.transition, next.shot.beat && `${round(next.shot.beat)} of quiet first`].filter(Boolean).join(". ") : "";
    const said = n || !shot.lines ? "" : lines.slice(shot.lines[0] - 1, shot.lines[1]).map((l) => l.text).join(" ");
    const cue = n || !shot.lines ? undefined : cues.find((c) => c.line >= shot.lines![0] && c.line <= shot.lines![1]);
    const sound = [cue && (cue.track ? `Music in: ${cue.track}` : "Music out"), !shot.lines && shot.type === "b-roll" && !n && "Music up, no narration", shot.type === "opening" && "Opening film’s own sound"].filter(Boolean).join(". ");
    const words = shot.type === "gap" ? [] : shot.text ?? (shot.type === "opening" ? ["Opening film"] : shot.type === "end" ? ["End screen"] : []);
    const frame = shot.type === "gap" ? html`<div class="need">Place for ${media.toLowerCase()}: ${shot.need}</div>`
      : picture ? item?.thumb ? html`<img${close && html` class="close" style="${close}"`} src="${pathToFileURL(item.thumb).href}" alt="${item.entry.title}" loading="lazy">` : html`<div class="words"><p>${item?.entry.title ?? picture.asset}</p></div>`
        : shot.map?.places.length ? sketch(shot.map) : html`<div class="words">${words.map((t) => html`<p>${t}</p>`)}</div>`;
    return html`<li><p class="bar"><span>Shot ${p.id}</span><span>${[media, size].filter(Boolean).join(", ")}</span><span>${clock(p.at)}, ${round(p.seconds)}</span></p>
<div class="frame${shot.type === "gap" && " place"}${!picture?.color && " grey"}">${frame}${move && arrows(move)}</div>
<dl>${row("Action", item && shot.type === "b-roll" ? `${item.entry.title}${n ? "" : `. ${shot.why}`}` : shot.why)}${row("Narration", said && `“${said}”`)}${row("Camera", move && `${CAMERA[move]}${picture?.move ? ` (${picture.move})` : ""}${picture?.crop ? ", framed tight on part of the picture" : ""}`)}${row("Map", shot.map && [shot.map.view ?? "places"].flat().join(" to "))}${row("Sound", sound)}${row("On screen", picture && shot.text?.join(" / "))}${row("Label", shot.labels?.[n] ?? shot.label)}${row("Search", shot.search)}</dl>
<p class="next">${into} ${note && html`<span>${note}</span>`}</p></li>`;
  };

  return html`<p class="facts"><span><b>Theme:</b> ${THEMES[look]}</span><span><b>Frame:</b> 16:9, Shorts 9:16</span><span><b>Shots:</b> ${shots.length}</span><span><b>Places to fill:</b> ${gaps.length}</span><span><b>Pages:</b> ${sheets.length}</span></p>
<p class="key">Read left to right. Red arrows show the camera. A crossed box is a place still waiting for video or an image. The words at the foot of each panel are the transition into the next one. Times are estimates until there’s narration.</p>
<nav aria-label="Scenes"><ul>${sections.map((s, i) => html`<li><a href="#scene-${i + 1}">${s}</a></li>`)}</ul></nav>
${sheets.map((sheet, i) => {
  const scene = sections.indexOf(sheet.section) + 1;
  return html`<section class="sheet${videoOf.get(sheet.section) !== "Video" && " tall"}"><div class="head"><h2${sheet.first && html` id="scene-${scene}"`}>Scene ${scene}: ${sheet.section.replace(/^Chapter \d+: /, "")}${!sheet.first && ", continued"}</h2><p>Page ${i + 1} of ${sheets.length}</p></div><ol class="panels">${sheet.panels.map(draw)}</ol></section>`;
})}`;
}
