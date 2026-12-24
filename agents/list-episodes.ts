import { readBacklog } from "./shared/backlog.ts";
import { ROOT } from "./shared/env.ts";

for (const { id, status, series, title } of readBacklog(ROOT)) {
  console.log(`${id.padStart(2)}  ${status.padEnd(16)}  ${series.padEnd(11)}  ${title}`);
}
