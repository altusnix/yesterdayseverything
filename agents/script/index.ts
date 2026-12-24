import { defineAgent, notBuiltYet } from "../shared/agent.ts";

export default defineAgent({ name: "script", needs: "researched", run: notBuiltYet(3) });
