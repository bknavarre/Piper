/* Custom hosting icon: serving cloche on a platter, Lucide 24x24 / 2px
   round-stroke style. Chosen over table+chairs / home+utensils and the
   earlier turkey — reads cleanest at 20px. */
export default function HostingIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="6.2" r="1.4" />
      <path d="M12 7.6v1.6" />
      <path d="M4.5 17.5a7.5 7.5 0 0 1 15 0" />
      <path d="M2.5 17.5h19" />
      <path d="M5 21h14" />
    </svg>
  );
}
