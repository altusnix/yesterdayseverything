import { Composition, registerRoot } from "remotion";
import { FPS } from "./types.ts";
import type { Cut } from "./types.ts";
import { Video } from "./Video.tsx";

const EMPTY: Cut = { look: "navy", draft: true, width: 1920, height: 1080, frames: 30, clips: [], captions: [], css: "" };
registerRoot(() => (
  <Composition id="Video" component={Video} fps={FPS} width={1920} height={1080} durationInFrames={30} defaultProps={EMPTY}
    calculateMetadata={({ props }) => ({ width: props.width, height: props.height, durationInFrames: props.frames })} />
));
