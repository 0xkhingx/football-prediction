import Link from "next/link";
import { LEAGUES } from "@/lib/constants";
import { LeagueMark } from "./LeagueMark";

export function Footer() {
  return (
    <footer className="hero-blue relative left-1/2 mt-3 w-screen -translate-x-1/2 overflow-hidden rounded-t-[2.5rem] pb-28 pt-12 text-white md:pb-4">
      <div className="mx-auto grid max-w-7xl gap-8 px-6 sm:grid-cols-[1.4fr_1fr_1fr] sm:px-10">
        <div>
          <p className="hidden max-w-xs text-sm leading-relaxed text-white/80 sm:block">
            A fair-play model for Europe&apos;s top five leagues. No odds in, no tips out — just
            the numbers, shown honestly.
          </p>
          <div className="flex gap-2 sm:mt-5">
            {LEAGUES.map((l) => (
              <Link key={l.code} href={`/fixtures?league=${l.code}`} aria-label={`${l.name} fixtures`} className="pressable lift rounded-xl">
                <LeagueMark code={l.code} className="h-9 w-14" tone="blue" />
              </Link>
            ))}
          </div>
        </div>
        <div className="hidden sm:block">
          <p className="text-[11px] text-lime font-medium">Explore</p>
          <ul className="mt-3 space-y-2 text-sm text-white/90">
            <li><Link className="hover:text-lime" href="/fixtures">Fixtures</Link></li>
            <li><Link className="hover:text-lime" href="/predict">Predictor</Link></li>
            <li><Link className="hover:text-lime" href="/simulator">Title simulator</Link></li>
            <li><Link className="hover:text-lime" href="/model">How the model works</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-[11px] text-lime font-medium">Small print</p>
          <p className="mt-3 text-sm leading-relaxed text-white/80">
            Research demo, not betting advice. League logos and club crests belong to their owners.
          </p>
        </div>
      </div>
      <p
        aria-hidden
        className="pointer-events-none mt-10 select-none whitespace-nowrap text-center font-display text-[26vw] uppercase leading-[0.78] text-white/[0.12] xl:text-[21rem]"
      >
        Matchday
      </p>
    </footer>
  );
}
