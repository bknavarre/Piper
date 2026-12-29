/* Custom hosting icon: turkey, drawn in Lucide's 24x24 / 2px round-stroke
   style (Lucide has no turkey). Side view so it reads at 20px. */
export default function TurkeyIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 12 3.5 5.5" />
      <path d="M9.5 11 7 4" />
      <path d="M11 10.8 11 4.2" />
      <ellipse cx="13" cy="14.5" rx="6" ry="4.3" />
      <circle cx="19.2" cy="9.6" r="2" />
      <path d="M21.2 9.6 23 10.4 21.1 11.4" />
      <path d="M11.5 18.8v2.4M15 18.8v2.4" />
    </svg>
  );
}
