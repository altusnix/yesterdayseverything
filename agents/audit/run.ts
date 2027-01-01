import { parseArgs } from "node:util";
import { ROOT } from "../shared/env.ts";
import { AREAS, audit, auditRepo, episodes } from "./audit.ts";
import type { Finding } from "./audit.ts";

// Only reads, so it works with the pipeline switch off.
const show = (findings: readonly Finding[]) => AREAS.flatMap((area) => {
  const mine = findings.filter((f) => f.area === area);
  return mine.length ? [`\n${area}`, ...mine.filter((f) => f.broken).map((f) => `- BROKEN: ${f.text}`), ...mine.filter((f) => !f.broken).map((f) => `- Judge: ${f.text}`)] : [];
});

try {
  const { positionals, values: { root, data } } = parseArgs({ allowPositionals: true, options: { root: { type: "string", default: ROOT }, data: { type: "string" } } });
  let broken = false;
  for (const slug of positionals.length ? positionals : episodes(root)) {
    const { status, findings, skipped } = audit(root, slug, { data });
    broken ||= findings.some((f) => f.broken);
    console.log([`\n# ${slug} (${status})`, ...(findings.length ? show(findings) : ["Nothing broken"]), ...(skipped.length ? ["\nNot checked:", ...skipped.map((s) => `- ${s}`)] : [])].join("\n"));
  }
  const repo = auditRepo(root);
  broken ||= repo.length > 0;
  console.log(["\n# Files in git", ...(repo.length ? show(repo) : ["Nothing there that shouldn't be"])].join("\n"));
  if (broken) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
