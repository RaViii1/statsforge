import { riotFetch, REGION_HOST } from "./client";
import { riotLimiter } from "./rateLimiter";

export interface SummonerDTO {
  puuid: string;
  accountId: string;
  id: string;
  profileIconId: number;
  summonerLevel: number;
}

export async function getSummonerByPuuid(region: string, puuid: string): Promise<SummonerDTO> {
  await riotLimiter.acquire();
  const host = REGION_HOST[region] ?? REGION_HOST.na1;
  return riotFetch<SummonerDTO>(host, `/lol/summoner/v4/summoners/by-puuid/${puuid}`);
}

export async function getSummonerByName(region: string, name: string): Promise<SummonerDTO> {
  await riotLimiter.acquire();
  const host = REGION_HOST[region] ?? REGION_HOST.na1;
  return riotFetch<SummonerDTO>(host, `/lol/summoner/v4/summoners/by-name/${name}`);
}
