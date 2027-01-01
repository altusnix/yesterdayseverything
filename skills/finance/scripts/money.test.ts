import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { REPO } from "../../concept-collector/scripts/store.ts";
import { addEntry, addReceipt, checkLedger, dueNext, money, nextDate, readLedger, readRows, toCents, totals, voidEntry } from "./ledger.ts";
import type { New } from "./ledger.ts";

// Made-up payments in a temporary folder. Never the real Finance folder.
let root = "", receipt = "";
const ledger = () => join(root, "Finance");
const pay = (more: Partial<New> = {}) => addEntry(ledger(), { type: "expense", date: "2026-01-31", vendor: "Made-up Tools", category: "Software", amount: "10", ...more });
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "money-"));
  receipt = join(root, "scan.PDF");
  writeFileSync(receipt, "a receipt");
});

test("amounts are read as cents, and anything unclear is refused", () => {
  assert.deepEqual(["12.99", "$1,234.5", "7", "0.07"].map(toCents), [1299, 123450, 700, 7]);
  for (const bad of ["", "-5", "12.999", "1,23", "€5", "ten"]) assert.throws(() => toCents(bad), /isn't an amount/);
  assert.deepEqual([money(123450), money(-7)], ["$1,234.50", "-$0.07"]);
});

test("a payment is saved with a copy of its receipt, and the original stays", () => {
  const row = pay({ receipt, vendor: "Made-up, “Tools”" });
  assert.equal(row.receipt, "receipts/2026/2026-01-31-made-up-tools-1.pdf");
  assert.ok(existsSync(receipt) && existsSync(join(ledger(), row.receipt)));
  assert.equal(readLedger(ledger())[0]!.vendor, "Made-up, “Tools”");
  assert.deepEqual(checkLedger(ledger(), "2026-02-01"), []);
});

test("bad details save nothing", () => {
  for (const [more, why] of [[{ date: "2026-02-30" }, /isn't a date/], [{ date: "2999-01-01" }, /hasn't happened/], [{ category: "Fun" }, /isn't a category/], [{ amount: "0" }, /zero/], [{ percent: "150" }, /1 to 100/], [{ vendor: " " }, /who was paid/], [{ type: "gift" }, /isn't one of/], [{ type: "income" }, /isn't a category/], [{ receipt: "/nowhere.pdf" }, /no file/]] as const) assert.throws(() => pay(more), why);
  assert.ok(!existsSync(join(ledger(), "ledger.csv")));
});

test("the same payment twice needs a second yes", () => {
  pay();
  assert.throws(() => pay({ amount: "$10.00", vendor: "made-up tools" }), /already \$10\.00/);
  pay({ again: true });
  assert.match(checkLedger(ledger()).join("\n"), /Numbers 1 and 2 look the same/);
});

test("totals use the channel's share, take off refunds and never drift", () => {
  for (let i = 0; i < 10; i++) pay({ amount: "0.10", again: true });
  pay({ amount: "20", percent: "50", vendor: "Shared App", episode: "a-made-up-house" });
  pay({ type: "refund", amount: "1", date: "2026-02-01" });
  pay({ type: "income", category: "Ads", amount: "30.00", date: "2026-02-10", vendor: "Made-up Ads" });
  const t = totals(readLedger(ledger()), { period: "2026", percent: 25 });
  assert.deepEqual([t.spent, t.income, t.net, t.personal, t.setAside], [1000, 3000, 2000, 1000, 500]);
  assert.deepEqual(t.months, [["2026-01", 1100, 0], ["2026-02", -100, 3000]]);
  assert.deepEqual(t.episodes, [["a-made-up-house", 1000, 0]]);
  assert.equal(totals(readLedger(ledger()), { period: "2026-01", percent: 25 }).setAside, 0, "a loss sets nothing aside");
  assert.throws(() => totals([], { period: "Jan" }), /year like/);
});

test("a voided entry leaves the totals but keeps its row", () => {
  pay();
  assert.throws(() => voidEntry(ledger(), "1", " "), /Say why/);
  voidEntry(ledger(), "1", "Logged by mistake");
  assert.equal(readLedger(ledger()).length, 0);
  assert.equal(readRows(ledger())[0]!.void, "Logged by mistake");
  assert.equal(pay().id, "2", "numbers are never used again");
  assert.throws(() => voidEntry(ledger(), "9", "x"), /no number 9/);
});

test("a receipt can be added later, and never replaces one", () => {
  pay();
  assert.match(checkLedger(ledger())[0]!, /no receipt/);
  addReceipt(ledger(), "1", receipt);
  assert.throws(() => addReceipt(ledger(), "1", receipt), /already has a receipt/);
});

test("check finds stray and missing receipts", () => {
  pay({ receipt });
  mkdirSync(join(ledger(), "receipts/2025"), { recursive: true });
  writeFileSync(join(ledger(), "receipts/2025/stray.pdf"), "x");
  const file = join(ledger(), "ledger.csv");
  writeFileSync(file, readFileSync(file, "utf8").replace("-tools-1.pdf", "-gone-1.pdf"));
  const found = checkLedger(ledger()).join("\n");
  assert.match(found, /its receipt is missing/);
  assert.match(found, /receipts\/2025\/stray\.pdf isn't in the ledger/);
});

test("subscriptions come due on the right day, and stop when repeats is cleared", () => {
  assert.deepEqual([nextDate("2026-01-31", "monthly"), nextDate("2026-12-15", "monthly"), nextDate("2024-02-29", "yearly")], ["2026-02-28", "2027-01-15", "2025-02-28"]);
  pay({ repeats: "monthly" });
  pay({ repeats: "monthly", date: "2026-02-28" });
  assert.deepEqual(dueNext(readLedger(ledger()), "2026-03-15").map((d) => [d.next, d.late]), [["2026-03-31", false]]);
  assert.match(checkLedger(ledger(), "2026-04-02").join("\n"), /was due 2026-03-31/);
  pay({ date: "2026-03-31" });
  assert.deepEqual(dueNext(readLedger(ledger())), []);
});

test("a ledger edited in a spreadsheet app still reads, and a broken row stops the math", () => {
  pay({ amount: "1234.50" });
  const file = join(ledger(), "ledger.csv");
  const text = readFileSync(file, "utf8");
  writeFileSync(file, `\uFEFF${text.replace("1234.50", '"$1,234.50"').replace("2026-01-31", "1/31/26").replaceAll("\n", "\r\n")},,,,,,,,,,,,\r\n`);
  assert.deepEqual([readLedger(ledger())[0]!.cents, readLedger(ledger())[0]!.date], [123450, "2026-01-31"]);
  writeFileSync(file, text.replace("1234.50", "about 12"));
  assert.throws(() => readLedger(ledger()), /Row 2: “about 12” isn't an amount/);
  assert.throws(() => pay(), /Fix these/);
  writeFileSync(file, text.replace("note,void", "note,void,mine"));
  assert.throws(() => pay(), /doesn't know: mine/);
});

test("the skill is linked, short, and names only real commands", () => {
  const link = join(REPO, ".claude/skills/finance");
  const text = readFileSync(join(link, "SKILL.md"), "utf8");
  assert.match(text, /^name: finance$/m);
  assert.ok((/^description: (.*)$/m.exec(text)?.[1] ?? "").length <= 1024 && text.length < 18_000);
  const run = (...args: string[]) => spawnSync("/bin/sh", [join(link, "scripts/run.sh"), ...args], { encoding: "utf8", cwd: "/", env: { HOME: process.env.HOME, PATH: "/usr/bin:/bin" } });
  const real = new Set([...run().stderr.matchAll(/^ {2}([a-z]+) /gm)].map((m) => m[1]!));
  const used = [...text.matchAll(/`money ([a-z]+)/g)].map((m) => m[1]!);
  assert.ok(used.length > 8);
  assert.deepEqual(used.filter((c) => !real.has(c)), []);
  const saved = run("add", "expense", "--date", "2026-01-02", "--amount", "5", "--vendor", "Made-up", "--category", "Other", "--root", ledger());
  assert.match(saved.stdout, /Saved number 1.*\nNo receipt yet/, saved.stderr);
  assert.match(run("total", "2026", "--root", ledger()).stdout, /Spent \$5\.00\. Earned \$0\.00\. Loss \$5\.00/);
});
