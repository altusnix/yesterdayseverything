import { existsSync } from "node:fs";
import { join } from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import type { Cut } from "./types.ts";

/** Chrome that's already on the Mac. Remotion would download its own without this. */
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export interface Studio {
  /** Draws a silent video. */
  film(cut: Cut, out: string, progress?: (part: number) => void): Promise<void>;
  /** Draws one frame, at half size. */
  still(cut: Cut, frame: number, out: string): Promise<void>;
  close(): Promise<void>;
}

/** Gets ready to draw with the files in a public folder. */
export async function openStudio(publicDir: string, work: string): Promise<Studio> {
  const browserExecutable = process.env.CHROME_PATH ?? CHROME;
  if (!existsSync(browserExecutable)) throw new Error("Google Chrome isn't installed. Set CHROME_PATH to where it is");
  const serveUrl = await bundle({ entryPoint: join(import.meta.dirname, "index.tsx"), publicDir, outDir: join(work, "bundle") });
  const puppeteerInstance = await openBrowser("chrome", { browserExecutable, chromeMode: "chrome-for-testing" });
  const common = { serveUrl, browserExecutable, chromeMode: "chrome-for-testing", puppeteerInstance, timeoutInMilliseconds: 60_000, logLevel: "error" } as const;
  const pick = (inputProps: Cut) => selectComposition({ ...common, id: "Video", inputProps });
  return {
    film: async (inputProps, outputLocation, progress) => {
      await renderMedia({ ...common, composition: await pick(inputProps), inputProps, codec: "h264", crf: 18, pixelFormat: "yuv420p", muted: true, concurrency: 6, outputLocation, onProgress: (p) => progress?.(p.progress) });
    },
    still: async (inputProps, frame, output) => { await renderStill({ ...common, composition: await pick(inputProps), inputProps, frame, output, imageFormat: "jpeg", scale: 0.5 }); },
    close: async () => { await puppeteerInstance.close({ silent: true }); },
  };
}
