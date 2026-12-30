export function Notice({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
      {error}
    </p>
  ) : null
}
