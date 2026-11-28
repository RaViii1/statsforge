import { regionalFor, riotFetch, REGIONAL_HOST } from "./client";
import { riotLimiter } from "./rateLimiter";

export async function getMatch(region: string, matchId: string): Promise<any> {
  const regional = regionalFor(region);
  await riotLimiter.acquire();
  const host = REGIONAL_HOST[regional] ?? REGIONAL_HOST.europe;
  return riotFetch<any>(host, `/lol/match/v5/matches/${matchId}`);
}

export async function getMatchIdsByPuuid(region: string, puuid: string, start = 0, count = 20): Promise<string[]> {
  const regional = regionalFor(region);
  await riotLimiter.acquire();
  const host = REGIONAL_HOST[regional] ?? REGIONAL_HOST.europe;
  return riotFetch<string[]>(host, `/lol/match/v5/matches/by-puuid/${puuid}/ids?start=${start}&count=${count}`);
}
