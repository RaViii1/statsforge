import axios from "axios";

const RIOT_KEY = process.env.RIOT_API_KEY;

const REGION_HOST: Record<string, string> = {
  na1: "na1.api.riotgames.com",
  euw1: "euw1.api.riotgames.com",
  eun1: "eun1.api.riotgames.com",
  kr: "kr.api.riotgames.com",
};

const REGIONAL_HOST: Record<string, string> = {
  americas: "americas.api.riotgames.com",
  europe: "europe.api.riotgames.com",
  asia: "asia.api.riotgames.com",
};

export function regionalFor(region: string): string {
  if (["na1", "br1", "la1", "la2", "oc1"].includes(region)) return "americas";
  if (["euw1", "eun1", "tr1", "ru"].includes(region)) return "europe";
  return "asia";
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function riotFetch<T>(host: string, path: string, retries = 3): Promise<T> {
  if (!RIOT_KEY) throw new Error("RIOT_API_KEY not set");
  console.log(`[riot] fetch ${host}${path}`);
  
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await axios.get<T>(`https://${host}${path}`, {
        headers: { "X-Riot-Token": RIOT_KEY },
      });
      console.log(`[riot] fetch ${host}${path} status=${res.status}`);
      return res.data as T;
    } catch (error: any) {
      if (error?.response?.status === 429 && attempt < retries) {
        const retryAfter = error.response.headers["retry-after"];
        const waitMs = retryAfter ? parseInt(retryAfter, 10) * 1000 : 10000;
        console.log(`[riot] rate limited, waiting ${waitMs}ms (attempt ${attempt + 1}/${retries})`);
        await sleep(waitMs);
        continue;
      }
      throw error;
    }
  }
  throw new Error("Max retries exceeded");
}

export { REGION_HOST, REGIONAL_HOST };
