import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const patch = searchParams.get('patch') ?? '14.1';
  const queue = Number(searchParams.get('queue') ?? 420);
  const tier = searchParams.get('tier') ?? 'ALL';
  const role = searchParams.get('role') ?? 'MIDDLE';

  let queryPatch = patch;
  let { data, error } = await supabase
    .from('lol_champion_builds')
    .select('*')
    .eq('champion_id', Number(id))
    .eq('patch', queryPatch)
    .eq('queue_id', queue)
    .eq('tier', tier)
    .eq('role', role)
    .order('win_rate', { ascending: false })
    .limit(10);

  if (!error && (data || []).length === 0 && queryPatch !== '14.1') {
    queryPatch = '14.1';
    ({ data, error } = await supabase
      .from('lol_champion_builds')
      .select('*')
      .eq('champion_id', Number(id))
      .eq('patch', queryPatch)
      .eq('queue_id', queue)
      .eq('tier', tier)
      .eq('role', role)
      .order('win_rate', { ascending: false })
      .limit(10));
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { headers: { 'Cache-Control': 's-maxage=300, stale-while-revalidate=600' } });
}
