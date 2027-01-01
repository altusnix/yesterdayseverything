import { bullets, empty, html, link, plural, section, table } from "./html.ts";
import type { Html, Page } from "./html.ts";
import { slugify } from "./store.ts";

// The "How this works" page. It's read from skills/README.md, so there's only one copy to keep up to date.

/** The parts of the guide that help with making a show. The rest is about working on the project's files. */
export const SHOWN = ["How a video gets made", "The skills", "The agents", "Picking up where you left off"] as const;

/** Bold, code and links. A link to a file in the project becomes plain text, since the site doesn't have that file. */
function inline(text: string): Html {
  const out: (Html | string)[] = [];
  let from = 0;
  for (const match of text.matchAll(/\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g)) {
    const [all, bold, code, words, href] = match;
    out.push(text.slice(from, match.index), bold ? html`<b>${inline(bold)}</b>` : code ? html`<code>${code}</code>` : /^https?:/.test(href!) ? link(href!, words!) : inline(words!));
    from = match.index + all.length;
  }
  return html`${out}${text.slice(from)}`;
}

function block(text: string, name: string): Html {
  const lines = text.split("\n").filter((line) => !line.startsWith("- **Full instructions:**"));
  const first = lines[0] ?? "";
  if (first.startsWith("### ")) return html`<h3>${inline(first.slice(4))}</h3>`;
  if (first.startsWith("|")) {
    const rows = lines.slice(2).map((line) => line.split("|").slice(1, -1).map((cell) => inline(cell.trim())));
    return table(name, lines[0]!.split("|").slice(1, -1).map((cell) => cell.trim()), rows);
  }
  if (first.startsWith("- ")) return bullets(lines.map((line) => inline(line.replace(/^- /, ""))));
  if (/^\d+\. /.test(first)) return html`<ol class="numbers">${lines.map((line) => html`<li>${inline(line.replace(/^\d+\. /, ""))}</li>`)}</ol>`;
  return html`<p>${inline(lines.join(" "))}</p>`;
}

export function guidePage(guide: string): Page {
  const parts = new Map(guide.split(/^## /m).slice(1).map((part) => [part.split("\n", 1)[0]!.trim(), part.slice(part.indexOf("\n")).trim()]));
  const shown = SHOWN.filter((name) => parts.has(name));
  const skills = parts.get("The skills")?.match(/^### /gm)?.length ?? 0;
  const agents = new Set(guide.match(/\]\(agents\/[a-z-]+\.md\)/g)).size;
  return {
    path: "how-this-works.html", title: "How this works", description: "Every skill and agent behind the channel, what each one does and what it needs from you.", heading: "How this works",
    left: plural(skills, "skill"), right: plural(agents, "agent"),
    body: shown.length ? html`${shown.map((name) => section(slugify(name), name, html`${parts.get(name)!.split(/\n\s*\n/).map((text) => block(text, name))}`))}` : empty("The guide is missing. It should be in skills/README.md."),
  };
}
