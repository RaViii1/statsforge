import { NextResponse } from 'next/server';
import axios from 'axios';
import { createServiceClient } from '@/lib/supabase/service';
import { fetchAndIngestForPuuid } from '@/lib/lol/ingest/fetch-matches';

const PLATFORM_TO_REGION: Record<string, string> = {
  'na1': 'americas',
  'br1': 'americas',
  'la1': 'americas',
  'la2': 'americas',
  'euw1': 'europe',
  'eun1': 'europe',
  'tr1': 'europe',
  'ru': 'europe',
  'kr': 'asia',
  'jp1': 'asia',
  'oc1': 'sea',
};

const STALE_HOURS = 24;

async function fetchFromRiotAPI(server: string, puuid: string, count: number, start: number) {
  const API_KEY = process.env.RIOT_API_KEY as string;
  if (!API_KEY) return null;
  
  const region = PLATFORM_TO_REGION[server.toLowerCase()] || 'americas';
  const regionalHost = `${region}.api.riotgames.com`;
  
  try {
    const matchListResponse = await axios.get(
      `https://${regionalHost}/lol/match/v5/matches/by-puuid/${puuid}/ids`,
      {
        headers: { 'X-Riot-Token': API_KEY },
        params: { count, start },
      }
    );
    const matchIds: string[] = matchListResponse.data;
    
    const matchDetailsPromises = matchIds.map(async (matchId) => {
      try {
        const matchResponse = await axios.get(
          `https://${regionalHost}/lol/match/v5/matches/${matchId}`,
          { headers: { 'X-Riot-Token': API_KEY } }
        );
        return matchResponse.data;
      } catch (error) {
        console.error(`Failed to fetch match ${matchId}:`, error);
        return null;
      }
    });
    
    const matchDetails = await Promise.all(matchDetailsPromises);
    return matchDetails.filter((match) => match !== null);
  } catch (error) {
    console.error('Riot API fetch failed:', error);
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ server: string; puuid: string }> }
) {
  const { server, puuid } = await context.params;
  const { searchParams } = new URL(request.url);
  const count = parseInt(searchParams.get('count') || '10', 10);
  const start = parseInt(searchParams.get('start') || '0', 10);

  const API_KEY = process.env.RIOT_API_KEY as string;
  const supabase = createServiceClient();

  // 1. Check if player exists and last_match_fetch staleness
  let shouldFetch = false;
  try {
    const { data: player } = await supabase
      .from('lol_players')
      .select('last_match_fetch')
      .eq('puuid', puuid)
      .maybeSingle();
    
    if (!player) {
      shouldFetch = true; // Player not in DB at all
    } else if (!player.last_match_fetch) {
      shouldFetch = true; // Never fetched
    } else {
      const lastFetch = new Date(player.last_match_fetch).getTime();
      const hoursSinceFetch = (Date.now() - lastFetch) / (1000 * 60 * 60);
      shouldFetch = hoursSinceFetch >= STALE_HOURS;
    }
  } catch (e) {
    console.error('Staleness check failed:', e);
    shouldFetch = true;
  }

  // 2. If stale/missing, fetch from Riot API and ingest
  if (shouldFetch && API_KEY) {
    try {
      console.log(`[matches] Fetching & ingesting for ${puuid} (stale: ${shouldFetch})`);
      await fetchAndIngestForPuuid(server, puuid, count, start);
      
      // Update last_match_fetch
      await supabase
        .from('lol_players')
        .update({ last_match_fetch: new Date().toISOString() })
        .eq('puuid', puuid);
    } catch (e) {
      console.error('[matches] Ingest failed:', e);
    }
  }

  // 3. Read from DB (partitioned tables)
  let dbMatches: any[] = [];
  let totalMatches = 0;
  try {
    const { data: history } = await supabase
      .from('lol_player_match_history')
      .select('match_id, game_creation')
      .eq('puuid', puuid)
      .order('game_creation', { ascending: false })
      .range(start, start + count - 1);
    
    if (history && history.length > 0) {
      const matchIds = history.map(h => h.match_id);
      
      const { data: matches } = await supabase
        .from('lol_matches')
        .select('*')
        .in('match_id', matchIds);
      
      if (matches && matches.length > 0) {
        for (const match of matches) {
          const { data: participants } = await supabase
            .from('lol_match_participants')
            .select('*')
            .eq('match_id', match.match_id);
          
          // Transform: extract from stats jsonb (single source of truth)
          // DB has explicit columns for: match_id, month, puuid, region, queue_id, champion_id, team_id, team_position, win, items, runes, summoner1_id, summoner2_id, stats
          // All other fields are in stats jsonb
          const transformedParticipants = (participants || []).map(p => {
            // stats is already an object (not a string)
            const s = p.stats || {};
            
            // Parse runes jsonb
            let runes = p.runes;
            if (typeof runes === 'string') {
              try { runes = JSON.parse(runes); } catch { runes = {}; }
            }
            runes = runes || {};
            
            // items array from DB (stored as number array)
            const itemsArray = (p.items || []).map((x: any) => Number(x)).filter((x: any) => x !== 0);
            
            return {
              puuid: p.puuid,
              championId: p.champion_id,
              championName: s.championName || '',
              teamId: p.team_id,
              teamPosition: p.team_position || s.teamPosition || s.individualPosition || '',
              win: p.win ?? s.win ?? false,
              kills: s.kills ?? 0,
              deaths: s.deaths ?? 0,
              assists: s.assists ?? 0,
              totalDamageDealt: s.totalDamageDealt ?? 0,
              totalDamageDealtToChampions: s.totalDamageDealtToChampions ?? 0,
              totalDamageTaken: s.totalDamageTaken ?? 0,
              damageTaken: s.totalDamageTaken ?? 0,
              goldEarned: s.goldEarned ?? 0,
              goldSpent: s.goldSpent ?? 0,
              totalMinionsKilled: s.totalMinionsKilled ?? 0,
              neutralMinionsKilled: s.neutralMinionsKilled ?? 0,
              visionScore: s.visionScore ?? 0,
              firstBloodKill: s.firstBloodKill ?? false,
              doubleKills: s.doubleKills ?? 0,
              tripleKills: s.tripleKills ?? 0,
              quadraKills: s.quadraKills ?? 0,
              pentaKills: s.pentaKills ?? 0,
              item0: s.item0 ?? 0,
              item1: s.item1 ?? 0,
              item2: s.item2 ?? 0,
              item3: s.item3 ?? 0,
              item4: s.item4 ?? 0,
              item5: s.item5 ?? 0,
              item6: s.item6 ?? 0,
              items: itemsArray.length > 0 ? itemsArray : [s.item0, s.item1, s.item2, s.item3, s.item4, s.item5, s.item6].filter((x: any) => Number(x) !== 0),
              perks: runes,
              summoner1Id: s.summoner1Id ?? 0,
              summoner2Id: s.summoner2Id ?? 0,
              champLevel: s.champLevel ?? 0,
              riotIdGameName: s.riotIdGameName,
              riotIdTagline: s.riotIdTagline,
              summonerLevel: s.summonerLevel,
              profileIcon: s.profileIcon,
            };
          });
          
          match.metadata = {
            matchId: match.match_id,
            dataVersion: match.game_version,
          };
          match.info = {
            participants: transformedParticipants,
            gameCreation: new Date(match.game_creation).getTime(),
            gameDuration: match.game_duration,
            gameVersion: match.game_version,
            queueId: match.queue_id,
            gameMode: match.game_mode,
          };
        }
        dbMatches = matches;
      }
    }
    
    const { count: totalCount } = await supabase
      .from('lol_player_match_history')
      .select('*', { count: 'exact', head: true })
      .eq('puuid', puuid);
    totalMatches = totalCount || 0;
  } catch (e) {
    console.error('DB match fetch failed:', e);
  }

  // 4. If DB has data, return it
  if (dbMatches.length > 0) {
    return NextResponse.json({
      matches: dbMatches,
      totalMatches,
      fromDb: true,
    });
  }

  // 5. DB empty - fallback to Riot API directly (for new players not in lol_players)
  if (API_KEY) {
    console.log(`[matches] No DB matches for ${puuid}, fetching from Riot API...`);
    const riotMatches = await fetchFromRiotAPI(server, puuid, count, start);
    if (riotMatches && riotMatches.length > 0) {
      return NextResponse.json({
        matches: riotMatches,
        totalMatches: riotMatches.length,
        fromDb: false,
      });
    }
  }

  // 6. Return empty
  return NextResponse.json({
    matches: [],
    totalMatches: 0,
    fromDb: true,
  });
}