"use client";

import { useEffect, useState } from "react";

/**
 * Phone-photo hook. The file input has no name, so the bytes are not posted.
 * The form only receives a label, a file name, and a size. Storage of the
 * bytes waits on a GO-gated photo table.
 */
export default function PhotoHook({
  defaultLabel = "before",
}: {
  defaultLabel?: "before" | "after";
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [bytes, setBytes] = useState(0);
  const [fileName, setFileName] = useState("");
  const [label, setLabel] = useState(defaultLabel);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function take(file: File | null) {
    if (!file || !file.type.startsWith("image/") || file.size <= 0 || file.size > 12_000_000) {
      setPreview(null);
      setBytes(0);
      setFileName("");
      return;
    }
    setPreview(URL.createObjectURL(file));
    setBytes(file.size);
    setFileName(file.name);
  }

  return (
    <div className="hop-photo">
      <span className="hop-kicker">Phone photo</span>
      <div className="mt-2 flex flex-wrap gap-2">
        <label className="text-sm font-semibold text-ocean-700">
          Take a photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            data-photo-hook="phone"
            className="mt-1 block w-full text-sm"
            onChange={(event) => take(event.target.files?.[0] ?? null)}
          />
        </label>
        <label className="text-sm font-semibold text-ocean-700">
          Choose from library
          <input
            type="file"
            accept="image/*"
            className="mt-1 block w-full text-sm"
            onChange={(event) => take(event.target.files?.[0] ?? null)}
          />
        </label>
      </div>
      {preview ? (
        // Blob preview only. The file is not uploaded.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Phone photo preview" className="mt-3" />
      ) : (
        <p className="mt-2 text-sm text-ocean-900/60">
          Preview stays in this browser. The file is not uploaded. A later
          store, after an explicit GO, would keep the bytes.
        </p>
      )}
      <label className="mt-2 block text-sm font-semibold text-ocean-700">
        Before or after
        <select
          name="photoLabel"
          value={label}
          onChange={(event) => setLabel(event.target.value === "after" ? "after" : "before")}
          className="mt-1 block rounded-xl border border-sand-300 p-2"
        >
          <option value="before">Before</option>
          <option value="after">After</option>
        </select>
      </label>
      <input type="hidden" name="photoBytes" value={bytes > 0 ? String(bytes) : ""} />
      <input type="hidden" name="photoName" value={bytes > 0 ? fileName : ""} />
    </div>
  );
}
