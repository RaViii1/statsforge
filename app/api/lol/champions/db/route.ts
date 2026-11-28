import { NextResponse } from 'next/server';
import axios from 'axios';
import { createServiceClient } from '@/lib/supabase/service';

export async function GET() {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from('lol_champions').select('*').order('name');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ champions: data ?? [] });
}

export async function POST() {
  try {
    const versions = (await axios.get('https://ddragon.leagueoflegends.com/api/versions.json')).data;
    const patch = versions[0];
    const supabase = createServiceClient();

    const { CHAMPION_ID_TO_NAME } = await import('@/lib/champion-data');
    const rows: any[] = [];
    for (const [id, name] of Object.entries(CHAMPION_ID_TO_NAME)) {
      const imageUrl = `https://ddragon.leagueoflegends.com/cdn/${patch}/img/champion/${name}.png`;
      let imagePath = `${id}.png`;
      try {
        const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer' });
        const buffer = Buffer.from(imgRes.data);
        await supabase.storage.from('lol_champion_icons').upload(imagePath, buffer, {
          contentType: 'image/png',
          upsert: true,
        });
      } catch (e) {
        console.error('icon upload failed', name, e);
      }
      rows.push({
        id: Number(id),
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
        image_url: imagePath,
      });
    }

    const { error } = await supabase.from('lol_champions').upsert(rows, { onConflict: 'id' });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ inserted: rows.length });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'failed' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  const supabase = createServiceClient();
  const { error } = await supabase.from('lol_champions').delete().eq('id', Number(id));
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await supabase.storage.from('lol_champion_icons').remove([`${id}.png`]);
  return NextResponse.json({ ok: true });
}

export async function PUT(req: Request) {
  const body = await req.json();
  const { id, name } = body;
  if (!id || !name) return NextResponse.json({ error: 'id and name required' }, { status: 400 });
  const supabase = createServiceClient();
  const imagePath = `${id}.png`;
  if (body.icon) {
    const base64 = body.icon.split(',')[1];
    const buffer = Buffer.from(base64, 'base64');
    await supabase.storage.from('lol_champion_icons').upload(imagePath, buffer, {
      contentType: 'image/png',
      upsert: true,
    });
  }
  const { error } = await supabase.from('lol_champions').upsert({
    id: Number(id),
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
    image_url: imagePath,
  }, { onConflict: 'id' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
