import { NextResponse } from 'next/server';
import { getOrCreatePlayer } from '@/lib/lol/service/player';
import { fetchAndIngestForPuuid } from '@/lib/lol/ingest/fetch-matches';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ server: string; username: string; tagline: string }> }
) {
  const { server, username, tagline } = await params;
  const { searchParams } = new URL(req.url);
  const matches = Number(searchParams.get('matches')||50);
  console.log(`[api] GET /api/lol/profile/${server}/${username}/${tagline}/full matches=${matches}`);
  try {
    const player = await getOrCreatePlayer(server, username, tagline);
    console.log(`[api] profile/full player resolved puuid=${player.puuid}`);
    const ingest = await fetchAndIngestForPuuid(server, player.puuid, matches, 0);
    console.log(`[api] profile/full ingest done ingested=${ingest.ingested} skipped=${ingest.skipped} total=${ingest.total}`);
    return NextResponse.json({ player, ingest });
  } catch (e:any) {
    console.error(`[api] profile/full EXCEPTION:`, e.message);
    return NextResponse.json({error:e.message}, {status:500});
  }
}