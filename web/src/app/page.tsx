import { Hero } from "@/components/Hero";
import { Intelligence, LeagueIndex } from "@/components/HomeSections";
import { TiesToWatch } from "@/components/TiesToWatch";
import { TopPicks } from "@/components/TopPicks";
import { SeasonRecord } from "@/components/SeasonRecord";

export default function HomePage() {
  return (
    <div className="space-y-3">
      <Hero />
      <TiesToWatch />
      <TopPicks />
      <Intelligence />
      <SeasonRecord />
      <LeagueIndex />
    </div>
  );
}
