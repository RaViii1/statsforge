import { NextResponse } from 'next/server';
import axios from 'axios';
import { createServiceClient } from '@/lib/supabase/service';
import { PLATFORM_TO_REGION } from '@/lib/utils';

const STALE_HOURS = 24;

export async function GET(
  request: Request,
  context: { params: Promise<{ server: string; username: string; tagline: string }> }
) {
  const { server, username, tagline } = await context.params;

  const API_KEY = process.env.RIOT_API_KEY as string;
  const decodedGameName = decodeURIComponent(username).trim();
  const decodedTagLine = decodeURIComponent(tagline).trim();
  const region = PLATFORM_TO_REGION[server.toLowerCase()] || 'europe';
  const regionalHost = `${region}.api.riotgames.com`;

  const supabase = createServiceClient();

  // 1. Check DB for player
  let cached: any = null;
  try {
    const { data } = await supabase
      .from('lol_players')
      .select('*')
      .ilike('summoner_name', decodedGameName)
      .ilike('tag_line', decodedTagLine)
      .eq('region', server.toLowerCase())
      .maybeSingle();
    cached = data;
  } catch (e) {
    console.error('DB cache read failed:', e);
  }

  // 2. Determine if we need to fetch from Riot API
  let shouldFetch = false;
  if (!cached) {
    shouldFetch = true; // Player not in DB
  } else if (!cached.last_match_fetch) {
    shouldFetch = true; // Never fetched matches
  } else {
    const lastFetch = new Date(cached.last_match_fetch).getTime();
    const hoursSinceFetch = (Date.now() - lastFetch) / (1000 * 60 * 60);
    shouldFetch = hoursSinceFetch >= STALE_HOURS; // Stale if > 24h
  }

  // 3. If stale or missing, fetch from Riot API
  if (shouldFetch && API_KEY) {
    try {
      console.log(`[profile] Fetching from Riot API for ${decodedGameName}#${decodedTagLine}`);
      
      const accountResponse = await axios.get(
        `https://${regionalHost}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(decodedGameName)}/${encodeURIComponent(decodedTagLine)}`,
        { headers: { 'X-Riot-Token': API_KEY } }
      );
      const accountData = accountResponse.data;

      const summonerResponse = await axios.get(
        `https://${server}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${accountData.puuid}`,
        { headers: { 'X-Riot-Token': API_KEY } }
      );

      // Fetch ranked data
      let rankedData: any[] = [];
      try {
        const rankedResponse = await axios.get(
          `https://${server}.api.riotgames.com/lol/league/v4/entries/by-puuid/${accountData.puuid}`,
          { headers: { 'X-Riot-Token': API_KEY } }
        );
        rankedData = rankedResponse.data || [];
      } catch (e) {
        console.error('Failed to fetch ranked data:', e);
      }

      const soloRank = rankedData.find((r: any) => r.queueType === 'RANKED_SOLO_5x5');
      const flexRank = rankedData.find((r: any) => r.queueType === 'RANKED_FLEX_SR');

      // Upsert to DB with ranked data
      try {
        await supabase.from('lol_players').upsert({
          puuid: accountData.puuid,
          summoner_name: accountData.gameName,
          tag_line: accountData.tagLine,
          region: server.toLowerCase(),
          account_id: summonerResponse.data.accountId,
          summoner_id: summonerResponse.data.id,
          profile_icon: summonerResponse.data.profileIconId,
          summoner_level: summonerResponse.data.summonerLevel,
          tier: soloRank?.tier ?? flexRank?.tier ?? null,
          rank: soloRank?.rank ?? flexRank?.rank ?? null,
          lp: soloRank?.leaguePoints ?? flexRank?.leaguePoints ?? null,
          wins: soloRank?.wins ?? flexRank?.wins ?? 0,
          losses: soloRank?.losses ?? flexRank?.losses ?? 0,
          last_match_fetch: new Date().toISOString(),
          last_updated: new Date().toISOString(),
        }, { onConflict: 'puuid' });
        console.log(`[profile] Upserted player ${accountData.gameName}#${accountData.tagLine}`);
      } catch (e) {
        console.error('DB upsert failed:', e);
      }

      // Return fresh data from Riot
      return NextResponse.json({
        ...summonerResponse.data,
        gameName: accountData.gameName,
        tagLine: accountData.tagLine,
        puuid: accountData.puuid,
        profileIconId: summonerResponse.data.profileIconId,
      });
     } catch (error: any) {
       // Fall back to cached data if available (e.g. expired API key)
       if (cached) {
         console.warn('[profile] Riot fetch failed, falling back to cached data');
       } else {
         if (axios.isAxiosError(error)) {
           const status = error.response?.status;
           if (status === 404) return NextResponse.json({ error: 'Summoner not found' }, { status: 404 });
           if (status === 401) return NextResponse.json({ error: 'Invalid or expired API key' }, { status: 401 });
           if (status === 429) return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
           return NextResponse.json({ error: 'Failed to fetch from Riot API' }, { status: status || 500 });
         }
         console.error('Server error:', error);
         return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
       }
     }
  }

  // 4. Return cached data (fresh enough)
  if (cached) {
    return NextResponse.json({
      id: cached.summoner_id,
      accountId: cached.account_id,
      puuid: cached.puuid,
      name: cached.summoner_name,
      profileIconId: cached.profile_icon,
      revisionDate: cached.last_updated ? new Date(cached.last_updated).getTime() : 0,
      summonerLevel: cached.summoner_level,
      gameName: cached.summoner_name,
      tagLine: cached.tag_line,
      cached: true,
      stale: false,
    });
  }

  // 5. No cached data and no API key
  return NextResponse.json({ error: 'No cached data and no API key' }, { status: 503 });
}
