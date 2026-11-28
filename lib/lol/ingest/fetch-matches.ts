import { getMatch, getMatchIdsByPuuid } from '@/app/api/riot/match';
import { persistMatch } from './match-persist';
import { createServiceClient } from '@/lib/supabase/service';
export async function fetchAndIngestForPuuid(serverOrRegion: string, puuid: string, count = 20, start = 0) {
  const supabase = createServiceClient();
  const ids = await getMatchIdsByPuuid(serverOrRegion, puuid, start, count);

  // Check which matches already exist in DB
  const { data: existing } = await supabase
    .from('lol_matches')
    .select('match_id')
    .in('match_id', ids);
  const existingIds = new Set((existing || []).map((r: any) => r.match_id));

  let ingested = 0;
  let skipped = 0;
  for (const mid of ids) {
    if (existingIds.has(mid)) { skipped++; continue; }
    let retries = 0;
    while (retries < 3) {
      try {
        const m = await getMatch(serverOrRegion, mid);
        await persistMatch(serverOrRegion, m);
        ingested++;
        break;
      } catch (e: any) {
        if (e?.response?.status === 429) {
          console.log(`[ingest] 429 rate limited on ${mid}, waiting 90s...`);
          await new Promise((resolve) => setTimeout(resolve, 90000));
          retries++;
        } else {
          console.error('ingest match err', mid, e);
          break;
        }
      }
    }
  }
  return { ingested, skipped, total: ids.length };
}
