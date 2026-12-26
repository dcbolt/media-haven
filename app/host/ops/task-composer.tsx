"use client";

import { useState } from "react";
import ApiForm from "../api-form";
import PhotoHook from "./photo-hook";
import { TASK_CADENCES, TASK_PRIORITIES, TRADES } from "@/lib/ops-maintenance";

export interface ComposerSchedule {
  id: string;
  name: string;
  vacantDates: string[];
  note: string;
}

export interface ComposerVendor {
  id: string;
  name: string;
  trade: string;
}

/**
 * New-task form. Vacant dates and vendor names are already stripped of
 * contact fields by the server. The photo control does not post the file.
 */
export default function TaskComposer({
  schedules,
  vendors,
  defaultPropertyId,
  lockProperty = false,
}: {
  schedules: ComposerSchedule[];
  vendors: ComposerVendor[];
  defaultPropertyId?: string;
  lockProperty?: boolean;
}) {
  const initial =
    schedules.find((row) => row.id === defaultPropertyId)?.id ?? schedules[0]?.id ?? "";
  const [propertyId, setPropertyId] = useState(initial);
  const current = schedules.find((row) => row.id === propertyId) ?? schedules[0];

  if (!current) {
    return (
      <section className="hop-card">
        <h2 className="text-lg">New task</h2>
        <p className="mt-2 text-sm text-ocean-900/60">
          No properties are loaded, so a task cannot be saved yet. The phone
          photo control is ready. Saving needs the database. This PR does not
          add a table.
        </p>
        <PhotoHook />
      </section>
    );
  }

  return (
    <section className="hop-card">
      <h2 className="text-lg">New task</h2>
      <p className="mt-1 text-sm text-ocean-900/60">{current.note}</p>
      <ApiForm
        op="create-task"
        endpoint="/api/host/ops/tasks"
        successText="Task added"
        className="mt-3 space-y-3"
      >
        {lockProperty ? (
          <input type="hidden" name="propertyId" value={current.id} />
        ) : (
          <label className="block text-sm font-semibold text-ocean-700">
            Property
            <select
              name="propertyId"
              value={propertyId}
              onChange={(event) => setPropertyId(event.target.value)}
              className="mt-1 block w-full rounded-xl border border-sand-300 p-2"
            >
              {schedules.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {lockProperty ? <p className="text-sm font-semibold">{current.name}</p> : null}
        <label className="block text-sm font-semibold text-ocean-700">
          What needs doing?
          <input
            name="title"
            required
            maxLength={140}
            className="mt-1 block w-full rounded-xl border border-sand-300 p-2"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-ocean-700">
            Trade
            <select name="category" className="mt-1 block w-full rounded-xl border border-sand-300 p-2">
              {TRADES.map((trade) => (
                <option key={trade} value={trade}>
                  {trade}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            Assignee
            <input
              name="assigneeName"
              maxLength={80}
              placeholder="Name"
              className="mt-1 block w-full rounded-xl border border-sand-300 p-2"
            />
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            Priority
            <select name="priority" defaultValue="normal" className="mt-1 block w-full rounded-xl border border-sand-300 p-2">
              {TASK_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            Cadence
            <select name="cadence" defaultValue="once" className="mt-1 block w-full rounded-xl border border-sand-300 p-2">
              {TASK_CADENCES.map((cadence) => (
                <option key={cadence} value={cadence}>
                  {cadence}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            Due on a vacant day
            <select name="dueDate" className="mt-1 block w-full rounded-xl border border-sand-300 p-2">
              <option value="">No date</option>
              {current.vacantDates.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-ocean-700">
            Vendor
            <select name="vendorId" className="mt-1 block w-full rounded-xl border border-sand-300 p-2">
              <option value="">None</option>
              {vendors.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>
                  {vendor.name} · {vendor.trade}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-sm font-semibold text-ocean-700">
          Notes
          <textarea
            name="notes"
            rows={2}
            maxLength={500}
            className="mt-1 block w-full rounded-xl border border-sand-300 p-2"
          />
        </label>
        <p className="text-xs text-ocean-900/50">
          Phone numbers and email addresses belong on the directory. Task text
          is stored without them.
        </p>
        <PhotoHook />
        <button
          type="submit"
          className="rounded-full bg-ocean-500 px-5 py-2 font-semibold text-white"
        >
          Add task
        </button>
      </ApiForm>
    </section>
  );
}
