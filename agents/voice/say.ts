const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = ["", "", ..."twenty thirty forty fifty sixty seventy eighty ninety".split(" ")];
const ORDINALS: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };

/** A whole number in words. */
export function words(n: number): string {
  if (n < 20) return ONES[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : "");
  const [size, name] = n < 1000 ? [100, "hundred"] : n < 1e6 ? [1000, "thousand"] : n < 1e9 ? [1e6, "million"] : [1e9, "billion"];
  return `${words(Math.floor(n / size))} ${name}${n % size ? ` ${words(n % size)}` : ""}`;
}

/** A year the way people say it: nineteen oh five, two thousand six, twenty twenty-six. */
export function year(n: number): string {
  if (n >= 2000 && n < 2010) return words(n);
  const [first, last] = [Math.floor(n / 100), n % 100];
  return `${words(first)} ${last === 0 ? "hundred" : last < 10 ? `oh ${words(last)}` : words(last)}`;
}

const lastWord = (text: string, change: (word: string) => string) => text.replace(/[a-z]+$/, change);
const plural = (text: string) => lastWord(text, (w) => (w.endsWith("y") ? `${w.slice(0, -1)}ies` : w.endsWith("x") ? `${w}es` : `${w}s`));
const ordinal = (text: string) => lastWord(text, (w) => ORDINALS[w] ?? (w.endsWith("y") ? `${w.slice(0, -1)}ieth` : `${w}th`));
const amount = (text: string) => {
  const [whole = "", decimals] = text.replaceAll(",", "").split(".");
  return words(Number(whole)) + (decimals ? ` point ${[...decimals].map((d) => ONES[Number(d)]).join(" ")}` : "");
};
const isYear = (text: string) => /^(1[1-9]|20)\d\d$/.test(text);
const NUMBER = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?`;

/** The script's words as the voice should read them. Captions keep the script's own text. */
export function say(text: string, names: Record<string, string> = {}): string {
  let out = text;
  for (const [name, sound] of Object.entries(names)) out = out.replace(new RegExp(`(?<!\\p{L})${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "gu"), sound);
  return out
    .replace(/(\d)\s?[–-]\s?(?=\d)/g, "$1 to ")
    .replace(new RegExp(String.raw`\$(${NUMBER})(\s(?:thousand|million|billion))?`, "g"), (_, n: string, size = "") => {
      const [whole = "", cents] = n.split(".");
      if (!size && cents?.length === 2) return `${amount(whole)} dollar${whole === "1" ? "" : "s"}${Number(cents) ? ` and ${words(Number(cents))} cents` : ""}`;
      return `${amount(n)}${size} dollar${n === "1" && !size ? "" : "s"}`;
    })
    .replace(new RegExp(`(${NUMBER})\\s?%`, "g"), (_, n: string) => `${amount(n)} percent`)
    .replace(/\b(\d+)(?:st|nd|rd|th)\b/g, (_, n: string) => ordinal(words(Number(n))))
    .replace(/\b(\d{2,4})s\b/g, (_, n: string) => plural(isYear(n) ? year(Number(n)) : words(Number(n))))
    .replace(new RegExp(NUMBER, "g"), (n) => (isYear(n) ? year(Number(n)) : amount(n)));
}
