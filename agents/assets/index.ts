import { defineAgent, notBuiltYet } from "../shared/agent.ts";

export default defineAgent({ name: "assets", needs: "script_approved", run: notBuiltYet(5) });
