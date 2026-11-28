import { NextResponse } from 'next/server';
import { aggregateAll } from '@/lib/lol/aggregation/aggregate';
import { aggregateMatchups } from '@/lib/lol/aggregation/matchup';
import { aggregateBuilds } from '@/lib/lol/aggregation/builds';

export async function POST() {
  try {
    const a = await aggregateAll();
    const m = await aggregateMatchups();
    const b = await aggregateBuilds();
    return NextResponse.json({ ok: true, ...a, ...m, ...b });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function GET() {
  try {
    const a = await aggregateAll();
    const m = await aggregateMatchups();
    const b = await aggregateBuilds();
    return NextResponse.json({ ok: true, ...a, ...m, ...b });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}