import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const find = (name: string): string => [...(process.env.PATH ?? "").split(":").map((p) => join(p, name)), join(homedir(), ".local/bin", name)].find((f) => existsSync(f)) ?? name;
export const ffmpeg = (): string => find("ffmpeg");
export const ffprobe = (): string => find("ffprobe");
