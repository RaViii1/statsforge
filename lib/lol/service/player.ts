import { createServiceClient } from '@/lib/supabase/service';
import { getAccountByRiotId } from '@/app/api/riot/account';
import { getSummonerByPuuid } from '@/app/api/riot/summoner';
import { PLATFORM_TO_REGION } from '@/lib/utils';

export async function getOrCreatePlayer(server: string, username: string, tagline: string) {
  const supabase = createServiceClient();
  const region = PLATFORM_TO_REGION[server.toLowerCase()] || server.toLowerCase();
  const regional = region; // for account
  const account = await getAccountByRiotId(regional, username, tagline);
  const summ = await getSummonerByPuuid(server, account.puuid);
  const { data, error } = await supabase.from('lol_players').upsert({
    puuid: account.puuid,
    summoner_name: account.gameName || username,
    tag_line: account.tagLine || tagline,
    region: server.toLowerCase(),
    account_id: summ.accountId,
    summoner_id: summ.id,
    profile_icon: summ.profileIconId,
    summoner_level: summ.summonerLevel,
    last_updated: new Date().toISOString(),
  },{onConflict:'puuid'}).select().single();
  if (error) throw error;
  return { ...data, gameName: account.gameName, tagLine: account.tagLine };
}
