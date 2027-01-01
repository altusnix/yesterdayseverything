/** What the video needs to know. agents/timeline/timeline.ts writes it, and the parts here draw it. */
import type { Camera } from "./geo.ts";

export const FPS = 30;
export interface Picture { file: string; width: number; height: number }
/** A drawn map: where it looks, what it fills in, and the places it names as the narration reaches them. */
export interface MapView {
  title?: string;
  under?: string;
  places: { name: string; at: [number, number]; note?: string; frame: number; leg?: "line" | "dashed"; via: [number, number][] }[];
  regions: string[];
  from: Camera;
  to: Camera;
  /** Off when it carries on from the map before it, so the lines don't draw themselves twice. */
  fresh: boolean;
}
export interface Clip {
  /** First frame and length. Clips meet exactly, with no gaps. */
  from: number;
  frames: number;
  section: string;
  type: "photo" | "film" | "document" | "map" | "timeline" | "comparison" | "quote" | "drawn-map" | "opening" | "chapter" | "end";
  picture?: Picture;
  film?: string;
  move: "in" | "out" | "left" | "right" | "still";
  /** The part of the picture to move toward, from 0,0 at the top left to 1,1. */
  focus: [number, number];
  /** Fills the frame and crops the edges. Off shows the whole picture. */
  fill: boolean;
  grey: boolean;
  /** A close-up: the part of the picture that fills the frame, as left, top, width and height from 0 to 1. */
  crop?: [number, number, number, number];
  /** Frames this one takes to fade in over the clip before it. */
  dissolve?: number;
  /** A box around part of a document: left, top, width and height, from 0 to 1. */
  highlight?: [number, number, number, number];
  pins?: [number, number][];
  map?: MapView;
  /** Seconds into the film to start. */
  start: number;
  text: string[];
  labels: { kind: "credit" | "source" | "ai"; text: string }[];
}
export interface Caption { from: number; to: number; text: string }
export type Cut = {
  look: "navy" | "torn" | "press";
  draft: boolean;
  width: number;
  height: number;
  frames: number;
  clips: Clip[];
  captions: Caption[];
  /** The brand kit's own colors, sizes and fonts. */
  css: string;
};
