import { createServiceClient } from '@/lib/supabase/service';
import { getSummonerByPuuid } from '@/app/api/riot/summoner';
import { getAccountByPuuid } from '@/app/api/riot/account';

export function monthFromTs(ts: number) {
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth()+1).padStart(2,'0');
  return `${y}-${m}-01`;
}

export function patchFromVersion(v: string) {
  const p = v.split('.');
  if (p.length<2) return v;
  return `${p[0]}.${p[1]}`;
}

export async function ensurePartitions(supabase: any, months: string[]) {
  const uniq = Array.from(new Set(months));
  console.log(`[ingest] ensurePartitions months=${JSON.stringify(uniq)}`);
  for (const m of uniq) {
    const monthDate = new Date(m + 'T00:00:00Z');
    for (const table of ['lol_matches','lol_match_participants','lol_player_match_history']) {
      try {
        const res = await supabase.rpc('lol_ensure_partition',{p_table:table,p_month:monthDate});
        if (res.error) {
          console.warn(`[ingest] partition ${table} ${m} could not be auto-created (${res.error.message}). Create it manually in Supabase SQL editor: CREATE TABLE ${table}_${m.replace('-','_')} PARTITION OF ${table} FOR VALUES FROM ('${m}') TO ('${new Date(new Date(m).setMonth(new Date(m).getMonth()+1)).toISOString().slice(0,10)}');`);
        } else {
          console.log(`[ingest] partition ${table} ${m} created_ok=true`);
        }
      } catch (e) {
        console.error(`[ingest] partition ${table} ${m} EXCEPTION:`, String((e as Error)?.message ?? e));
      }
    }
  }
}

export async function persistMatch(region: string, match: any) {
  const supabase = createServiceClient();
  const info = match.info;
  const mid = match.metadata?.matchId || match.matchId;
  if (!mid || !info) {
    console.error('[ingest] persistMatch: missing matchId or info', JSON.stringify(match).slice(0,200));
    return {ok:false};
  }
  const month = monthFromTs(info.gameCreation);
  console.log(`[ingest] persistMatch start match_id=${mid} month=${month} region=${region} participants=${info.participants?.length ?? 0}`);
  await ensurePartitions(supabase,[month]);

  const mRes = await supabase.from('lol_matches').upsert({
    match_id: mid, region,
    game_creation: new Date(info.gameCreation).toISOString(),
    game_duration: info.gameDuration,
    game_version: info.gameVersion,
    queue_id: info.queueId,
    patch: patchFromVersion(info.gameVersion),
    month,
    teams: info.teams,
  },{onConflict:'match_id,month'});
  console.log(`[ingest] lol_matches upsert match_id=${mid} error=${mRes.error?.message ?? 'none'} count=${mRes.count ?? 0}`);

  for (const par of info.participants||[]) {
    let summ: any = null;
    let acct: any = null;
    try {
      summ = await getSummonerByPuuid(region, par.puuid);
    } catch (e) {
      console.error(`[ingest] getSummonerByPuuid puuid=${par.puuid} EXCEPTION:`, String((e as Error)?.message ?? e));
    }
    try {
      acct = await getAccountByPuuid(region, par.puuid);
    } catch (e) {
      console.error(`[ingest] getAccountByPuuid puuid=${par.puuid} EXCEPTION:`, String((e as Error)?.message ?? e));
    }

    try {
      const plRes = await supabase.from('lol_players').upsert({
        puuid: par.puuid,
        region,
        summoner_name: acct?.gameName ?? null,
        tag_line: acct?.tagLine ?? null,
        account_id: summ?.accountId ?? null,
        summoner_id: summ?.id ?? null,
        profile_icon: summ?.profileIconId ?? null,
        summoner_level: summ?.summonerLevel ?? null,
        last_updated: new Date().toISOString(),
      },{onConflict:'puuid'});
      console.log(`[ingest] lol_players upsert puuid=${par.puuid} name=${acct?.gameName ?? 'null'} tag=${acct?.tagLine ?? 'null'} error=${plRes.error?.message ?? 'none'} count=${plRes.count ?? 0}`);
    } catch (e) {
      console.error(`[ingest] lol_players puuid=${par.puuid} EXCEPTION:`, String((e as Error)?.message ?? e));
    }

    const items = [par.item0,par.item1,par.item2,par.item3,par.item4,par.item5,par.item6].filter((x:any)=>x!==0);
    const pRes = await supabase.from('lol_match_participants').upsert({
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
    console.log(`[ingest] lol_match_participants upsert match_id=${mid} puuid=${par.puuid} error=${pRes.error?.message ?? 'none'} count=${pRes.count ?? 0}`);

    const hRes = await supabase.from('lol_player_match_history').upsert({
      puuid: par.puuid, match_id: mid, month,
      game_creation: new Date(info.gameCreation).toISOString(),
      champion_id: par.championId, win: par.win,
      kda: par.deaths===0 ? (par.kills+par.assists): Number(((par.kills+par.assists)/par.deaths).toFixed(2)),
      queue_id: info.queueId,
    },{onConflict:'puuid,match_id,month'});
    console.log(`[ingest] lol_player_match_history upsert puuid=${par.puuid} match_id=${mid} error=${hRes.error?.message ?? 'none'} count=${hRes.count ?? 0}`);
  }

  console.log(`[ingest] persistMatch done match_id=${mid}`);
  return {ok:true, mid, month};
}
