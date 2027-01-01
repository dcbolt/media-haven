/**
 * F-9018 — host inquiry list length is the rows returned, including past
 * the old cap of 8. F-9020 — each brief keeps the reservation row id that
 * the host page uses as the React key.
 *
 * Fake query client only. No network, no service-role key.
 */
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

register(
  new URL("./host-inquiry-list-loader.mjs", import.meta.url),
  pathToFileURL(import.meta.url),
);

delete process.env.NEXT_PUBLIC_SUPABASE_URL;
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
delete process.env.GUESTY_CLIENT_ID;
delete process.env.GUESTY_CLIENT_SECRET;

const { loadDashboardIntel } = await import("../lib/host-dashboard.ts");

let failed = 0;
function check(name, pass) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  if (!pass) failed = 1;
}

function inquiryRows(count) {
  return Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return {
      id: `inq-${n}`,
      property_id: "prop-1",
      guest_first_name: "Guest",
      check_in: "2026-12-20",
      check_out: "2026-12-24",
      status: "inquiry",
    };
  });
}

function fakeDb(rows) {
  return {
    from(table) {
      let data = [];
      let cap = null;
      const builder = {
        select(columns) {
          const cols = String(columns);
          if (table === "properties") {
            data = [{ id: "prop-1", name: "Villa One" }];
          } else if (cols.includes("created_at") || cols === "guesty_id") {
            data = [];
          } else {
            data = rows;
          }
          return builder;
        },
        eq() {
          return builder;
        },
        in() {
          return builder;
        },
        gte() {
          return builder;
        },
        lte() {
          return builder;
        },
        order() {
          return builder;
        },
        limit(n) {
          cap = n;
          return builder;
        },
        then(resolve, reject) {
          const out = cap == null ? data : data.slice(0, cap);
          return Promise.resolve({ data: out, error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

for (const count of [0, 8, 9, 19]) {
  const rows = inquiryRows(count);
  const intel = await loadDashboardIntel(fakeDb(rows));
  check(
    `F-9018 inquiry list length is ${count}`,
    Boolean(intel) && intel.inquiries.length === count,
  );
  check(
    `F-9020 inquiry row ids kept for ${count} rows`,
    Boolean(intel) &&
      intel.inquiries.every((row, i) => row.id === rows[i].id),
  );
}

const pagePath = fileURLToPath(
  new URL("../app/host/page.tsx", import.meta.url),
);
const page = readFileSync(pagePath, "utf8");
check(
  "F-9020 inquiry list keys each row on s.id",
  /intel\.inquiries\.map\(\(s\) => \(\s*<li key=\{s\.id\}/.test(page),
);

if (failed) process.exit(1);
