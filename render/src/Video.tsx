import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { DrawnMap } from "./Map.tsx";
import { HEADLINE, Headline, LABEL, TEXT, between, fit, strip, useFrame } from "./parts.tsx";
import { FPS } from "./types.ts";
import type { Caption, Clip, Cut } from "./types.ts";

/** A picture that drifts slowly. The whole of it shows unless the shot says to fill the frame. */
function Picture({ clip, children }: { clip: Clip; children?: ReactNode }) {
  const frame = useCurrentFrame();
  const { width, height, clear, top } = useFrame();
  const { picture, move, focus, crop, grey, frames } = clip;
  const fill = clip.fill || !!crop;
  if (!picture) return null;
  const room = fill ? { width, height, top: 0 } : { width, height: height - clear - top, top };
  // A close-up is big enough for its box to fill the frame, and sits with the box in the middle.
  const scale = Math.max((fill ? Math.max : Math.min)(room.width / picture.width, room.height / picture.height), crop ? Math.min(room.width / (picture.width * crop[2]), room.height / (picture.height * crop[3])) : 0);
  const w = picture.width * scale, h = picture.height * scale;
  // It keeps moving while the next shot dissolves over it.
  const t = interpolate(frame, [0, frames], [0, 1]);
  const place = (size: number, full: number, f: number) => (crop ? Math.min(0, Math.max(full - size, full / 2 - size * f)) : (full - size) * (fill ? f : 0.5));
  const zoom = move === "still" ? 1 : move === "in" ? 1 + 0.08 * t : move === "out" ? 1.08 - 0.08 * t : 1.06;
  const slide = move === "left" ? 1 - 2 * t : move === "right" ? 2 * t - 1 : 0;
  return (
    <div style={{ position: "absolute", left: 0, top: room.top, width: room.width, height: room.height, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: place(w, room.width, focus[0]), top: place(h, room.height, focus[1]), width: w, height: h, transform: `translateX(${slide * w * 0.025}px) scale(${zoom})`, transformOrigin: `${focus[0] * 100}% ${focus[1] * 100}%` }}>
        <Img src={staticFile(picture.file)} style={{ width: "100%", height: "100%", display: "block", filter: grey ? "grayscale(1)" : undefined }} />
        {children}
      </div>
    </div>
  );
}

function Chapter({ clip }: { clip: Clip }) {
  const { width, inset, tall } = useFrame();
  const { lines, size } = fit(clip.text.join(" "), width - inset * 2, tall ? 260 : 300);
  return <AbsoluteFill style={{ background: "var(--surface)", justifyContent: "center", paddingLeft: inset }}><Headline lines={lines} size={size} color="var(--headline)" /></AbsoluteFill>;
}

function Quote({ clip }: { clip: Clip }) {
  const { width, inset, clear } = useFrame();
  const words = clip.text.join(" ");
  return (
    <AbsoluteFill style={{ background: "var(--surface)", color: "var(--on-surface)", justifyContent: "center", padding: `0 ${inset}px ${clear}px`, fontFamily: TEXT, fontWeight: 600, fontSize: Math.max(54, Math.min(88, Math.sqrt((width * 560) / words.length) * 1.05)), lineHeight: 1.25, textWrap: "balance" }}>
      {words}
    </AbsoluteFill>
  );
}

/** "Year: What happened" becomes a date and what happened. */
const halves = (text: string): [string, string] => { const at = text.indexOf(": "); return at < 0 ? [text, ""] : [text.slice(0, at), text.slice(at + 2)]; };

function Timeline({ clip }: { clip: Clip }) {
  const frame = useCurrentFrame();
  const { inset, clear, tall } = useFrame();
  const step = Math.min(24, clip.frames / (clip.text.length + 1));
  return (
    <AbsoluteFill style={{ background: "var(--surface)", color: "var(--on-surface)", justifyContent: "center", padding: `0 ${inset}px ${clear}px` }}>
      <div style={{ display: "flex", flexDirection: tall ? "column" : "row", gap: 36, [tall ? "borderLeft" : "borderTop"]: "8px solid var(--on-surface)" }}>
        {clip.text.map((item, i) => {
          const [date, what] = halves(item);
          return (
            <div key={item} style={{ flex: 1, padding: tall ? "0 0 0 40px" : "36px 0 0", position: "relative", opacity: between(frame, [i * step, i * step + 10], [0, 1]) }}>
              <div style={{ position: "absolute", background: "var(--on-surface)", ...(tall ? { left: 0, top: 36, width: 28, height: 8 } : { left: 0, top: 0, width: 8, height: 28 }) }} />
              <div style={{ fontFamily: HEADLINE, fontWeight: 900, fontSize: clip.text.length > 4 ? 96 : 130, lineHeight: 0.95, color: "var(--headline)" }}>{date}</div>
              <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 42, lineHeight: 1.25, marginTop: 12 }}>{what}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

function Comparison({ clip }: { clip: Clip }) {
  const { inset, clear, tall } = useFrame();
  return (
    <AbsoluteFill style={{ flexDirection: tall ? "column" : "row" }}>
      {clip.text.map((item, i) => {
        const [name, rest] = halves(item);
        const alt = i % 2 ? "-alt" : "";
        return (
          <div key={item} style={{ flex: 1, minWidth: 0, background: `var(--surface${alt})`, color: `var(--on-surface${alt})`, padding: tall ? `${i ? 80 : 190}px ${inset}px ${i < clip.text.length - 1 ? 40 : clear}px` : `150px ${i < clip.text.length - 1 ? 64 : inset}px ${clear}px ${i ? 64 : inset}px` }}>
            <div style={{ fontFamily: HEADLINE, fontWeight: 900, fontSize: clip.text.length > 2 ? 84 : 120, lineHeight: 0.95, color: `var(--headline${alt})`, textWrap: "balance" }}>{name}</div>
            {rest.split(";").filter((r) => r.trim()).map((r) => <div key={r} style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 48, lineHeight: 1.25, marginTop: 28 }}>{r.trim()}</div>)}
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

function Labels({ clip }: { clip: Clip }) {
  const { width, edge, clear } = useFrame();
  const ai = clip.labels.filter((l) => l.kind === "ai");
  const words = ["photo", "film", "document"].includes(clip.type) ? clip.text : [];
  return (
    <>
      <div style={{ position: "absolute", left: 0, bottom: clear + 12, maxWidth: width - edge }}>
        {words.map((t) => <div key={t} style={{ ...strip("chapter"), fontFamily: HEADLINE, fontWeight: 900, fontSize: 65, lineHeight: 1, padding: "18px 36px" }}>{t}</div>)}
        {clip.labels.filter((l) => l.kind !== "ai").map((l) => <div key={l.text} style={{ ...strip(l.kind), ...LABEL }}>{l.text}</div>)}
      </div>
      {ai.map((l) => <div key={l.text} style={{ ...strip("ai"), ...LABEL, position: "absolute", left: 0, top: 48 }}>{l.text}</div>)}
    </>
  );
}

function Shot({ clip }: { clip: Clip }) {
  const { width, height, clear, top } = useFrame();
  if (clip.type === "chapter") return <Chapter clip={clip} />;
  if (clip.type === "quote") return <Quote clip={clip} />;
  if (clip.type === "timeline") return <Timeline clip={clip} />;
  if (clip.type === "comparison") return <Comparison clip={clip} />;
  if (clip.map) return <DrawnMap map={clip.map} />;
  if (clip.type === "end") return <Img src={staticFile("end.jpg")} style={{ width, height }} />;
  if (clip.film) {
    const whole = clip.type === "opening" || clip.fill;
    return <div style={{ position: "absolute", left: 0, right: 0, top: whole ? 0 : top, bottom: whole ? 0 : clear }}><OffthreadVideo muted src={staticFile(clip.film)} trimBefore={Math.round(clip.start * FPS)} style={{ width: "100%", height: "100%", objectFit: clip.fill ? "cover" : "contain" }} /></div>;
  }
  return (
    <Picture clip={clip}>
      {clip.highlight && <div style={{ position: "absolute", left: `${clip.highlight[0] * 100}%`, top: `${clip.highlight[1] * 100}%`, width: `${clip.highlight[2] * 100}%`, height: `${clip.highlight[3] * 100}%`, outline: "8px solid var(--label-credit)", boxShadow: "0 0 0 12px var(--on-label-credit)" }} />}
      {clip.pins?.map(([x, y], i) => (
        <div key={clip.text[i]} style={{ position: "absolute", left: `${x * 100}%`, top: `${y * 100}%` }}>
          <div style={{ position: "absolute", left: -14, top: -14, width: 28, height: 28, background: "var(--label-chapter)", border: "5px solid var(--on-label-chapter)" }} />
          <div style={{ ...strip("chapter"), position: "absolute", top: -34, [x > 0.6 ? "right" : "left"]: 30, whiteSpace: "nowrap", fontFamily: HEADLINE, fontWeight: 900, fontSize: 52, lineHeight: 1, padding: "10px 20px" }}>{clip.text[i]}</div>
        </div>
      ))}
    </Picture>
  );
}

/** One shot with its labels. It can fade in over the one before. */
function Scene({ clip }: { clip: Clip }) {
  const frame = useCurrentFrame();
  const opacity = clip.dissolve ? interpolate(frame, [0, clip.dissolve], [0, 1], { extrapolateRight: "clamp" }) : 1;
  return <AbsoluteFill style={{ background: "var(--surface)", opacity }}><Shot clip={clip} /><Labels clip={clip} /></AbsoluteFill>;
}

function Captions({ captions }: { captions: Caption[] }) {
  const frame = useCurrentFrame();
  const { width, edge, captions: bottom } = useFrame();
  const now = captions.find((c) => frame >= c.from && frame < c.to);
  return now ? (
    <div style={{ position: "absolute", left: edge, bottom, width: width - edge * 2, display: "flex", justifyContent: "center" }}>
      <div style={{ ...strip("ai"), fontFamily: TEXT, fontWeight: 600, fontSize: 54, lineHeight: 1.25, padding: "8px 28px", textAlign: "center", textWrap: "balance" }}>{now.text}</div>
    </div>
  ) : null;
}

export function Video({ look, draft, clips, captions, css }: Cut) {
  const [handle] = useState(() => delayRender("Loading the brand fonts"));
  useEffect(() => {
    Promise.all([document.fonts.load('900 40px "Big Shoulders Black"'), document.fonts.load("600 40px Barlow")]).then((found) => {
      if (found.some((f) => !f.length)) throw new Error("The brand fonts didn't load");
      continueRender(handle);
    });
  }, [handle]);
  return (
    <AbsoluteFill data-theme={look} style={{ background: "var(--surface)" }}>
      <style>{css}</style>
      {clips.map((clip, i) => (
        <Sequence key={clip.from} from={clip.from} durationInFrames={clip.frames + (clips[i + 1]?.dissolve ?? 0)}><Scene clip={clip} /></Sequence>
      ))}
      <Captions captions={captions} />
      {draft && <div style={{ ...strip("ai"), ...LABEL, position: "absolute", right: 0, top: 48 }}>DRAFT</div>}
    </AbsoluteFill>
  );
}
