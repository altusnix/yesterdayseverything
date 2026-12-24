import { defineAgent, notBuiltYet } from "../shared/agent.ts";

export default defineAgent({ name: "metadata", needs: "produced", run: notBuiltYet(8) });
