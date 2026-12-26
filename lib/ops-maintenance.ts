/**
 * Haven Ops maintenance tasks, vacancy windows, and summary feeds.
 *
 * Pure module: no database, no Guesty client. Reservation dates are passed
 * in by the store, which reads rows already saved in this app.
 *
 * Contact boundary:
 * - Task text is scrubbed before it is stored on property settings. The
 *   player reads that settings blob for playlists and feeds.
 * - Vendor phone and email exist only on the host directory record. They
 *   are not fields on a task, and `buildOpsSummary` never copies them.
 * - `sealSummary` drops the payload if a phone, email, guest name, note,
 *   photo, or money field still got through.
 *
 * TODO (schema, GO-gated — do not apply from this PR):
 * A later migration may add org-scoped tables so this blob store can be
 * retired. Suggested shape, not a migration file:
 *   ops_tasks(id, org_id, property_id, title, category, status, priority,
 *     cadence, assignee_name, vendor_id, due_date, notes, updated_at)
 *   ops_task_photos(id, org_id, task_id, label, storage_path, captured_at)
 *   ops_vendors(id, org_id, name, trade, location, phone, email)
 * Phone and email on ops_vendors stay host-only. Summary feeds keep using
 * the allow-list in `buildOpsSummary`. Photo bytes wait for that table;
 * this PR records a phone-photo hook (name, label, size, time) only.
 */

export const OPS_TASKS_SETTINGS_KEY = "opsTasks";
export const OPS_DIRECTORY_SETTINGS_KEY = "opsDirectory";

export const TASK_STATUSES = ["todo", "in_progress", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["low", "normal", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_CADENCES = ["once", "weekly", "monthly", "quarterly", "seasonal"] as const;
export type TaskCadence = (typeof TASK_CADENCES)[number];

export const TRADES = [
  "Turnover",
  "Pool",
  "HVAC",
  "Plumbing",
  "Electrical",
  "Appliance",
  "Landscaping",
  "Pest",
  "General",
] as const;
export type Trade = (typeof TRADES)[number];

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
};

/** Next-14 strip on the ops board. Windows look 21 days ahead. */
export const SCHEDULE_STRIP_DAYS = 14;
export const VACANT_WINDOW_DAYS = 21;

export const TASK_ID_RE = /^t_[a-f0-9]{12}$/;
export const VENDOR_ID_RE = /^v_[a-f0-9]{12}$/;
export const PHOTO_ID_RE = /^p_[a-f0-9]{8}$/;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface OpsPhotoHook {
  id: string;
  label: "before" | "after";
  capturedAt: string;
  byteLength: number;
  fileName: string;
}

export interface OpsTask {
  id: string;
  propertyId: string;
  title: string;
  category: Trade;
  status: TaskStatus;
  priority: TaskPriority;
  cadence: TaskCadence;
  assigneeName: string | null;
  vendorId: string | null;
  dueDate: string | null;
  notes: string;
  photos: OpsPhotoHook[];
  updatedAt: string;
}

export interface OpsVendor {
  id: string;
  name: string;
  trade: Trade;
  location: string;
  license: string;
  /** Host directory only. Never copy onto a summary or a task. */
  phone: string;
  /** Host directory only. Never copy onto a summary or a task. */
  email: string;
}

export interface StaySpan {
  propertyId: string;
  /** Inclusive YYYY-MM-DD, from the reservation row already stored here. */
  checkIn: string;
  /** Exclusive YYYY-MM-DD. */
  checkOut: string;
}

export interface VacantWindow {
  start: string;
  end: string;
}

export interface SummaryTask {
  id: string;
  title: string;
  dueDate: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  propertyId: string;
  category: Trade;
}

export interface SummaryProperty {
  id: string;
  name: string;
  openTasks: number;
  overdueTasks: number;
  highPriorityTasks: number;
  nextVacantStart: string | null;
  nextVacantEnd: string | null;
}

export interface SummaryVendor {
  id: string;
  name: string;
  trade: string;
  location: string;
}

export interface OpsSummary {
  ok: true;
  source: "haven-ops";
  feedMode: "summary";
  generatedAt: string;
  scheduleLoaded: boolean;
  counts: {
    open: number;
    inProgress: number;
    done: number;
    turnoverOpen: number;
  };
  properties: SummaryProperty[];
  tasks: SummaryTask[];
  tasksDueToday: SummaryTask[];
  maintenanceByTrade: { trade: Trade; open: number }[];
  vendors: SummaryVendor[];
  schedule: {
    from: string;
    days: string[];
    rows: { propertyId: string; name: string; marks: ("stay" | "open")[] }[];
  } | null;
}

const FORBIDDEN_SUMMARY_KEYS = new Set([
  "phone",
  "email",
  "guest",
  "guestname",
  "guest_first_name",
  "guest_last_name",
  "notes",
  "src",
  "assignee",
  "assigneename",
  "assigneeid",
  "vendorid",
  "license",
  "photos",
  "photo",
  "revenue",
  "total",
  "rate",
  "adr",
  "amount",
  "price",
  "inbox",
  "money",
]);

/** Grouped like a phone (3-3-4) or 10–11 bare digits. Does not match UUIDs or ISO dates. */
const PHONE_SOURCE =
  "(?:\\+?1[-.\\s])?\\(?\\d{3}\\)?[-.\\s]\\d{3}[-.\\s]\\d{4}(?!\\d)|\\b\\d{10,11}\\b";

function emailPattern(): RegExp {
  return /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
}

function phonePattern(): RegExp {
  return new RegExp(PHONE_SOURCE);
}

export function looksLikeEmail(value: string): boolean {
  return emailPattern().test(value);
}

export function looksLikePhone(value: string): boolean {
  return phonePattern().test(value);
}

/** Replace phone numbers and email addresses. Leaves ISO dates alone. */
export function scrubContactText(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]")
    .replace(new RegExp(PHONE_SOURCE, "g"), "[redacted]")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function ymd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function eachDay(from: string, days: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < days; i += 1) out.push(addDays(from, i));
  return out;
}

export function newOpsId(prefix: "t" | "v" | "p"): string {
  const hex = crypto.randomUUID().replace(/-/g, "");
  const len = prefix === "p" ? 8 : 12;
  return `${prefix}_${hex.slice(0, len)}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function cleanYmd(value: unknown): string | null {
  if (typeof value !== "string" || !YMD_RE.test(value)) return null;
  return value;
}

function cleanTrade(value: unknown): Trade {
  const text = typeof value === "string" ? value.trim() : "";
  return (TRADES as readonly string[]).includes(text) ? (text as Trade) : "General";
}

function cleanStatus(value: unknown): TaskStatus | null {
  return (TASK_STATUSES as readonly string[]).includes(String(value))
    ? (value as TaskStatus)
    : null;
}

function cleanPriority(value: unknown): TaskPriority {
  const text = String(value ?? "");
  return (TASK_PRIORITIES as readonly string[]).includes(text)
    ? (text as TaskPriority)
    : "normal";
}

function cleanCadence(value: unknown): TaskCadence {
  const text = String(value ?? "");
  return (TASK_CADENCES as readonly string[]).includes(text)
    ? (text as TaskCadence)
    : "once";
}

export function cleanFileName(value: string): string {
  if (value.includes("data:") || value.toLowerCase().includes("base64") || value.length > 120) {
    return "photo";
  }
  const base = value.split(/[/\\]/).pop() ?? "";
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 60);
  return cleaned || "photo";
}

export function cleanByteLength(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(String(value ?? ""));
  if (!Number.isInteger(n) || n <= 0 || n > 12_000_000) return null;
  return n;
}

function cleanPhoto(value: unknown, nowIso: string): OpsPhotoHook | null {
  const row = asRecord(value);
  if (!row) return null;
  if (typeof row.src === "string") return null;
  const byteLength = cleanByteLength(row.byteLength);
  if (byteLength === null) return null;
  const id = typeof row.id === "string" && PHOTO_ID_RE.test(row.id) ? row.id : newOpsId("p");
  const label = row.label === "after" ? "after" : "before";
  const capturedAt =
    typeof row.capturedAt === "string" && Number.isFinite(Date.parse(row.capturedAt))
      ? new Date(row.capturedAt).toISOString()
      : nowIso;
  const fileName = cleanFileName(typeof row.fileName === "string" ? row.fileName : "photo");
  return { id, label, capturedAt, byteLength, fileName };
}

function cleanTitle(value: string): string | null {
  const scrubbed = scrubContactText(value).slice(0, 140).trim();
  if (!scrubbed || scrubbed === "[redacted]") return null;
  if (looksLikeEmail(scrubbed) || looksLikePhone(scrubbed)) return null;
  return scrubbed;
}

export function parseStoredTask(value: unknown, propertyId: string): OpsTask | null {
  const row = asRecord(value);
  if (!row) return null;
  if (typeof row.id !== "string" || !TASK_ID_RE.test(row.id)) return null;
  if (typeof row.title !== "string") return null;
  const title = cleanTitle(row.title);
  if (!title) return null;
  const status = cleanStatus(row.status);
  if (!status) return null;
  const nowIso = new Date().toISOString();
  const photos = Array.isArray(row.photos)
    ? row.photos.map((photo) => cleanPhoto(photo, nowIso)).filter((photo) => photo !== null).slice(0, 6)
    : [];
  const assigneeRaw = typeof row.assigneeName === "string" ? row.assigneeName.trim() : "";
  const assigneeName =
    assigneeRaw && !looksLikeEmail(assigneeRaw) && !looksLikePhone(assigneeRaw)
      ? scrubContactText(assigneeRaw).slice(0, 80)
      : null;
  const vendorId =
    typeof row.vendorId === "string" && VENDOR_ID_RE.test(row.vendorId) ? row.vendorId : null;
  return {
    id: row.id,
    propertyId,
    title,
    category: cleanTrade(row.category),
    status,
    priority: cleanPriority(row.priority),
    cadence: cleanCadence(row.cadence),
    assigneeName: assigneeName || null,
    vendorId,
    dueDate: cleanYmd(row.dueDate),
    notes: scrubContactText(typeof row.notes === "string" ? row.notes : "").slice(0, 500),
    photos,
    updatedAt:
      typeof row.updatedAt === "string" && Number.isFinite(Date.parse(row.updatedAt))
        ? new Date(row.updatedAt).toISOString()
        : nowIso,
  };
}

export function tasksFromSettings(settings: unknown, propertyId: string): OpsTask[] {
  const bag = asRecord(settings);
  const raw = bag?.[OPS_TASKS_SETTINGS_KEY];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((row) => parseStoredTask(row, propertyId))
    .filter((row) => row !== null);
}

export function settingsWithTasks(
  prev: Record<string, unknown>,
  tasks: OpsTask[]
): Record<string, unknown> {
  return {
    ...prev,
    [OPS_TASKS_SETTINGS_KEY]: tasks.slice(0, 80).map((task) => ({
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
    })),
  };
}

export function parseStoredVendor(value: unknown): OpsVendor | null {
  const row = asRecord(value);
  if (!row) return null;
  if (typeof row.id !== "string" || !VENDOR_ID_RE.test(row.id)) return null;
  if (typeof row.name !== "string") return null;
  const name = scrubContactText(row.name).slice(0, 80);
  if (!name || name === "[redacted]") return null;
  const phone = typeof row.phone === "string" && looksLikePhone(row.phone) ? row.phone.trim().slice(0, 32) : "";
  const email =
    typeof row.email === "string" && looksLikeEmail(row.email) && !looksLikePhone(row.email)
      ? row.email.trim().toLowerCase().slice(0, 120)
      : "";
  return {
    id: row.id,
    name,
    trade: cleanTrade(row.trade),
    location: scrubContactText(typeof row.location === "string" ? row.location : "").slice(0, 80),
    license: scrubContactText(typeof row.license === "string" ? row.license : "").slice(0, 40),
    phone,
    email,
  };
}

export function vendorsFromSettings(settings: unknown): OpsVendor[] {
  const bag = asRecord(settings);
  const raw = bag?.[OPS_DIRECTORY_SETTINGS_KEY];
  if (!Array.isArray(raw)) return [];
  return raw.map((row) => parseStoredVendor(row)).filter((row) => row !== null).slice(0, 100);
}

export function settingsWithVendors(
  prev: Record<string, unknown>,
  vendors: OpsVendor[]
): Record<string, unknown> {
  return {
    ...prev,
    [OPS_DIRECTORY_SETTINGS_KEY]: vendors.slice(0, 100).map((vendor) => ({
      id: vendor.id,
      name: vendor.name,
      trade: vendor.trade,
      location: vendor.location,
      license: vendor.license,
      phone: vendor.phone,
      email: vendor.email,
    })),
  };
}

export function publicVendor(vendor: OpsVendor): SummaryVendor {
  const name = scrubContactText(vendor.name).slice(0, 80) || "Vendor";
  return {
    id: vendor.id,
    name,
    trade: scrubContactText(vendor.trade).slice(0, 40) || vendor.trade,
    location: scrubContactText(vendor.location).slice(0, 80),
  };
}

export interface TaskDraftInput {
  propertyId: string;
  title: string;
  category: string;
  priority: string;
  cadence: string;
  assigneeName: string;
  vendorId: string;
  dueDate: string;
  notes: string;
  photoLabel: string;
  photoBytes: string;
  photoName: string;
}

export function parseTaskDraft(
  input: TaskDraftInput,
  now: Date
): { ok: true; task: OpsTask } | { ok: false; error: string } {
  const propertyId = input.propertyId.trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(propertyId)) {
    return { ok: false, error: "bad property" };
  }
  if (input.title.includes("data:") || input.notes.includes("data:")) {
    return { ok: false, error: "bad task" };
  }
  const title = cleanTitle(input.title);
  if (!title) return { ok: false, error: "title required" };
  const assigneeRaw = input.assigneeName.trim();
  if (assigneeRaw && (looksLikeEmail(assigneeRaw) || looksLikePhone(assigneeRaw))) {
    return { ok: false, error: "assignee is a name" };
  }
  const nowIso = now.toISOString();
  const photos: OpsPhotoHook[] = [];
  const byteLength = cleanByteLength(input.photoBytes);
  if (byteLength !== null && !input.photoName.includes("data:")) {
    photos.push({
      id: newOpsId("p"),
      label: input.photoLabel === "after" ? "after" : "before",
      capturedAt: nowIso,
      byteLength,
      fileName: cleanFileName(input.photoName || "photo"),
    });
  }
  const vendorId = VENDOR_ID_RE.test(input.vendorId.trim()) ? input.vendorId.trim() : null;
  return {
    ok: true,
    task: {
      id: newOpsId("t"),
      propertyId,
      title,
      category: cleanTrade(input.category),
      status: "todo",
      priority: cleanPriority(input.priority),
      cadence: cleanCadence(input.cadence),
      assigneeName: assigneeRaw ? scrubContactText(assigneeRaw).slice(0, 80) : null,
      vendorId,
      dueDate: cleanYmd(input.dueDate),
      notes: scrubContactText(input.notes).slice(0, 500),
      photos,
      updatedAt: nowIso,
    },
  };
}

export interface VendorDraftInput {
  name: string;
  trade: string;
  location: string;
  license: string;
  phone: string;
  email: string;
}

export function parseVendorDraft(
  input: VendorDraftInput
): { ok: true; vendor: OpsVendor } | { ok: false; error: string } {
  if (input.name.includes("data:") || input.location.includes("data:")) {
    return { ok: false, error: "bad vendor" };
  }
  const name = scrubContactText(input.name).slice(0, 80);
  if (!name || name === "[redacted]") return { ok: false, error: "name required" };
  const trade = (TRADES as readonly string[]).includes(input.trade.trim())
    ? (input.trade.trim() as Trade)
    : null;
  if (!trade) return { ok: false, error: "bad trade" };
  const phone = input.phone.trim();
  if (phone && !looksLikePhone(phone)) return { ok: false, error: "bad phone" };
  const email = input.email.trim().toLowerCase();
  if (email && !looksLikeEmail(email)) return { ok: false, error: "bad email" };
  return {
    ok: true,
    vendor: {
      id: newOpsId("v"),
      name,
      trade,
      location: scrubContactText(input.location).slice(0, 80),
      license: scrubContactText(input.license).slice(0, 40),
      phone: phone ? phone.slice(0, 32) : "",
      email: email ? email.slice(0, 120) : "",
    },
  };
}

export function isOccupied(stays: StaySpan[], propertyId: string, day: string): boolean {
  return stays.some(
    (stay) =>
      stay.propertyId === propertyId &&
      YMD_RE.test(stay.checkIn) &&
      YMD_RE.test(stay.checkOut) &&
      stay.checkIn <= day &&
      day < stay.checkOut
  );
}

export function vacantWindows(
  stays: StaySpan[],
  propertyId: string,
  from: string,
  days: number
): VacantWindow[] {
  const windowDays = eachDay(from, days);
  const windows: VacantWindow[] = [];
  let start: string | null = null;
  let prev: string | null = null;
  for (const day of windowDays) {
    const open = !isOccupied(stays, propertyId, day);
    if (open && !start) start = day;
    if (!open && start && prev) {
      windows.push({ start, end: prev });
      start = null;
    }
    prev = day;
  }
  if (start && prev) windows.push({ start, end: prev });
  return windows;
}

export function occupancyMarks(
  stays: StaySpan[],
  propertyId: string,
  from: string,
  days: number
): ("stay" | "open")[] {
  return eachDay(from, days).map((day) => (isOccupied(stays, propertyId, day) ? "stay" : "open"));
}

export function schedulingLabel(
  loaded: boolean,
  stays: StaySpan[],
  propertyId: string,
  due: string | null
): "unloaded" | "undated" | "overlap" | "vacant" {
  if (!loaded) return "unloaded";
  if (!due) return "undated";
  return isOccupied(stays, propertyId, due) ? "overlap" : "vacant";
}

export interface TaskFilter {
  propertyId?: string;
  assignee?: string;
  status?: TaskStatus | "all";
  trade?: string;
  recurringOnly?: boolean;
}

export function filterTasks(tasks: OpsTask[], filter: TaskFilter): OpsTask[] {
  return tasks.filter((task) => {
    if (filter.propertyId && filter.propertyId !== "all" && task.propertyId !== filter.propertyId) {
      return false;
    }
    if (filter.assignee && filter.assignee !== "all") {
      if ((task.assigneeName ?? "").toLowerCase() !== filter.assignee.toLowerCase()) return false;
    }
    if (filter.status && filter.status !== "all" && task.status !== filter.status) return false;
    if (filter.trade && filter.trade !== "all" && task.category !== filter.trade) return false;
    if (filter.recurringOnly && task.cadence === "once") return false;
    return true;
  });
}

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, normal: 1, low: 2 };

export function sortTasks(tasks: OpsTask[]): OpsTask[] {
  return [...tasks].sort((a, b) => {
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    const priority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (priority !== 0) return priority;
    return a.title.localeCompare(b.title);
  });
}

export function taskOverlapsStay(stays: StaySpan[], propertyId: string, due: string | null): boolean {
  if (!due) return false;
  return isOccupied(stays, propertyId, due);
}

function summaryTask(task: OpsTask): SummaryTask {
  return {
    id: task.id,
    title: scrubContactText(task.title),
    dueDate: task.dueDate,
    priority: task.priority,
    status: task.status,
    propertyId: task.propertyId,
    category: task.category,
  };
}

export function buildOpsSummary(input: {
  tasks: OpsTask[];
  vendors: OpsVendor[];
  properties: { id: string; name: string }[];
  stays: StaySpan[];
  scheduleLoaded: boolean;
  now: Date;
}): OpsSummary {
  const today = ymd(input.now);
  const tasks = input.tasks.map(summaryTask);
  const open = (task: SummaryTask) => task.status !== "done";
  const properties = [...input.properties]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((property) => {
      const mine = tasks.filter((task) => task.propertyId === property.id);
      const windows = input.scheduleLoaded
        ? vacantWindows(input.stays, property.id, today, VACANT_WINDOW_DAYS)
        : [];
      return {
        id: property.id,
        name: scrubContactText(property.name).slice(0, 120) || "Property",
        openTasks: mine.filter(open).length,
        overdueTasks: mine.filter((task) => open(task) && task.dueDate !== null && task.dueDate < today)
          .length,
        highPriorityTasks: mine.filter((task) => open(task) && task.priority === "high").length,
        nextVacantStart: windows[0]?.start ?? null,
        nextVacantEnd: windows[0]?.end ?? null,
      };
    });

  const schedule = input.scheduleLoaded
    ? {
        from: today,
        days: eachDay(today, SCHEDULE_STRIP_DAYS),
        rows: properties.map((property) => ({
          propertyId: property.id,
          name: property.name,
          marks: occupancyMarks(input.stays, property.id, today, SCHEDULE_STRIP_DAYS),
        })),
      }
    : null;

  return {
    ok: true,
    source: "haven-ops",
    feedMode: "summary",
    generatedAt: input.now.toISOString(),
    scheduleLoaded: input.scheduleLoaded,
    counts: {
      open: tasks.filter((task) => task.status === "todo").length,
      inProgress: tasks.filter((task) => task.status === "in_progress").length,
      done: tasks.filter((task) => task.status === "done").length,
      turnoverOpen: tasks.filter((task) => task.category === "Turnover" && open(task)).length,
    },
    properties,
    tasks,
    tasksDueToday: tasks.filter((task) => open(task) && task.dueDate === today),
    maintenanceByTrade: TRADES.map((trade) => ({
      trade,
      open: tasks.filter((task) => task.category === trade && open(task)).length,
    })),
    vendors: input.vendors.map(publicVendor),
    schedule,
  };
}

export function findContactLeak(value: unknown, depth = 0): string | null {
  if (depth > 8) return "deep";
  if (Array.isArray(value)) {
    for (const entry of value) {
      const leak = findContactLeak(entry, depth + 1);
      if (leak) return leak;
    }
    return null;
  }
  if (!value || typeof value !== "object") {
    if (typeof value === "string" && (emailPattern().test(value) || phonePattern().test(value))) {
      return "text";
    }
    return null;
  }
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_SUMMARY_KEYS.has(key.toLowerCase())) return `key:${key}`;
    const leak = findContactLeak(entry, depth + 1);
    if (leak) return leak;
  }
  return null;
}

/** Fail closed. A leaked summary is not returned. */
export function sealSummary(summary: OpsSummary): OpsSummary | null {
  if (findContactLeak(summary)) return null;
  return summary;
}
