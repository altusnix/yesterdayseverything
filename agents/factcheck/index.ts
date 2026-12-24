import { defineAgent, notBuiltYet } from "../shared/agent.ts";

export default defineAgent({ name: "factcheck", needs: "researched", run: notBuiltYet(4) });
