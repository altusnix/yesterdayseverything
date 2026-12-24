import { defineAgent, notBuiltYet } from "../shared/agent.ts";

export default defineAgent({ name: "thumbs", needs: "produced", run: notBuiltYet(8) });
