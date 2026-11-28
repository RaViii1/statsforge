import { createServiceClient } from '@/lib/supabase/service';

export async function getOrFetchAccount(regionOrServer: string, gameName: string, tagLine: string, platform: string) {
  const supabase = createServiceClient();
  // Try to find existing player by name/tag? we store puuid; also can look up via account API first
  const { getAccountByRiotId } = await import('@/app/api/riot/account');
  const account = await getAccountByRiotId(regionOrServer, gameName, tagLine);
  await supabase.from('lol_players').upsert({
    puuid: account.puuid,
    summoner_name: account.gameName,
    tag_line: account.tagLine,
    region: platform.toLowerCase(),
    last_updated: new Date().toISOString(),
  },{onConflict:'puuid'});
  return account;
}
