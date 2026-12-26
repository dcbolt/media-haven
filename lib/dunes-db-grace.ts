/** PostgREST / Postgres errors when a table or relation is not migrated yet. */
export function isSupabaseSchemaMissingError(
  error: { message?: string; code?: string } | null | undefined
): boolean {
  if (!error) return false;
  const code = String(error.code ?? "");
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    (msg.includes("could not find") && msg.includes("schema cache"))
  );
}