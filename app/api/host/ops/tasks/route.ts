import { NextRequest, NextResponse } from "next/server";
import { isHostAuthenticated } from "@/lib/host-auth";
import {
  TASK_ID_RE,
  cleanByteLength,
  cleanFileName,
  newOpsId,
  parseTaskDraft,
  taskOverlapsStay,
  type OpsTask,
} from "@/lib/ops-maintenance";
import {
  createOpsTask,
  isTaskStatus,
  listOpsTasks,
  loadStaySpans,
  updateOpsTask,
} from "@/lib/ops-maintenance-store";

export const dynamic = "force-dynamic";

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function hostTask(task: OpsTask) {
  return {
    id: task.id,
    propertyId: task.propertyId,
    title: task.title,
    category: task.category,
    status: task.status,
    priority: task.priority,
    cadence: task.cadence,
    assigneeName: task.assigneeName,
    vendorId: task.vendorId,
    dueDate: task.dueDate,
    notes: task.notes,
    photos: task.photos.map((photo) => ({
      id: photo.id,
      label: photo.label,
      capturedAt: photo.capturedAt,
      byteLength: photo.byteLength,
      fileName: photo.fileName,
    })),
    updatedAt: task.updatedAt,
  };
}

function statusFor(error: string): number {
  if (error === "database unavailable") return 503;
  if (error === "task not found") return 404;
  return 400;
}

export async function GET() {
  if (!(await isHostAuthenticated())) return noStore({ error: "unauthorized" }, 401);
  const tasks = await listOpsTasks();
  return noStore({ ok: true, tasks: tasks.map(hostTask) });
}

export async function POST(req: NextRequest) {
  if (!(await isHostAuthenticated())) return noStore({ error: "unauthorized" }, 401);
  const form = await req.formData().catch(() => null);
  if (!form) return noStore({ error: "bad task" }, 400);
  const op = String(form.get("op") ?? "");

  if (op === "create-task") {
    const parsed = parseTaskDraft(
      {
        propertyId: String(form.get("propertyId") ?? ""),
        title: String(form.get("title") ?? ""),
        category: String(form.get("category") ?? ""),
        priority: String(form.get("priority") ?? ""),
        cadence: String(form.get("cadence") ?? ""),
        assigneeName: String(form.get("assigneeName") ?? ""),
        vendorId: String(form.get("vendorId") ?? ""),
        dueDate: String(form.get("dueDate") ?? ""),
        notes: String(form.get("notes") ?? ""),
        photoLabel: String(form.get("photoLabel") ?? ""),
        photoBytes: String(form.get("photoBytes") ?? ""),
        photoName: String(form.get("photoName") ?? ""),
      },
      new Date()
    );
    if (!parsed.ok) return noStore({ error: parsed.error }, statusFor(parsed.error));
    const saved = await createOpsTask(parsed.task);
    if (!saved.ok) return noStore({ error: saved.error }, statusFor(saved.error));
    const stays = await loadStaySpans(parsed.task.propertyId);
    const overlap =
      stays.loaded && taskOverlapsStay(stays.stays, parsed.task.propertyId, parsed.task.dueDate);
    return noStore({
      ok: true,
      redirect: `/host/ops/tasks/${parsed.task.id}${overlap ? "?warn=overlap" : ""}`,
    });
  }

  const taskId = String(form.get("taskId") ?? "");
  const propertyId = String(form.get("propertyId") ?? "");
  if (!TASK_ID_RE.test(taskId)) return noStore({ error: "bad task" }, 400);
  const tasks = await listOpsTasks(propertyId);
  const current = tasks.find((task) => task.id === taskId);
  if (!current || current.propertyId !== propertyId) return noStore({ error: "task not found" }, 404);

  if (op === "set-status") {
    const status = String(form.get("status") ?? "");
    if (!isTaskStatus(status)) return noStore({ error: "bad status" }, 400);
    if (status === current.status) return noStore({ ok: true });
    const saved = await updateOpsTask({
      ...current,
      status,
      updatedAt: new Date().toISOString(),
    });
    if (!saved.ok) return noStore({ error: saved.error }, statusFor(saved.error));
    return noStore({ ok: true });
  }

  if (op === "attach-photo") {
    const byteLength = cleanByteLength(form.get("photoBytes"));
    const photoName = String(form.get("photoName") ?? "");
    if (byteLength === null || photoName.includes("data:")) {
      return noStore({ error: "photo required" }, 400);
    }
    if (current.photos.length >= 6) return noStore({ error: "photo list is full" }, 400);
    const saved = await updateOpsTask({
      ...current,
      photos: [
        ...current.photos,
        {
          id: newOpsId("p"),
          label: String(form.get("photoLabel") ?? "") === "after" ? "after" : "before",
          capturedAt: new Date().toISOString(),
          byteLength,
          fileName: cleanFileName(photoName || "photo"),
        },
      ],
      updatedAt: new Date().toISOString(),
    });
    if (!saved.ok) return noStore({ error: saved.error }, statusFor(saved.error));
    return noStore({ ok: true });
  }

  return noStore({ error: "bad task" }, 400);
}
