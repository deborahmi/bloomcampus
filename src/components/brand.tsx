// The logo and the website's name. The owner can change the name under Website Content.
export function Brand({ name = 'Bloom Campus' }: { name?: string }) {
  return (
    <b>
      <svg width="32" height="32" viewBox="0 0 40 40" aria-hidden="true">
        <defs>
          <linearGradient id="bcg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--b1, #0a84c8)' }} />
            <stop offset="1" style={{ stopColor: 'var(--b2, #15b3a5)' }} />
          </linearGradient>
        </defs>
        <rect width="40" height="40" rx="10" fill="url(#bcg)" />
        <path d="M20 8c2 3 2 6 0 8-2-2-2-5 0-8z" fill="#fff08a" />
        <rect x="19" y="14" width="2" height="14" rx="1" fill="#fff" />
        <path d="M19 22c-1-5-5-6-9-5 0 4 4 7 9 5zM21 22c1-5 5-6 9-5 0 4-4 7-9 5z" fill="#fff" />
        <rect x="12" y="30" width="16" height="2.5" rx="1.2" fill="#fff" />
      </svg>
      {name}
    </b>
  )
}
