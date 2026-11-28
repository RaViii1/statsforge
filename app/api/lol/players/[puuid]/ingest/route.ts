import { NextResponse } from 'next/server';
import { fetchAndIngestForPuuid } from '@/lib/lol/ingest/fetch-matches';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ puuid: string }> }
) {
  const { puuid } = await params;
  const body = await req.json().catch(()=>({}));
  const server = body.server || 'na1';
  const count = Number(body.count||20);
  const start = Number(body.start||0);
  console.log(`[api] POST /api/lol/players/${puuid}/ingest server=${server} count=${count} start=${start}`);
  try {
    const res = await fetchAndIngestForPuuid(server, puuid, count, start);
    console.log(`[api] POST /api/lol/players/${puuid}/ingest done ingested=${res.ingested} skipped=${res.skipped} total=${res.total}`);
    return NextResponse.json(res);
  } catch (e:any) {
    console.error(`[api] POST /api/lol/players/${puuid}/ingest EXCEPTION:`, e.message);
    return NextResponse.json({error:e.message}, {status:500});
  }
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ puuid: string }> }
) {
  const { puuid } = await params;
  const { searchParams } = new URL(req.url);
  const server = searchParams.get('server')||'na1';
  const count = Number(searchParams.get('count')||20);
  const start = Number(searchParams.get('start')||0);
  console.log(`[api] GET /api/lol/players/${puuid}/ingest server=${server} count=${count} start=${start}`);
  try {
    const res = await fetchAndIngestForPuuid(server, puuid, count, start);
    console.log(`[api] GET /api/lol/players/${puuid}/ingest done ingested=${res.ingested} skipped=${res.skipped} total=${res.total}`);
    return NextResponse.json(res);
  } catch (e:any) {
    console.error(`[api] GET /api/lol/players/${puuid}/ingest EXCEPTION:`, e.message);
    return NextResponse.json({error:e.message}, {status:500});
  }
}