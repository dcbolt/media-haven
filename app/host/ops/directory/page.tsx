import Link from "next/link";
import { redirect } from "next/navigation";
import ApiForm from "../../api-form";
import { isHostAuthenticated } from "@/lib/host-auth";
import { TRADES } from "@/lib/ops-maintenance";
import { listVendors } from "@/lib/ops-maintenance-store";

export const dynamic = "force-dynamic";

function telHref(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.replace(/\D/g, "").length < 10) return null;
  return `tel:${digits}`;
}

/**
 * Host directory. Phone and email render here for a signed-in host and are
 * not included in `/api/host/ops/summary` or `/api/host/ops/directory`.
 */
export default async function DirectoryPage() {
  if (!(await isHostAuthenticated())) redirect("/host/login");
  const vendors = await listVendors();
  const trades = [...new Set(vendors.map((vendor) => vendor.trade))];

  return (
    <main className="mx-auto max-w-3xl p-4 pb-12 sm:p-6" data-ops="directory">
      <header>
        <p className="hop-kicker">Maintenance</p>
        <h1 className="mt-1 text-3xl font-bold text-ocean-700">Vendor directory</h1>
        <p className="mt-2 text-sm text-ocean-900/70">
          Contacts stay on this page. The ops board and summary feed show name
          and trade only.{" "}
          <Link href="/host/ops" className="font-semibold text-ocean-500">
            Ops board
          </Link>
        </p>
      </header>

      {vendors.length === 0 ? (
        <p className="hop-card text-sm text-ocean-900/60">No vendors yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {vendors.map((vendor) => {
            const call = vendor.phone ? telHref(vendor.phone) : null;
            return (
              <li key={vendor.id} className="hop-card mt-0">
                <p className="font-semibold">{vendor.name}</p>
                <p className="text-xs font-semibold uppercase tracking-wide text-ocean-500">
                  {vendor.trade}
                </p>
                <p className="mt-1 text-sm text-ocean-900/70">
                  {vendor.location ? <span>{vendor.location}</span> : null}
                  {vendor.license ? <span> · Lic. {vendor.license}</span> : null}
                </p>
                <p className="mt-2 text-sm">
                  {call ? (
                    <a href={call} className="font-semibold text-ocean-500">
                      {vendor.phone}
                    </a>
                  ) : (
                    <span className="text-ocean-900/50">No phone on file</span>
                  )}
                  {vendor.email ? (
                    <>
                      {" · "}
                      <a href={`mailto:${vendor.email}`} className="font-semibold text-ocean-500">
                        {vendor.email}
                      </a>
                    </>
                  ) : null}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {trades.length > 0 ? (
        <p className="mt-4 text-xs text-ocean-900/50">Trades on file: {trades.join(" · ")}</p>
      ) : null}

      <section className="hop-card">
        <h2 className="text-lg">Add a vendor</h2>
        <p className="mt-1 text-sm text-ocean-900/60">
          Phone and email are saved for this directory only. They are stripped
          from summary payloads.
        </p>
        <ApiForm
          op="add-vendor"
          endpoint="/api/host/ops/directory"
          successText="Vendor saved"
          className="mt-3 space-y-3"
        >
          <label className="block text-sm font-semibold text-ocean-700">
            Name
            <input name="name" required maxLength={80} className="mt-1 block w-full rounded-xl border border-sand-300 p-2" />
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            Trade
            <select name="trade" className="mt-1 block w-full rounded-xl border border-sand-300 p-2">
              {TRADES.map((trade) => (
                <option key={trade} value={trade}>
                  {trade}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            Location
            <input name="location" maxLength={80} className="mt-1 block w-full rounded-xl border border-sand-300 p-2" />
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            License
            <input name="license" maxLength={40} className="mt-1 block w-full rounded-xl border border-sand-300 p-2" />
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            Phone
            <input name="phone" autoComplete="off" inputMode="tel" className="mt-1 block w-full rounded-xl border border-sand-300 p-2" />
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            Email
            <input name="email" autoComplete="off" inputMode="email" className="mt-1 block w-full rounded-xl border border-sand-300 p-2" />
          </label>
          <button type="submit" className="rounded-full bg-ocean-500 px-5 py-2 font-semibold text-white">
            Save vendor
          </button>
        </ApiForm>
      </section>
    </main>
  );
}
