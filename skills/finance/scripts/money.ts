import { parseArgs } from "node:util";
import { CATEGORIES, FINANCE, addEntry, addReceipt, checkLedger, dueNext, money, readLedger, totals, voidEntry } from "./ledger.ts";

const HELP = `Usage: money <command>

  add <expense | refund | income> --date 2027-01-31 --amount 12.99 --vendor "<name>" --category "<category>"
      [--what "..."] [--receipt <file>] [--percent 50] [--repeats monthly | yearly] [--episode <slug>] [--note "..."] [--again]
                              log one payment. --percent is the channel's share. --again allows a second one just like it
  receipt <id> <file>         add a receipt to an entry that has none
  void <id> --why "..."       take an entry out of the totals. The row stays
  list [period]               every entry. A period is a year like 2027 or a month like 2027-01
  total [period] [--set-aside 25]
                              add it all up. --set-aside is the percent of profit Robyn's CPA said to save
  due                         when each subscription is charged next
  check                       missing receipts, doubles and charges that aren't logged

Expense categories: ${CATEGORIES.expense.join(", ")}
Income categories: ${CATEGORIES.income.join(", ")}

For a practice run, add --root with a folder to use instead.`;

const list = (title: string, items: readonly string[]) => (items.length ? [`\n${title}`, ...items.map((i) => `- ${i}`)] : []);

try {
  const { positionals: [command = "", first = "", second = ""], values: v } = parseArgs({
    allowPositionals: true,
    options: {
      date: { type: "string", default: "" }, amount: { type: "string", default: "" }, vendor: { type: "string", default: "" }, category: { type: "string", default: "" }, what: { type: "string" }, receipt: { type: "string" },
      percent: { type: "string" }, repeats: { type: "string" }, episode: { type: "string" }, note: { type: "string" }, again: { type: "boolean", default: false }, why: { type: "string", default: "" }, "set-aside": { type: "string" },
      root: { type: "string", default: FINANCE },
    },
  });
  const { root } = v;
  const jobs: Record<string, () => string[]> = {
    add: () => { const r = addEntry(root, { ...v, type: first }); return [`Saved number ${r.id}: ${r.type}, ${r.vendor}, $${r.amount}, ${r.category}, ${r.date}${r.business_percent === "100" ? "" : `, ${r.business_percent}% for the channel`}`, r.receipt ? `Receipt: ${r.receipt}` : "No receipt yet"]; },
    receipt: () => [`Saved ${addReceipt(root, first, second).receipt}`],
    void: () => { const r = voidEntry(root, first, v.why); return [`Voided number ${r.id}: ${r.vendor}, $${r.amount}`]; },
    list: () => {
      const rows = readLedger(root).filter((e) => e.date.startsWith(first)).sort((a, b) => a.date.localeCompare(b.date));
      return rows.length ? rows.map((e) => `${e.id}. ${e.date} ${e.type} ${money(e.cents)} ${e.vendor}${e.what && `, ${e.what}`} (${e.category}${e.business_percent === "100" ? "" : `, ${e.business_percent}% channel`})${e.repeats && ` ${e.repeats}`}${e.type !== "income" && !e.receipt ? " NO RECEIPT" : ""}`) : ["Nothing logged"];
    },
    total: () => {
      const t = totals(readLedger(root), { period: first, percent: v["set-aside"] === undefined ? undefined : Number(v["set-aside"]) });
      const pair = ([name, spent, income]: [string, number, number]) => `${name}: spent ${money(spent)}${income ? `, earned ${money(income)}` : ""}`;
      return [`${first || "All time"}\nSpent ${money(t.spent)}. Earned ${money(t.income)}. ${t.net < 0 ? "Loss" : "Profit"} ${money(Math.abs(t.net))}`,
        ...(t.personal ? [`${money(t.personal)} more was for things outside the channel, and isn't counted`] : []), ...(t.noReceipt ? [`${t.noReceipt} with no receipt`] : []), ...(t.setAside === null ? [] : [`Set aside ${money(t.setAside)} at ${v["set-aside"]}%`]),
        ...list("Spending:", t.categories.map(([n, c]) => `${n}: ${money(c)}`)), ...list("Income:", t.earned.map(([n, c]) => `${n}: ${money(c)}`)), ...list("By month:", t.months.map(pair)), ...list("By episode:", t.episodes.map(pair))];
    },
    due: () => { const d = dueNext(readLedger(root)); return d.length ? d.map((x) => `${x.next}: ${x.vendor}${x.what && `, ${x.what}`}, about ${money(x.amount)}${x.late ? ". LATE, not logged" : ""}`) : ["No subscriptions logged"]; },
    check: () => { const p = checkLedger(root); if (p.length) process.exitCode = 1; return p.length ? list("Look at these:", p) : ["Everything has a receipt and nothing looks wrong"]; },
  };
  if (!Object.hasOwn(jobs, command)) throw new Error(HELP);
  console.log(jobs[command]!().join("\n").trim());
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
