import { defineAgent, notBuiltYet } from "../shared/agent.ts";

export default defineAgent({ name: "voice", needs: "script_approved", run: notBuiltYet(6) });
