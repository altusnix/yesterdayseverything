import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import { isDate, parseCsv, slugify, toCsvLine, today } from "../../concept-collector/scripts/store.ts";

/** Robyn's finance folder. It's on the Desktop so receipts and amounts never go in git. */
export const FINANCE = join(homedir(), "Desktop/Yesterdays Everything/Finance");

export const CATEGORIES = {
  expense: ["Software", "AI and cloud", "Equipment", "Domain and hosting", "Music and footage", "Books and research", "Travel", "Insurance", "Professional fees", "Filing fees", "Other"],
  income: ["Ads", "Affiliate links", "Memberships and tips", "Sponsors", "Other income"],
} as const;
/** A refund lowers spending in the category the money came from. */
export const TYPES = ["expense", "refund", "income"] as const;
export type Type = (typeof TYPES)[number];
export const categoriesFor = (type: Type): readonly string[] => CATEGORIES[type === "income" ? "income" : "expense"];

const COLUMNS = ["id", "date", "type", "category", "vendor", "what", "amount", "business_percent", "repeats", "episode", "receipt", "note", "void"] as const;
export type Row = Record<(typeof COLUMNS)[number], string>;
export interface Entry extends Row { /** Full amount in cents. */ cents: number; /** The channel's share in cents. */ share: number; year: string; month: string }

/** Reads "$1,234.50" as cents. Money is never added up as decimals, because those drift. */
export function toCents(text: string): number {
  const match = /^\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) throw new Error(`“${text}” isn't an amount in dollars, such as 12.99`);
  return Number(match[1]!.replaceAll(",", "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
export const money = (cents: number): string => `${cents < 0 ? "-" : ""}$${Math.floor(Math.abs(cents) / 100).toLocaleString("en-US")}.${String(Math.abs(cents) % 100).padStart(2, "0")}`;

/** What's wrong with a row, in plain words. */
export function rowProblems(row: Row): string[] {
  const problems: string[] = [];
  const say = (ok: boolean, text: string) => { if (!ok) problems.push(text); };
  say(/^\d+$/.test(row.id), "it has no id number");
  say(isDate(row.date), `“${row.date}” isn't a date like 2027-01-31`);
  const known = (TYPES as readonly string[]).includes(row.type);
  say(known, `“${row.type}” isn't one of ${TYPES.join(", ")}`);
  if (known) say(categoriesFor(row.type as Type).includes(row.category), `“${row.category}” isn't a category. Use ${categoriesFor(row.type as Type).join(", ")}`);
  say(!!row.vendor.trim(), "it doesn't say who was paid, or who paid");
  try { say(toCents(row.amount) > 0, "the amount is zero"); } catch (error) { problems.push((error as Error).message); }
  say(/^\d{1,3}$/.test(row.business_percent) && Number(row.business_percent) >= 1 && Number(row.business_percent) <= 100, `the business share “${row.business_percent}” isn't 1 to 100`);
  say(["", "monthly", "yearly"].includes(row.repeats), `“${row.repeats}” isn't monthly or yearly`);
  return problems;
}

const fileIn = (root: string) => join(root, "ledger.csv");

/** Excel rewrites 2027-01-31 as 1/31/27 when it saves, so this turns it back. */
const plainDate = (text: string) => text.replace(/^(\d{1,2})\/(\d{1,2})\/(?:20)?(\d{2})$/, (_, m: string, d: string, y: string) => `20${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`);

/** Reads the ledger as it is now, including anything Robyn changed in a spreadsheet app. */
export function readRows(root: string): Row[] {
  if (!existsSync(fileIn(root))) return [];
  const [header = [], ...rows] = parseCsv(readFileSync(fileIn(root), "utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"));
  const names = header.map((h) => h.trim());
  const missing = COLUMNS.filter((c) => !names.includes(c));
  if (missing.length) throw new Error(`ledger.csv is missing these columns: ${missing.join(", ")}`);
  const extra = names.filter((n) => !(COLUMNS as readonly string[]).includes(n));
  // Saving again would drop a column this script doesn't know, so it stops instead.
  if (extra.length) throw new Error(`ledger.csv has columns this doesn't know: ${extra.map((e) => e || "(blank)").join(", ")}. Use the note column instead`);
  return rows.filter((cells) => cells.some((c) => c.trim())).map((cells) => Object.fromEntries(COLUMNS.map((c) => [c, (cells[names.indexOf(c)] ?? "").trim()])) as Row).map((row) => ({ ...row, date: plainDate(row.date) }));
}

/** Every row that counts. Stops if one can't be read, because a total that skips a row is wrong. */
export function readLedger(root: string): Entry[] {
  const rows = readRows(root);
  const bad = rows.flatMap((r, i) => rowProblems(r).map((p) => `Row ${i + 2}: ${p}`));
  const ids = rows.map((r) => r.id);
  bad.push(...[...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].map((id) => `Two rows have the id ${id}`));
  if (bad.length) throw new Error(`Fix these in ledger.csv first:\n${bad.map((b) => `- ${b}`).join("\n")}`);
  return rows.filter((r) => !r.void).map((r) => {
    const cents = toCents(r.amount);
    return { ...r, cents, share: Math.round((cents * Number(r.business_percent)) / 100), year: r.date.slice(0, 4), month: r.date.slice(0, 7) };
  });
}

function save(root: string, rows: readonly Row[]): void {
  mkdirSync(root, { recursive: true });
  const text = [toCsvLine(COLUMNS), ...rows.map((r) => toCsvLine(COLUMNS.map((c) => r[c])))].join("");
  writeFileSync(`${fileIn(root)}.tmp`, text);
  renameSync(`${fileIn(root)}.tmp`, fileIn(root));
}

/** Copies a receipt in under a name that says what it is. The original stays where it was. */
function fileReceipt(root: string, row: Row, from: string): string {
  if (!existsSync(from)) throw new Error(`There's no file at ${from}`);
  const name = `receipts/${row.date.slice(0, 4)}/${row.date}-${slugify(row.vendor) || "receipt"}-${row.id}${extname(from).toLowerCase()}`;
  mkdirSync(join(root, "receipts", row.date.slice(0, 4)), { recursive: true });
  // Never replaces a receipt that's already there.
  copyFileSync(from, join(root, name), constants.COPYFILE_EXCL);
  return name;
}

export interface New {
  type: string; date: string; vendor: string; category: string; amount: string;
  what?: string; percent?: string; repeats?: string; episode?: string; receipt?: string; note?: string; again?: boolean;
}

export function addEntry(root: string, item: New): Row {
  readLedger(root);
  const rows = readRows(root);
  const row: Row = {
    id: String(Math.max(0, ...rows.map((r) => Number(r.id))) + 1), date: item.date, type: item.type, category: item.category, vendor: item.vendor.trim(), what: item.what ?? "",
    amount: item.amount, business_percent: item.percent ?? "100", repeats: item.repeats ?? "", episode: item.episode ?? "", receipt: "", note: item.note ?? "", void: "",
  };
  const problems = rowProblems(row);
  if (!problems.length && row.date > today()) problems.push(`${row.date} hasn't happened yet. Log it once the money moves`);
  if (problems.length) throw new Error(`Not saved:\n${problems.map((p) => `- ${p}`).join("\n")}`);
  const cents = toCents(row.amount);
  row.amount = (cents / 100).toFixed(2);
  const twin = rows.find((r) => !r.void && r.type === row.type && r.date === row.date && slugify(r.vendor) === slugify(row.vendor) && toCents(r.amount) === cents);
  if (twin && !item.again) throw new Error(`Not saved. Number ${twin.id} is already ${money(cents)} for ${twin.vendor} on ${twin.date}. If this is a second one, add --again`);
  if (item.receipt) row.receipt = fileReceipt(root, row, item.receipt);
  save(root, [...rows, row]);
  return row;
}

function change(root: string, id: string, update: (row: Row) => void): Row {
  const rows = readRows(root);
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error(`There's no number ${id} in the ledger`);
  if (row.void) throw new Error(`Number ${id} is already voided: ${row.void}`);
  update(row);
  save(root, rows);
  return row;
}

export const addReceipt = (root: string, id: string, file: string): Row => change(root, id, (row) => {
  if (row.receipt) throw new Error(`Number ${id} already has a receipt: ${row.receipt}`);
  row.receipt = fileReceipt(root, row, file);
});

/** Takes an entry out of the totals but keeps the row, so there's a record of it. */
export const voidEntry = (root: string, id: string, why: string): Row => change(root, id, (row) => {
  if (!why.trim()) throw new Error("Say why with --why");
  row.void = why.trim();
});

export interface Totals {
  spent: number; income: number; net: number;
  categories: [name: string, cents: number][]; earned: [name: string, cents: number][]; months: [month: string, spent: number, income: number][]; episodes: [slug: string, spent: number, income: number][];
  /** Spending that isn't the channel's share. */
  personal: number; noReceipt: number; setAside: number | null;
}

const signed = (e: Entry) => (e.type === "refund" ? -e.share : e.share);
const sum = (list: readonly Entry[]) => list.reduce((n, e) => n + signed(e), 0);
function group(list: readonly Entry[], key: (e: Entry) => string): [string, Entry[]][] {
  const groups = new Map<string, Entry[]>();
  for (const e of list) groups.set(key(e), [...(groups.get(key(e)) ?? []), e]);
  return [...groups];
}

/** Adds everything up for a year, a month or all time. Refunds come off spending. */
export function totals(entries: readonly Entry[], { period = "", percent }: { period?: string; percent?: number } = {}): Totals {
  if (period && !/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(period)) throw new Error("Use a year like 2027 or a month like 2027-01");
  if (percent !== undefined && !(percent >= 0 && percent <= 100)) throw new Error("--set-aside is a percent from 0 to 100");
  const mine = entries.filter((e) => e.date.startsWith(period));
  const [out, earnings] = [mine.filter((e) => e.type !== "income"), mine.filter((e) => e.type === "income")];
  const [spent, income] = [sum(out), sum(earnings)];
  const both = (list: readonly Entry[]): [number, number] => [sum(list.filter((e) => e.type !== "income")), sum(list.filter((e) => e.type === "income"))];
  const ranked = (list: readonly Entry[]) => group(list, (e) => e.category).map(([name, l]): [string, number] => [name, sum(l)]).sort((a, b) => b[1] - a[1]);
  return {
    spent, income, net: income - spent, categories: ranked(out), earned: ranked(earnings),
    months: group(mine, (e) => e.month).map(([m, l]): [string, number, number] => [m, ...both(l)]).sort((a, b) => a[0].localeCompare(b[0])),
    episodes: group(mine.filter((e) => e.episode), (e) => e.episode).map(([s, l]): [string, number, number] => [s, ...both(l)]),
    personal: out.reduce((n, e) => n + (e.type === "refund" ? -1 : 1) * (e.cents - e.share), 0), noReceipt: out.filter((e) => !e.receipt).length,
    setAside: percent === undefined ? null : Math.round((Math.max(0, income - spent) * percent) / 100),
  };
}

/** The same day a month or a year later, or the last day when that month is shorter. */
export function nextDate(date: string, repeats: string, anchor = Number(date.slice(8))): string {
  const [y = 0, m = 0] = date.split("-").map(Number);
  const first = new Date(Date.UTC(repeats === "yearly" ? y + 1 : y, repeats === "yearly" ? m - 1 : m, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.toISOString().slice(0, 8)}${String(Math.min(anchor, last)).padStart(2, "0")}`;
}

export interface Due { vendor: string; what: string; amount: number; next: string; late: boolean }
/** Each subscription's next charge, worked out from the last one logged. Clear "repeats" on the last row when one is canceled. */
export function dueNext(entries: readonly Entry[], now = today()): Due[] {
  return group(entries.filter((e) => e.type === "expense"), (e) => `${slugify(e.vendor)} ${slugify(e.what)}`).flatMap(([, list]) => {
    const sorted = list.toSorted((a, b) => a.date.localeCompare(b.date) || Number(a.id) - Number(b.id));
    const last = sorted.at(-1)!;
    if (!last.repeats) return [];
    // A charge on the 31st moves to the 28th in February, then goes back.
    const anchor = Math.max(...sorted.filter((e) => e.repeats === last.repeats).map((e) => Number(e.date.slice(8))));
    const next = nextDate(last.date, last.repeats, anchor);
    return [{ vendor: last.vendor, what: last.what, amount: last.cents, next, late: next < now }];
  }).sort((a, b) => a.next.localeCompare(b.next));
}

/** What needs a look before the totals can be trusted. Only reads. */
export function checkLedger(root: string, now = today()): string[] {
  const entries = readLedger(root);
  const problems: string[] = [];
  const name = (e: Entry) => `Number ${e.id}, ${e.vendor}, ${money(e.cents)} on ${e.date}`;
  for (const e of entries) {
    if (e.type !== "income" && !e.receipt) problems.push(`${name(e)}: no receipt`);
    if (e.receipt && !existsSync(join(root, e.receipt))) problems.push(`${name(e)}: its receipt is missing from ${e.receipt}`);
    if (e.date > now) problems.push(`${name(e)}: the date hasn't happened yet`);
  }
  for (const [, list] of group(entries, (e) => `${e.type} ${e.date} ${slugify(e.vendor)} ${e.cents}`)) if (list.length > 1) problems.push(`Numbers ${list.map((e) => e.id).join(" and ")} look the same. Check they're not one payment`);
  for (const d of dueNext(entries, now)) if (d.late) problems.push(`${d.vendor}: a charge of about ${money(d.amount)} was due ${d.next} and isn't logged`);
  const folder = join(root, "receipts");
  const known = new Set(readRows(root).map((r) => r.receipt));
  const files = existsSync(folder) ? readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.startsWith(".")) : [];
  for (const f of files) {
    const path = `receipts/${join(f.parentPath, f.name).slice(folder.length + 1)}`;
    if (!known.has(path)) problems.push(`${path} isn't in the ledger`);
  }
  return problems;
}
