export function Notice({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className="card no" style={{ borderColor: '#e6b0aa' }}>
      {error}
    </p>
  ) : null
}
