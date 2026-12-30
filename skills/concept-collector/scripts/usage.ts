import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { NotAvailable, Tokens } from "./schema.ts";
import { readJson } from "./store.ts";

interface Rate { input: number; write5m: number; write1h: number; read: number; output: number; longOver?: number; longMultiplier?: number }
interface Prices { webSearch: number; fastMultiplier: number; perMillion: Record<string, Rate> }
interface Usage {
  input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number;
  cache_creation?: { ephemeral_1h_input_tokens?: number }; server_tool_use?: { web_search_requests?: number } | null; speed?: string;
}
interface Line { timestamp?: string; message?: { id?: string; model?: string; usage?: Usage } }

export interface SessionUsage { tokens: Tokens | NotAvailable; costEstimateUsd: number | NotAvailable }
const NONE: SessionUsage = { tokens: "not available", costEstimateUsd: "not available" };

/** The session's own log, plus one for each subagent it used. */
function logFiles(logs: string, session: string): string[] {
  if (!/^[\w-]+$/.test(session) || !existsSync(logs)) return [];
  return readdirSync(logs).flatMap((project) => {
    const main = join(logs, project, `${session}.jsonl`);
    if (!existsSync(main)) return [];
    const agents = join(logs, project, session, "subagents");
    return [main, ...(existsSync(agents) ? readdirSync(agents).filter((f) => f.endsWith(".jsonl")).map((f) => join(agents, f)) : [])];
  });
}

/** Reads token counts from Claude Code's logs. The cost is an estimate at API list prices, not a bill. */
export function sessionUsage(session: string, options: { logs?: string; since?: string } = {}): SessionUsage {
  const { logs = join(homedir(), ".claude/projects"), since } = options;
  const replies = new Map<string, Line>();
  for (const file of logFiles(logs, session)) for (const text of readFileSync(file, "utf8").split("\n")) {
    let line: Line | null;
    try { line = JSON.parse(text) as Line | null; } catch { continue; }
    if (!line?.message?.id || !line.message.usage) continue;
    if (since && !(Date.parse(line.timestamp ?? "") >= Date.parse(since))) continue;
    // One reply is logged several times as it grows. The last one has the full count.
    replies.set(line.message.id, line);
  }
  if (!replies.size) return NONE;

  const prices = readJson<Prices>(import.meta.dirname, "prices.json");
  const tokens: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let cost: number | null = 0;
  for (const { message } of replies.values()) {
    const usage = message!.usage!;
    const input = usage.input_tokens ?? 0;
    const output = usage.output_tokens ?? 0;
    const read = usage.cache_read_input_tokens ?? 0;
    const write = usage.cache_creation_input_tokens ?? 0;
    tokens.input += input;
    tokens.output += output;
    tokens.cacheRead += read;
    tokens.cacheWrite += write;
    if (!(input + output + read + write)) continue;
    const rate = prices.perMillion[message!.model ?? ""];
    if (!rate || cost === null) { cost = null; continue; }
    const hour = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const long = rate.longOver && input + read + write > rate.longOver ? rate.longMultiplier ?? 1 : 1;
    const fast = usage.speed === "fast" ? prices.fastMultiplier : 1;
    cost += (input * rate.input + output * rate.output + read * rate.read + hour * rate.write1h + (write - hour) * rate.write5m) / 1e6 * long * fast
      + (usage.server_tool_use?.web_search_requests ?? 0) * prices.webSearch;
  }
  return { tokens, costEstimateUsd: cost === null ? "not available" : Math.round(cost * 100) / 100 };
}
