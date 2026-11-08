import Link from "next/link";
import { leagueByCode } from "@/lib/constants";
import { formatDate } from "@/lib/weeks";
import type { Fixture } from "@/lib/types";
import { LeagueMark } from "./LeagueMark";
import { TeamCrest } from "./TeamCrest";

/** Dense, scannable view of a week's ties (desktop). */
export function FixtureTable({ fixtures, showLeague }: { fixtures: Fixture[]; showLeague: boolean }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-ink/[0.08] bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-royal text-left text-white">
            <th scope="col" className="px-4 py-3 text-[11px] font-medium">Kick-off</th>
            {showLeague && <th scope="col" className="px-4 py-3 text-[11px] font-medium">League</th>}
            <th scope="col" className="px-4 py-3 text-[11px] font-medium">Home</th>
            <th scope="col" className="px-2 py-3" aria-label="versus" />
            <th scope="col" className="px-4 py-3 text-[11px] font-medium">Away</th>
            <th scope="col" className="px-4 py-3 text-right text-[11px] font-medium">Model</th>
          </tr>
        </thead>
        <tbody>
          {fixtures.map((f) => {
            const href = `/predict?home=${encodeURIComponent(f.home)}&away=${encodeURIComponent(f.away)}&date=${encodeURIComponent(f.date)}`;
            return (
              <tr key={`${f.date}-${f.home}-${f.away}`} className="border-t border-ink/[0.06] transition-colors hover:bg-royal/[0.04]">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink/60">{formatDate(f.date)}</td>
                {showLeague && (
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      <LeagueMark code={f.league} className="h-6 w-9" />
                      <span className="text-xs text-ink/60">{leagueByCode(f.league)?.name ?? f.league_name}</span>
                    </span>
                  </td>
                )}
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2.5 font-semibold">
                    <TeamCrest name={f.home} className="h-8 w-8 text-[10px]" />
                    {f.home}
                  </span>
                </td>
                <td className="px-2 py-3 text-center font-mono text-[11px] uppercase text-ink/60">vs</td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2.5 font-semibold">
                    <TeamCrest name={f.away} className="h-8 w-8 text-[10px]" />
                    {f.away}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={href}
                    aria-label={`Predict ${f.home} versus ${f.away}`}
                    className="pressable inline-flex h-9 items-center gap-1.5 rounded-full bg-lime px-4 text-xs font-semibold text-ink hover:bg-royal hover:text-white"
                  >
                    Predict
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
