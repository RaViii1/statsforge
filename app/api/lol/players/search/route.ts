import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q')?.trim() ?? '';
  if (q.length < 2) return NextResponse.json({ data: [] });

  const { data, error } = await supabase
    .from('lol_players')
    .select('puuid, summoner_name, tag_line, profile_icon, summoner_level')
    .ilike('summoner_name', `%${q}%`)
    .limit(10);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const normalized = (data ?? []).map((r: any) => ({
    puuid: r.puuid,
    name: r.summoner_name,
    tag: r.tag_line,
    profileIcon: r.profile_icon,
    summonerLevel: r.summoner_level,
  }));
  return NextResponse.json({ data: normalized });
}
