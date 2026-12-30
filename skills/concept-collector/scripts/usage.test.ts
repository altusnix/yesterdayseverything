import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { tempDir } from "./fixtures.ts";
import { sessionUsage } from "./usage.ts";

const reply = (id: string, output: number, more: object = {}, usage: object = {}) => JSON.stringify({
  timestamp: "2026-01-02T10:00:00Z", ...more,
  message: { id, model: "claude-opus-5-6", usage: {
    input_tokens: 1_000_000, output_tokens: output, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 1_000_000,
    cache_creation: { ephemeral_1h_input_tokens: 1_000_000, ephemeral_5m_input_tokens: 0 }, ...usage } },
});
function logs(main: string[], sub: string[] = []): string {
  const root = tempDir();
  mkdirSync(join(root, "project/abc/subagents"), { recursive: true });
  writeFileSync(join(root, "project/abc.jsonl"), main.join("\n") + "\n");
  if (sub.length) writeFileSync(join(root, "project/abc/subagents/agent-1.jsonl"), sub.join("\n"));
  return root;
}

test("a reply logged several times counts once, at its last figures", () => {
  const { tokens, costEstimateUsd } = sessionUsage("abc", { logs: logs([reply("a", 5), reply("a", 1_000_000), '{"type":"user"}']) });
  assert.deepEqual(tokens, { input: 1_000_000, output: 1_000_000, cacheRead: 1_000_000, cacheWrite: 1_000_000 });
  // Opus 5.6: $4 in, $20 out, $0.20 cache read, $8 one-hour cache write
  assert.equal(costEstimateUsd, 32.2);
});

test("subagents count, and a start time leaves out earlier replies", () => {
  const root = logs([reply("a", 1), reply("b", 1, { timestamp: "2026-01-02T12:00:00Z" })], [reply("c", 1, { timestamp: "2026-01-02T12:30:00Z" })]);
  const count = (since?: string) => (sessionUsage("abc", { logs: root, since }).tokens as { output: number }).output;
  assert.equal(count(), 3);
  assert.equal(count("2026-01-02T11:00:00Z"), 2);
});

test("fast replies cost double", () => {
  assert.equal(sessionUsage("abc", { logs: logs([reply("a", 1_000_000, {}, { speed: "fast" })]) }).costEstimateUsd, 64.4);
});

test("nothing is made up when the logs or the price are missing", () => {
  assert.deepEqual(sessionUsage("nope", { logs: logs([]) }), { tokens: "not available", costEstimateUsd: "not available" });
  const unknown = logs([reply("a", 7).replace("claude-opus-5-6", "claude-new-9")]);
  assert.equal(sessionUsage("abc", { logs: unknown }).costEstimateUsd, "not available");
  assert.notEqual(sessionUsage("abc", { logs: unknown }).tokens, "not available");
});
