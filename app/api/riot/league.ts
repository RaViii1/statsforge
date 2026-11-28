import { riotFetch, REGION_HOST } from "./client";
import { riotLimiter } from "./rateLimiter";

export interface LeagueEntryDTO {
  leagueId: string;
  summonerId: string;
  summonerName: string;
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
  hotStreak: boolean;
  veteran: boolean;
  freshBlood: boolean;
  inactive: boolean;
}

export async function getChallengerLeague(region: string, queue: "RANKED_SOLO_5x5" | "RANKED_FLEX_SR" = "RANKED_SOLO_5x5"): Promise<{ entries: LeagueEntryDTO[] }> {
  await riotLimiter.acquire();
  const host = REGION_HOST[region] ?? REGION_HOST.na1;
  return riotFetch<{ entries: LeagueEntryDTO[] }>(host, `/lol/league/v4/challengerleagues/by-queue/${queue}`);
}

export async function getGrandmasterLeague(region: string, queue: "RANKED_SOLO_5x5" | "RANKED_FLEX_SR" = "RANKED_SOLO_5x5"): Promise<{ entries: LeagueEntryDTO[] }> {
  await riotLimiter.acquire();
  const host = REGION_HOST[region] ?? REGION_HOST.na1;
  return riotFetch<{ entries: LeagueEntryDTO[] }>(host, `/lol/league/v4/grandmasterleagues/by-queue/${queue}`);
}

export async function getMasterLeague(region: string, queue: "RANKED_SOLO_5x5" | "RANKED_FLEX_SR" = "RANKED_SOLO_5x5"): Promise<{ entries: LeagueEntryDTO[] }> {
  await riotLimiter.acquire();
  const host = REGION_HOST[region] ?? REGION_HOST.na1;
  return riotFetch<{ entries: LeagueEntryDTO[] }>(host, `/lol/league/v4/masterleagues/by-queue/${queue}`);
}
