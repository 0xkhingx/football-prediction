import { Hero } from "@/components/Hero";
import { Intelligence, LeagueIndex } from "@/components/HomeSections";
import { TiesToWatch } from "@/components/TiesToWatch";
import { TopPicks } from "@/components/TopPicks";
import { SeasonRecord } from "@/components/SeasonRecord";
import { Reveal } from "@/components/Reveal";

export default function HomePage() {
  return (
    <div className="space-y-3">
      <Hero />
      <TiesToWatch />
      <Reveal><TopPicks /></Reveal>
      <Reveal><Intelligence /></Reveal>
      <Reveal><SeasonRecord /></Reveal>
      <Reveal><LeagueIndex /></Reveal>
    </div>
  );
}
