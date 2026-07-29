export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden>
      <rect width="512" height="512" rx="116" fill="#17A566" />
      <rect x="168" y="96" width="26" height="70" rx="13" fill="#0B5637" />
      <rect x="318" y="96" width="26" height="70" rx="13" fill="#0B5637" />
      <rect x="118" y="140" width="276" height="266" rx="46" fill="#ffffff" />
      <rect x="118" y="200" width="276" height="6" fill="#D3F3E1" />
      <path
        d="M186 300 L238 352 L342 236"
        stroke="#17A566"
        strokeWidth="40"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  )
}
