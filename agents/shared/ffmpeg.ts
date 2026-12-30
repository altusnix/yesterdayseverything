import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const ffmpeg = (): string => [...(process.env.PATH ?? "").split(":").map((p) => join(p, "ffmpeg")), join(homedir(), ".local/bin/ffmpeg")].find((f) => existsSync(f)) ?? "ffmpeg";
