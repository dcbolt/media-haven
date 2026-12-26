import Link from "next/link";
import { redirect } from "next/navigation";
import { isHostAuthenticated } from "@/lib/host-auth";
import { LaterNote } from "../shell-ui";

/** Shell placeholder. Alerts and messages stay on the ops board and HavenOps. */
export default async function MessagesPage() {
  if (!(await isHostAuthenticated())) redirect("/host/login");

  return (
    <main className="mx-auto max-w-3xl p-4 pb-12 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ocean-500">
        Messages and Alerts
      </p>
      <h1 className="mt-1 text-3xl font-bold text-ocean-700">Messages and Alerts</h1>
      <LaterNote title="Inbox, bookings, and inquiries">
        <ul>
          <li>
            <a href="https://ops.thefloridahavens.com">Ops board</a> — alerts,
            bookings, inquiries, messages, and the tab-title count
          </li>
          <li>
            <a href="https://havenops.vercel.app">HavenOps</a> — guest inbox
            summary used by that board
          </li>
          <li>
            <Link href="/host">HUD</Link> still lists the attention items this
            app already syncs
          </li>
        </ul>
      </LaterNote>
    </main>
  );
}
