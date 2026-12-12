import { NextRequest, NextResponse } from "next/server";
import { isHostAuthenticated } from "@/lib/host-auth";
import { buildOpsSummary, sealSummary } from "@/lib/ops-maintenance";
import { addVendor, listVendors } from "@/lib/ops-maintenance-store";

export const dynamic = "force-dynamic";

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

/**
 * JSON for this route is the public vendor shape (name, trade, location).
 * Phone and email are accepted on POST and stored for the host directory
 * page. They are not returned here.
 */
export async function GET() {
  if (!(await isHostAuthenticated())) return noStore({ error: "unauthorized" }, 401);
  const vendors = await listVendors();
  const summary = sealSummary(
    buildOpsSummary({
      tasks: [],
      vendors,
      properties: [],
      stays: [],
      scheduleLoaded: false,
      now: new Date(),
    })
  );
  if (!summary) return noStore({ error: "summary unavailable" }, 500);
  return noStore({ ok: true, vendors: summary.vendors });
}

export async function POST(req: NextRequest) {
  if (!(await isHostAuthenticated())) return noStore({ error: "unauthorized" }, 401);
  const form = await req.formData().catch(() => null);
  if (!form) return noStore({ error: "bad vendor" }, 400);
  const saved = await addVendor({
    name: String(form.get("name") ?? ""),
    trade: String(form.get("trade") ?? ""),
    location: String(form.get("location") ?? ""),
    license: String(form.get("license") ?? ""),
    phone: String(form.get("phone") ?? ""),
    email: String(form.get("email") ?? ""),
  });
  if (!saved.ok) return noStore({ error: saved.error }, saved.error === "database unavailable" ? 503 : 400);
  return noStore({ ok: true });
}
