import { isNodeAgentAuthConfigured } from "./node-agent-auth.ts";
import { supabaseAdmin } from "./supabase.ts";

export type HostNodePathReady =
  | { ok: true }
  | {
      ok: false;
      error: "node_agent_token_missing" | "no_database";
      auditResult: string;
    };

/** Fail-closed gate before enqueueing work for fh-agent-dunes poll. */
export function hostNodeDispatchPathReady(): HostNodePathReady {
  if (!isNodeAgentAuthConfigured()) {
    return {
      ok: false,
      error: "node_agent_token_missing",
      auditResult: "rejected_node_secret_missing",
    };
  }
  if (!supabaseAdmin()) {
    return {
      ok: false,
      error: "no_database",
      auditResult: "rejected_node_queue_unavailable",
    };
  }
  return { ok: true };
}