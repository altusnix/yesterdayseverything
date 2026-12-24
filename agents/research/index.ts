import { defineAgent, notBuiltYet } from "../shared/agent.ts";

export default defineAgent({ name: "research", needs: "idea", run: notBuiltYet(2) });
