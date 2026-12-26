import { NextRequest, NextResponse } from "next/server";
import { verifyNodeAgentBearer } from "@/lib/node-agent-auth";
import { isHostNodeControlEnabled } from "@/lib/host-node-control-flag";
import {
  claimPendingHostNodeCommands,
  finishHostNodeCommands,
  nodePollPayload,
} from "@/lib/host-node-device-queue";

const NO_STORE = { "Cache-Control": "no-store" } as const;

async function nodeAuthed(req: NextRequest): Promise<boolean> {
  if (!(await isHostNodeControlEnabled())) return false;
  return verifyNodeAgentBearer(req.headers.get("authorization"));
}

export async function GET(req: NextRequest) {
  if (!(await nodeAuthed(req))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }
  const claimed = await claimPendingHostNodeCommands();
  return NextResponse.json(
    {
      commands: claimed.map(nodePollPayload),
      now: new Date().toISOString(),
    },
    { headers: NO_STORE }
  );
}

export async function POST(req: NextRequest) {
  if (!(await nodeAuthed(req))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }
  const body = (await req.json().catch(() => null)) as {
    acks?: { id?: string; ok?: boolean; error?: string }[];
  } | null;
  if (!body?.acks || !Array.isArray(body.acks)) {
    return NextResponse.json({ error: "bad_body" }, { status: 400, headers: NO_STORE });
  }
  const acks = body.acks
    .filter((a) => a && typeof a.id === "string" && a.id.length <= 64)
    .map((a) => ({
      id: a.id!,
      ok: a.ok === true,
      error: a.error ? String(a.error).slice(0, 200) : undefined,
    }));
  const r = await finishHostNodeCommands(acks);
  return NextResponse.json(
    { ok: r.ok },
    { status: r.ok ? 200 : 500, headers: NO_STORE }
  );
}