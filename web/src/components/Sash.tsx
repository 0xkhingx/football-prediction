/** The Matchday symbol: a ball cut by a diagonal sash, halves slipped along
    the cut. Geometry from brand/logo/master-symbol.svg (never mirror it,
    never close the slip). Sides take currentColor; the sash is lime. */
export function Sash({ className = "", sash = "#C6F135" }: { className?: string; sash?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M15.34 22.44A44 44 0 0 1 62.88 2.97L18.67 73.72A44 44 0 0 1 15.34 22.44ZM86.2 33.58A44 44 0 0 1 84.66 77.56A44 44 0 0 1 45.81 98.21Z"
      />
      <path fill={sash} d="M68.01 9.85A44 44 0 0 1 83.98 22.04L39.77 92.79A44 44 0 0 1 21.81 83.79Z" />
    </svg>
  );
}
