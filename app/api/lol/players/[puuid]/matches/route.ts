// app/api/lol/players/[puuid]/matches/route.ts
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: Request, { params }: { params: Promise<{ puuid: string }> }) {
  const { puuid } = await params;
  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get('limit') ?? 20), 100);
  const cursor = searchParams.get('cursor');

  let q = supabase
    .from('lol_player_match_history')
    .select('*')
    .eq('puuid', puuid)
    .order('game_creation', { ascending: false })
    .limit(limit);
  if (cursor) q = q.lt('game_creation', cursor);

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data, nextCursor: data?.length ? data[data.length - 1].game_creation : null });
}
