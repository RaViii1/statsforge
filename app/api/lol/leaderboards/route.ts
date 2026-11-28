import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const region = searchParams.get('region') ?? 'euw1';
  const tier = searchParams.get('tier') ?? 'CHALLENGER';
  const limit = Math.min(Number(searchParams.get('limit') ?? 50), 200);

  const { data, error } = await supabase
    .from('lol_players')
    .select('puuid,summoner_name,tag_line,tier,rank,lp,wins,losses')
    .eq('region', region)
    .eq('tier', tier)
    .order('lp', { ascending: false })
    .limit(limit);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { headers: { 'Cache-Control': 's-maxage=60, stale-while-revalidate=120' } });
}
