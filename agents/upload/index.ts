import { defineAgent, notBuiltYet } from "../shared/agent.ts";

export default defineAgent({ name: "upload", needs: "produced", run: notBuiltYet(9) });
