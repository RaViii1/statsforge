import 'dotenv/config';
import { createServiceClient } from '@/lib/supabase/service';
import { getChallengerLeague, getGrandmasterLeague, getMasterLeague } from '@/app/api/riot/league';
import { getMatchIdsByPuuid, getMatch } from '@/app/api/riot/match';
import { getSummonerByPuuid } from '@/app/api/riot/summoner';

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

const REGIONS = ['na1','euw1','kr', 'eun1'] as const;
const MAX_PER_PLAYER = 10;
const MAX_MATCHES = 2000;
const RATE_LIMIT_DELAY_MS = 1200; // ~50 req/min to stay under 100/2min

function monthFromTs(ts: number) {
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2,'0');
  return `${y}-${m}-01`;
}

function patchFromVersion(v: string) {
  const p = v.split('.');
  if (p.length < 2) return v;
  return `${p[0]}.${p[1]}`;
}

async function ensurePartition(supabase: any, table: string, month: string) {
  try {
    await supabase.rpc('lol_ensure_partition', { p_table: table, p_month: month });
  } catch {}
}

async function upsertPlayerRow(supabase: any, puuid: string, region: string) {
  try {
    await supabase.from('lol_players').upsert({puuid,region,last_updated:new Date().toISOString()},{onConflict:'puuid'});
  } catch {}
}

export async function ingest(maxMatches = MAX_MATCHES) {
  const supabase = createServiceClient();
  let total = 0;
  const seen = new Set<string>();
  const seedPuuids = new Set<string>();

  const existing = (await supabase.from('lol_players').select('puuid,region').limit(100)).data || [];
  for (const p of existing) seedPuuids.add(p.puuid);

  for (const puuid of seedPuuids) {
    if (total >= maxMatches) break;
    const region = existing.find((x:any)=>x.puuid===puuid)?.region || 'na1';
    try {
      const ids = await getMatchIdsByPuuid(region, puuid, 0, MAX_PER_PLAYER);
      await sleep(RATE_LIMIT_DELAY_MS);
      for (const mid of ids) {
        if (seen.has(mid)) continue;
        seen.add(mid);
        try {
          const m = await getMatch(region, mid);
          await sleep(RATE_LIMIT_DELAY_MS);
          const info: any = (m as any).info;
          const month = monthFromTs(info.gameCreation);
          await ensurePartition(supabase,'lol_matches', month);
          await ensurePartition(supabase,'lol_match_participants', month);
          await ensurePartition(supabase,'lol_player_match_history', month);

          await supabase.from('lol_matches').upsert({
            match_id: mid, region,
            game_creation: new Date(info.gameCreation).toISOString(),
            game_duration: info.gameDuration,
            game_version: info.gameVersion,
            queue_id: info.queueId,
            patch: patchFromVersion(info.gameVersion),
            month,
            teams: info.teams,
          },{onConflict:'match_id,month'});

          for (const par of info.participants||[]) {
            await upsertPlayerRow(supabase, par.puuid, region);
            const items = [par.item0,par.item1,par.item2,par.item3,par.item4,par.item5,par.item6].filter((x:any)=>x!==0);
            await supabase.from('lol_match_participants').upsert({
              match_id: mid, month, puuid: par.puuid, region,
              queue_id: info.queueId,
              champion_id: par.championId,
              champion_name: par.championName,
              team_id: par.teamId,
              team_position: par.teamPosition||null,
              win: par.win,
              items, runes: par.perks||{}, summoner1_id: par.summoner1Id, summoner2_id: par.summoner2Id,
              stats: par,
            },{onConflict:'match_id,puuid,month'});

            await supabase.from('lol_player_match_history').upsert({
              puuid: par.puuid, match_id: mid, month,
              game_creation: new Date(info.gameCreation).toISOString(),
              champion_id: par.championId, win: par.win,
              kda: par.deaths===0 ? (par.kills+par.assists) : Number(((par.kills+par.assists)/par.deaths).toFixed(2)),
              queue_id: info.queueId,
            },{onConflict:'puuid,match_id,month'});
          }
          total++; if(total>=maxMatches) break;
        } catch(e){ console.error('match err', e); }
      }
    } catch(e){ console.error('puuid err', e); }
  }
  return {matches:total};
}

if (require.main === module) {
  ingest().then(r=>console.log(r)).catch(e=>{console.error(e);process.exit(1);});
}
