/* Custom pantry tab icon: pantry door with stocked shelves, Lucide 24x24 /
   2px round-stroke style. Replaces the Package box fallback; chosen over
   shelf-with-jars (mushes at tab size) and single jar (reads as jam). */
export default function PantryIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="1" />
      <path d="M5 10h14" />
      <path d="M5 16h14" />
      <path d="M8.5 10V6.8h2.6V10" />
      <path d="M14 16v-3h2.6v3" />
    </svg>
  );
}
