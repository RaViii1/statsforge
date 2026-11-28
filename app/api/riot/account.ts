import { regionalFor, riotFetch, REGIONAL_HOST } from "./client";
import { riotLimiter } from "./rateLimiter";

export interface AccountDTO {
  puuid: string;
  gameName: string;
  tagLine: string;
}

export async function getAccountByRiotId(region: string, gameName: string, tagLine: string): Promise<AccountDTO> {
  const regional = regionalFor(region);
  await riotLimiter.acquire();
  const host = REGIONAL_HOST[regional] ?? REGIONAL_HOST.europe;
  return riotFetch<AccountDTO>(host, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`);
}

export async function getAccountByPuuid(region: string, puuid: string): Promise<AccountDTO> {
  const regional = regionalFor(region);
  await riotLimiter.acquire();
  const host = REGIONAL_HOST[regional] ?? REGIONAL_HOST.europe;
  return riotFetch<AccountDTO>(host, `/riot/account/v1/accounts/by-puuid/${puuid}`);
}
