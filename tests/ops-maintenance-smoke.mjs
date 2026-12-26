/**
 * Ops maintenance: vacancy windows, task text scrubbing, and summary feeds.
 * No database. Vendor phone and email must not survive buildOpsSummary.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  buildOpsSummary,
  filterTasks,
  findContactLeak,
  parseStoredTask,
  parseTaskDraft,
  parseVendorDraft,
  publicVendor,
  schedulingLabel,
  scrubContactText,
  sealSummary,
  settingsWithTasks,
  vacantWindows,
  TASK_STATUSES,
} from "../lib/ops-maintenance.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const dunes = "11111111-1111-4111-8111-111111111111";
const now = new Date("2026-08-01T15:00:00.000Z");
let failed = 0;

function check(name, pass, detail = "") {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!pass) failed += 1;
}

check("ISO date is not treated as a phone", scrubContactText("2026-08-04") === "2026-08-04");
check(
  "property id is not treated as a phone",
  findContactLeak({ id: dunes }) === null && scrubContactText(dunes) === dunes
);
check(
  "phone in a title is scrubbed",
  scrubContactText("Pump 321-555-0199") === "Pump [redacted]"
);
check(
  "email is scrubbed",
  scrubContactText("Write vendor@example.com today") === "Write [redacted] today"
);

const stays = [
  { propertyId: dunes, checkIn: "2026-08-01", checkOut: "2026-08-04" },
];
const windows = vacantWindows(stays, dunes, "2026-08-01", 7);
check(
  "vacant window starts the checkout day",
  windows.length === 1 && windows[0].start === "2026-08-04" && windows[0].end === "2026-08-07",
  JSON.stringify(windows)
);
check(
  "due date inside a stay overlaps",
  schedulingLabel(true, stays, dunes, "2026-08-02") === "overlap"
);
check(
  "due date after checkout is vacant",
  schedulingLabel(true, stays, dunes, "2026-08-05") === "vacant"
);
check(
  "missing reservation load is not called vacant",
  schedulingLabel(false, [], dunes, "2026-08-05") === "unloaded"
);

const draft = parseTaskDraft(
  {
    propertyId: dunes,
    title: "Pump 321-555-0199",
    category: "Pool",
    priority: "high",
    cadence: "once",
    assigneeName: "Sam",
    vendorId: "",
    dueDate: "2026-08-05",
    notes: "see vendor@example.com",
    photoLabel: "before",
    photoBytes: "1200",
    photoName: "pump.jpg",
  },
  now
);
check("task draft accepts a scrubbed title", draft.ok === true);
const task = draft.ok ? draft.task : null;
check("stored title has no phone", task?.title === "Pump [redacted]");
check("stored notes have no email", task?.notes === "see [redacted]");
check("photo hook keeps size not bytes", task?.photos.length === 1 && task.photos[0].byteLength === 1200);
check("assignee name kept", task?.assigneeName === "Sam");

const emailAssignee = parseTaskDraft(
  {
    propertyId: dunes,
    title: "Filter",
    category: "General",
    priority: "normal",
    cadence: "once",
    assigneeName: "sam@example.com",
    vendorId: "",
    dueDate: "",
    notes: "",
    photoLabel: "",
    photoBytes: "",
    photoName: "",
  },
  now
);
check("assignee cannot be an email", emailAssignee.ok === false);

const poisoned = task
  ? parseStoredTask(
      {
        ...task,
        phone: "321-555-0199",
        email: "vendor@example.com",
        photos: [{ ...task.photos[0], src: "data:image/jpeg;base64,AAAA" }],
      },
      dunes
    )
  : null;
check("stored photo with a data url is dropped", poisoned?.photos.length === 0);
check(
  "parsed task json has no contact or data url",
  poisoned !== null &&
    !JSON.stringify(poisoned).includes("321-555-0199") &&
    !JSON.stringify(poisoned).includes("vendor@example.com") &&
    !JSON.stringify(poisoned).includes("base64")
);

const bag = task
  ? settingsWithTasks({ feeds: { weather: false }, displayName: "Dunes" }, [task])
  : null;
check("task write keeps other property settings", bag?.feeds?.weather === false && bag?.displayName === "Dunes");
check(
  "task settings blob has no phone",
  bag !== null && !JSON.stringify(bag).includes("321-555-0199")
);

const vendor = parseVendorDraft({
  name: "Example Pool",
  trade: "Pool",
  location: "Melbourne Beach",
  license: "",
  phone: "321-555-0199",
  email: "vendor@example.com",
});
check("directory draft keeps a phone for the host page", vendor.ok === true && vendor.vendor.phone === "321-555-0199");
const pub = vendor.ok ? publicVendor(vendor.vendor) : null;
check("public vendor has no phone field", pub !== null && !("phone" in pub) && !("email" in pub));

const once = task;
const weekly = task
  ? { ...task, id: "t_abcdefabcdef", cadence: "weekly", status: "in_progress", title: "Weekly filter" }
  : null;
check(
  "recurring filter drops one-time tasks",
  once && weekly ? filterTasks([once, weekly], { recurringOnly: true }).length === 1 : false
);
check("status list is the three-step workflow", TASK_STATUSES.join(",") === "todo,in_progress,done");

const summary =
  vendor.ok && task
    ? buildOpsSummary({
        tasks: [{ ...task, assigneeName: "Sam", notes: "secret 321-555-0100" }],
        vendors: [vendor.vendor],
        properties: [{ id: dunes, name: "The Dunes" }],
        stays,
        scheduleLoaded: true,
        now,
      })
    : null;
const sealed = summary ? sealSummary(summary) : null;
const summaryJson = sealed ? JSON.stringify(sealed) : "";
check("summary seals", sealed !== null);
check("summary has no phone digits", !summaryJson.includes("321-555-0199") && !summaryJson.includes("321-555-0100"));
check("summary has no email", !summaryJson.includes("vendor@example.com") && !summaryJson.includes("@"));
check("summary omits assignee, notes, and photos", !summaryJson.includes("assigneeName") && !summaryJson.includes("secret") && !summaryJson.includes("photos"));
check("summary marks the occupied night", sealed?.schedule?.rows[0]?.marks[0] === "stay");
check("summary marks the checkout day open", sealed?.schedule?.rows[0]?.marks[3] === "open");
check(
  "summary names the next vacant stretch",
  sealed?.properties[0]?.nextVacantStart === "2026-08-04" &&
    sealed?.properties[0]?.nextVacantEnd === "2026-08-21"
);
check("trade rollup counts the open pool task", sealed?.maintenanceByTrade.find((row) => row.trade === "Pool")?.open === 1);

const leaked = sealed ? sealSummary({ ...sealed, phone: "321-555-0199" }) : null;
check("a phone key fails the summary closed", leaked === null);
check("leak detector names the key, not the value", findContactLeak({ phone: "321-555-0199" }) === "key:phone");

const storeSrc = readFileSync(`${root}/lib/ops-maintenance-store.ts`, "utf8");
check(
  "stay read selects dates and status only",
  storeSrc.includes('.select("property_id, check_in, check_out, status")') &&
    !storeSrc.includes("guest_first_name") &&
    !storeSrc.includes("guest_last_name")
);
const summaryRoute = readFileSync(`${root}/app/api/host/ops/summary/route.ts`, "utf8");
check("summary route seals before respond", summaryRoute.includes("sealSummary("));
check(
  "summary route returns the sealed object",
  summaryRoute.includes("NextResponse.json(summary")
);
const directoryRoute = readFileSync(`${root}/app/api/host/ops/directory/route.ts`, "utf8");
check(
  "directory json uses the sealed vendor list",
  directoryRoute.includes("vendors: summary.vendors") && !directoryRoute.includes("vendor.phone")
);

if (failed > 0) {
  console.log(`FAIL  ${failed} ops maintenance checks`);
  process.exit(1);
}
console.log("PASS  ops maintenance");
