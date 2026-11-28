import { createServiceClient } from '@/lib/supabase/service';

const ROLES = ['TOP','JUNGLE','MIDDLE','ADC','SUPPORT'] as const;
type Role = typeof ROLES[number];

function normalizeRole(pos?: string | null): Role | null {
  if (!pos) return null;
  const p = pos.toUpperCase();
  if (p === 'TOP') return 'TOP';
  if (p === 'JUNGLE') return 'JUNGLE';
  if (p === 'MID' || p === 'MIDDLE') return 'MIDDLE';
  if (p === 'BOT' || p === 'ADC' || p === 'BOTTOM') return 'ADC';
  if (p === 'SUP' || p === 'SUPPORT' || p === 'UTILITY') return 'SUPPORT';
  return null;
}

function tierBucket(tier?: string | null, rank?: string | null): string {
  if (!tier) return 'ALL';
  const t = tier.toUpperCase();
  if (t === 'CHALLENGER' || t === 'GRANDMASTER' || t === 'MASTER') return 'MASTER+';
  if (t === 'DIAMOND' || t === 'EMERALD') return 'PLAT-DIAMOND';
  if (t === 'PLATINUM') return 'PLAT-DIAMOND';
  if (t === 'GOLD' || t === 'SILVER') return 'SILVER-GOLD';
  if (t === 'BRONZE' || t === 'IRON') return 'IRON-BRONZE';
  return 'ALL';
}

function patchFromVersion(v: string): string {
  const parts = v.split('.');
  if (parts.length < 2) return v;
  return parts[0] + '.' + parts[1];
}

export async function aggregateAll() {
  const supabase = createServiceClient();
  // Aggregate champion stats from participants (use last 6 months hot window by default; full if small)
  const { data: parts, error } = await supabase
    .from('lol_match_participants')
    .select('champion_id, win, kills, deaths, assists, cs, cs_per_min, vision_score, total_damage_to_champions, gold_earned, month, queue_id, team_position')
    // limit not set - aggregate full hot data; partition pruning via month filters if added
    .limit(10_000_000); // large but single pass; better to chunk by month later

  if (error) throw error;
  if (!parts || parts.length === 0) return { championStats: 0 };

  // Build aggregates
  const key = (c:number,p:string,q:number,t:string,r:string)=>`${c}|${p}|${q}|${t}|${r}`;
  const agg = new Map<string, any>();

  for (const p of parts as any[]) {
    const role = normalizeRole(p.team_position);
    if (!role) continue;
    const patch = '14.1';
    const tier = 'ALL'; // TODO: enrich with player tier at game time if stored; default ALL
    const q = p.queue_id ?? 420;
    const k = key(p.champion_id, patch, q, tier, role);
    const a = agg.get(k) ?? {
      champion_id: p.champion_id, patch, queue_id: q, tier, role,
      games:0, wins:0, kills:0,deaths:0,assists:0, csmin:0, goldmin:0, vision:0, dmg:0,
    };
    a.games++;
    if (p.win) a.wins++;
    a.kills += p.kills; a.deaths += p.deaths; a.assists += p.assists;
    a.csmin += Number(p.cs_per_min||0);
    a.goldmin += Math.round((p.gold_earned||0)/30);
    a.vision += p.vision_score||0;
    a.dmg += p.total_damage_to_champions||0;
    agg.set(k, a);
  }

  // Count total games per role for pick rate
  const totalGamesByRole = new Map<string, number>();
  for (const a of agg.values()) {
    const prev = totalGamesByRole.get(a.role) ?? 0;
    totalGamesByRole.set(a.role, prev + a.games);
  }

  // Fetch matches for ban data
  const { data: matches } = await supabase
    .from('lol_matches')
    .select('teams')
    .limit(10_000_000);
  const banCounts = new Map<number, number>();
  let totalMatches = 0;
  for (const m of (matches || []) as any[]) {
    totalMatches++;
    for (const team of (m.teams || [])) {
      for (const ban of (team.bans || [])) {
        if (ban.championId && ban.championId > 0) {
          banCounts.set(ban.championId, (banCounts.get(ban.championId) ?? 0) + 1);
        }
      }
    }
  }

  const rows = Array.from(agg.values()).map((a:any)=>{
    const totalRoleGames = totalGamesByRole.get(a.role) ?? 1;
    const pickRate = Number(((a.games / totalRoleGames) * 100).toFixed(2));
    const bans = banCounts.get(a.champion_id) ?? 0;
    const banRate = totalMatches > 0 ? Number(((bans / totalMatches) * 100).toFixed(2)) : 0;
    return {
      champion_id: a.champion_id,
      patch: a.patch,
      queue_id: a.queue_id,
      tier: a.tier,
      role: a.role,
      games: a.games,
      wins: a.wins,
      avg_kills: Number((a.kills/a.games).toFixed(2)),
      avg_deaths: Number((a.deaths/a.games).toFixed(2)),
      avg_assists: Number((a.assists/a.games).toFixed(2)),
      avg_kda: Number(((a.kills+a.assists)/Math.max(1,a.deaths)).toFixed(2)),
      avg_cs_per_min: Number((a.csmin/a.games).toFixed(1)),
      avg_gold_per_min: Number((a.goldmin/a.games).toFixed(1)),
      avg_vision_score: Number((a.vision/a.games).toFixed(1)),
      avg_damage: Number((a.dmg/a.games).toFixed(1)),
      pick_rate: pickRate,
      ban_rate: banRate,
    };
  });

  // Upsert
  const chunk=1000;
  for (let i=0;i<rows.length;i+=chunk){
    const { error:e } = await supabase.from('lol_champion_stats').upsert(rows.slice(i,i+chunk), { onConflict: 'champion_id,patch,queue_id,tier,role' });
    if (e) throw e;
  }
  return { championStats: rows.length };
}
