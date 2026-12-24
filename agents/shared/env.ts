import { existsSync } from "node:fs";
import { join } from "node:path";

export const ROOT = join(import.meta.dirname, "../..");

/** Loads .env. A blank value counts as not set, so a blank key never overrides a sign-in. */
export function loadEnv(file = join(ROOT, ".env")): void {
  if (existsSync(file)) process.loadEnvFile(file);
  for (const [name, value] of Object.entries(process.env)) {
    if (value?.trim() === "") delete process.env[name];
  }
}

/** Off unless PIPELINE_ENABLED is exactly "true". */
export const pipelineEnabled = (env = process.env): boolean => env.PIPELINE_ENABLED === "true";

/** On unless TEST_MODE is exactly "false". While on, nothing may make a paid call. */
export const testMode = (env = process.env): boolean => env.TEST_MODE !== "false";
