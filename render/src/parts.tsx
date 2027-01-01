import type { CSSProperties } from "react";
import { CLEAR } from "./geo.ts";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export const HEADLINE = "var(--font-headline)";
export const TEXT = "var(--font-text)";
/** Safe edges. Shorts keep clear of YouTube's own buttons. `inset` keeps headlines out of the outer tenth of the frame. */
export const useFrame = () => {
  const { width, height } = useVideoConfig();
  const tall = height > width;
  return { width, height, tall, edge: tall ? 64 : 96, inset: tall ? 108 : 192, captions: tall ? 400 : 108, clear: tall ? CLEAR.tall : CLEAR.wide, top: tall ? 160 : 40 };
};
export const between = (frame: number, from: number[], to: number[]) => interpolate(frame, from, to, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });

/** The words slice up at the top, the way the name does in every look. */
export function Headline({ lines, size, color }: { lines: string[]; size: number; color: string }) {
  const frame = useCurrentFrame();
  const style: CSSProperties = { fontFamily: HEADLINE, fontWeight: 900, fontSize: size, lineHeight: 0.86, textTransform: "uppercase", whiteSpace: "nowrap", color };
  const first = lines[0] ?? "";
  return (
    <div>
      {[0.2, 0.34].map((part, i) => (
        <div key={part} style={{ ...style, height: size * part, marginBottom: size * 0.04, overflow: "hidden", opacity: frame >= (1 - i) * 4 + 4 ? 1 : 0 }}>{first}</div>
      ))}
      {lines.map((line) => <div key={line} style={style}>{line}</div>)}
    </div>
  );
}

/** Breaks a title into the fewest lines that stay big, and finds the size that fits. */
export function fit(title: string, width: number, most: number): { lines: string[]; size: number } {
  const words = title.split(/\s+/);
  const options = [1, 2, 3].filter((n) => n <= words.length).map((n) => {
    const target = title.length / n;
    const lines: string[] = [""];
    for (const word of words) {
      const now = lines.at(-1)!;
      if (now && lines.length < n && now.length + word.length / 2 > target) lines.push(word);
      else lines[lines.length - 1] = now ? `${now} ${word}` : word;
    }
    return { lines, size: Math.min(most / Math.sqrt(n), width / (Math.max(...lines.map((l) => l.length)) * 0.47)) };
  });
  return options.reduce((best, o) => (o.size > best.size ? o : best));
}

export const strip = (kind: string): CSSProperties => ({ background: `var(--label-${kind})`, color: `var(--on-label-${kind})`, width: "fit-content", maxWidth: "100%" });
export const LABEL: CSSProperties = { fontFamily: TEXT, fontWeight: 600, fontSize: 38, lineHeight: 1.2, padding: "15px 36px" };
