import { z } from "zod";
import evidenceJson from "../data/evidence.json";
import { caseRun, type CaseRun } from "./case-runs";
import { loadHeir, type LoadedHeir } from "./heir/load";
import { standin } from "./heir/standin";
import { SeenReroute } from "./schemas/scan";
import { seenReroutes } from "./store/queries";

const savedReroute = z.object({ reroute: SeenReroute }).parse(evidenceJson).reroute;

export interface HomeData {
  heir: LoadedHeir | null;
  inventory: CaseRun | null;
  pull: CaseRun | null;
  reroute: SeenReroute;
  rerouteReplayed: boolean;
}

export async function loadHome(): Promise<HomeData> {
  const [heir, inventory, reroutes] = await Promise.all([
    loadHeir(standin.slug).then((found) => found, () => null),
    caseRun("ask-py").then((found) => found, () => null),
    seenReroutes().then((seen) => [...seen.values()], () => []),
  ]);
  const latest = reroutes.sort((a, b) => b.at.localeCompare(a.at))[0];
  return { heir, inventory, pull: inventory?.migration.pull ? inventory : null, reroute: latest ?? savedReroute, rerouteReplayed: !latest };
}
