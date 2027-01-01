import { homedir } from "node:os";
import { join } from "node:path";
import type { Cut } from "../../render/src/types.ts";

export const KIT = join(homedir(), "Desktop/Yesterdays Everything/Branding/yesterdays-everything-brand-kit");
export type Look = Cut["look"];
export const THEMES: Record<Look, string> = { press: "Letterpress", navy: "Navy and coral", torn: "Torn posters" };
/** Robyn's choice for every playlist, January 1, 2027. A video uses one theme from storyboard to thumbnail. */
export const THEME: Look = "press";
