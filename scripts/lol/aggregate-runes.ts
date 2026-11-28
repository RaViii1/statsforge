import 'dotenv/config';
import { createServiceClient } from '@/lib/supabase/service';

export async function aggregateRunes() {
  const supabase = createServiceClient();
  const { data: parts, error } = await supabase
    .from('lol_match_participants')
    .select('champion_id, team_position, queue_id, runes')
    .limit(10_000_000);

  if (error) throw error;
  if (!parts || parts.length === 0) return { runes: 0 };

  function normalizeRole(pos?: string | null): string | null {
    if (!pos) return null;
    const p = pos.toUpperCase();
    if (p === 'TOP') return 'TOP';
    if (p === 'JUNGLE') return 'JUNGLE';
    if (p === 'MID' || p === 'MIDDLE') return 'MIDDLE';
    if (p === 'BOT' || p === 'ADC' || p === 'BOTTOM') return 'ADC';
    if (p === 'SUP' || p === 'SUPPORT' || p === 'UTILITY') return 'SUPPORT';
    return null;
  }

  // Aggregate rune selections per champion/role
  const agg = new Map<string, {
    champion_id: number;
    role: string;
    queue_id: number;
    patch: string;
    primaryTrees: Map<number, number>;
    keystones: Map<number, number>;
    primarySelections: Map<string, Map<number, number>>;
    secondaryTrees: Map<number, number>;
    secondarySelections: Map<string, Map<number, number>>;
    statShards: Map<string, Map<number, number>>;
    summonerSpells: Map<number, number>;
    games: number;
  }>();

  for (const p of parts as any[]) {
    const role = normalizeRole(p.team_position);
    if (!role) continue;
    const runes = p.runes;
    if (!runes || !runes.styles) continue;

    const championId = p.champion_id;
    const queueId = p.queue_id ?? 420;
    const patch = '14.1';
    const key = `${championId}|${role}|${queueId}`;
    if (!agg.has(key)) {
      agg.set(key, {
        champion_id: championId,
        role,
        queue_id: queueId,
        patch,
        primaryTrees: new Map(),
        keystones: new Map(),
        primarySelections: new Map(),
        secondaryTrees: new Map(),
        secondarySelections: new Map(),
        statShards: new Map(),
        summonerSpells: new Map(),
        games: 0,
      });
    }
    const a = agg.get(key)!;
    a.games++;

    const primaryStyle = runes.styles[0];
    const secondaryStyle = runes.styles[1];

    if (primaryStyle) {
      const treeId = primaryStyle.style;
      a.primaryTrees.set(treeId, (a.primaryTrees.get(treeId) ?? 0) + 1);

      const keystoneId = primaryStyle.selections?.[0]?.perk;
      if (keystoneId) {
        a.keystones.set(keystoneId, (a.keystones.get(keystoneId) ?? 0) + 1);
      }

      for (let i = 1; i < (primaryStyle.selections?.length ?? 0); i++) {
        const perkId = primaryStyle.selections[i].perk;
        if (!a.primarySelections.has(String(i))) {
          a.primarySelections.set(String(i), new Map());
        }
        const m = a.primarySelections.get(String(i))!;
        m.set(perkId, (m.get(perkId) ?? 0) + 1);
      }
    }

    if (secondaryStyle) {
      const treeId = secondaryStyle.style;
      a.secondaryTrees.set(treeId, (a.secondaryTrees.get(treeId) ?? 0) + 1);

      for (let i = 0; i < (secondaryStyle.selections?.length ?? 0); i++) {
        const perkId = secondaryStyle.selections[i].perk;
        if (!a.secondarySelections.has(String(i))) {
          a.secondarySelections.set(String(i), new Map());
        }
        const m = a.secondarySelections.get(String(i))!;
        m.set(perkId, (m.get(perkId) ?? 0) + 1);
      }
    }

    if (runes.statPerks) {
      for (const [rowKey, shardId] of Object.entries(runes.statPerks)) {
        if (typeof shardId === 'number') {
          if (!a.statShards.has(rowKey)) {
            a.statShards.set(rowKey, new Map());
          }
          const m = a.statShards.get(rowKey)!;
          m.set(shardId, (m.get(shardId) ?? 0) + 1);
        }
      }
    }

    // Collect summoner spells
    for (const sid of [p.summoner1_id, p.summoner2_id]) {
      if (typeof sid === 'number' && sid > 0) {
        a.summonerSpells.set(sid, (a.summonerSpells.get(sid) ?? 0) + 1);
      }
    }
  }

  // Build rows
  const rows = Array.from(agg.values()).map((a) => {
    const topPrimaryTree = [...a.primaryTrees.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 8000;
    const topKeystone = [...a.keystones.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0;
    const topSecondaryTree = [...a.secondaryTrees.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 8100;

    const primarySelections: Record<string, number> = {};
    for (const [row, m] of a.primarySelections.entries()) {
      primarySelections[row] = [...m.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0;
    }

    const secondarySelections: Record<string, number> = {};
    for (const [row, m] of a.secondarySelections.entries()) {
      secondarySelections[row] = [...m.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0;
    }

    const rowKeyToIndex: Record<string, number> = { offense: 0, flex: 1, defense: 2 };
    const topStatShards: number[] = [0, 0, 0];
    for (const [rowKey, m] of a.statShards.entries()) {
      const idx = rowKeyToIndex[rowKey];
      if (idx === undefined) continue;
      topStatShards[idx] = [...m.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0;
    }

    const topSummonerSpells = [...a.summonerSpells.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, 2)
      .map((x) => x[0]);

    return {
      champion_id: a.champion_id,
      role: a.role,
      patch: a.patch,
      queue_id: a.queue_id,
      tier: 'ALL',
      primary_tree: topPrimaryTree,
      keystone: topKeystone,
      primary_selections: primarySelections,
      secondary_tree: topSecondaryTree,
      secondary_selections: secondarySelections,
      stat_shards: topStatShards,
      summoner_spells: topSummonerSpells,
      games: a.games,
    };
  });

  // Upsert
  const chunk = 500;
  for (let i = 0; i < rows.length; i += chunk) {
    const { error: e } = await supabase.from('lol_champion_runes').upsert(rows.slice(i, i + chunk), {
      onConflict: 'champion_id,role,patch,queue_id,tier',
    });
    if (e) throw e;
  }
  return { runes: rows.length };
}

// Run if called directly
if (require.main === module) {
  aggregateRunes().then(r => console.log('Done', r)).catch(e => { console.error(e); process.exit(1); });
}