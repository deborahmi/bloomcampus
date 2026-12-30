// The Bloom Campus seedling growing, shown while a page loads or something is being saved.
export function Loader({ label = 'Loading…', over }: { label?: string; over?: boolean }) {
  return (
    <div className={`bcl${over ? ' bcl-over' : ''}`} role="status" aria-live="polite">
      <div className="bcl-box" aria-hidden="true">
        <svg viewBox="0 0 40 40">
          <rect x="12" y="30" width="16" height="2.5" rx="1.2" fill="#fff" />
          <rect className="bcl-stem" x="19" y="14" width="2" height="16" rx="1" fill="#fff" />
          <path className="bcl-leaves" d="M19 22c-1-5-5-6-9-5 0 4 4 7 9 5zM21 22c1-5 5-6 9-5 0 4-4 7-9 5z" fill="#fff" />
          <path className="bcl-bud" d="M20 6c2.4 3.4 2.4 6.6 0 9-2.4-2.4-2.4-5.6 0-9z" fill="#fff08a" />
        </svg>
      </div>
      <span>{label}</span>
    </div>
  )
}
