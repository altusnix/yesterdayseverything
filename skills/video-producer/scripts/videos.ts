import { parseArgs } from "node:util";
import { ASSETS, check, okFlag, start } from "../../../agents/intake/index.ts";
import type { Checked, Started } from "../../../agents/intake/index.ts";
import { ROOT, loadEnv } from "../../../agents/shared/env.ts";

const HELP = `Usage: videos <command>

  check "<link>"              show which concept a link points to, and what needs Robyn. Changes nothing.
                              Ask Robyn to confirm it before running start
  start "<link>" [--said "..."] [--confirm "<file>"]...
                              turn a finished concept into an episode folder. Run it again to pick up new assets
                              --said     Robyn's words, when an older script approval needs clearing for video
                              --confirm  an unmatched asset Robyn said belongs to this video
  ok <slug> "<flag>" --said "..."
                              record Robyn's OK on something the fact-check flagged

For a practice run, add --root, --data and --assets with folders to use instead.`;

const list = (title: string, items: readonly string[]) => (items.length ? [`\n${title}`, ...items.map((item) => `- ${item}`)] : []);

function details({ assets, flags }: Pick<Started, "assets" | "flags">): string[] {
  const counts = new Map<string, number>();
  for (const { asset_type: type = "Other" } of assets.use) counts.set(type, (counts.get(type) ?? 0) + 1);
  const types = [...counts].map(([type, count]) => `${type} ${count}`);
  const open = flags.filter((f) => f.needsOk && !f.ok);
  return [
    `Assets it can use: ${assets.use.length}${types.length ? ` (${types.join(", ")})` : ""}`,
    ...list("Refused:", assets.refused.map((r) => `${r.file}: ${r.why}`)),
    ...list("Not matched to any video. Ask Robyn, then add --confirm for each one that belongs here:", assets.unmatched),
    ...list("Flags from the fact-check. Show Robyn every one:", flags.map((f) => f.text + (f.ok ? ` (OK'd: “${f.ok.said}”)` : ""))),
    ...list("Needs Robyn's OK before narrating:", open.map((f) => f.text)),
  ];
}

const report = (s: Started): string => [
  `${s.title}\nEpisode: episodes/${s.slug}`, s.changed.length ? `Changed: ${s.changed.join(", ")}` : "Nothing changed", ...details(s),
].join("\n");

const preview = (c: Checked): string => [
  `${c.title}\nPlaylist: ${c.playlist}\nConcept: ${c.page}\nScript: ${c.scriptPage}`,
  `Script approved ${c.approvedOn}. ${c.needsClearing ? "That was before it counted as Gate 1, so ask Robyn if it's cleared for video" : "It's cleared for video"}`,
  c.started ? "Already started" : "Not started yet", ...details(c), "\nNothing was changed. Ask Robyn if this is the right concept.",
].join("\n");

try {
  const { positionals: [command, first = "", second = ""], values } = parseArgs({
    allowPositionals: true,
    options: {
      said: { type: "string", default: "" }, confirm: { type: "string", multiple: true, default: [] },
      root: { type: "string", default: ROOT }, data: { type: "string" }, assets: { type: "string", default: ASSETS },
    },
  });
  loadEnv();
  if (command === "check" && first) console.log(preview(check(first, values.root, values)));
  else if (command === "start" && first) console.log(report(await start(first, values.root, values)));
  else if (command === "ok" && first && second) console.log(`Recorded Robyn's OK on: ${okFlag(values.root, first, second, values.said)}`);
  else throw new Error(HELP);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
