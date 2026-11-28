import { createServiceClient } from '@/lib/supabase/service';

function normalizeRole(pos?: string|null){
  if(!pos)return null;
  const p=pos.toUpperCase();
  if(p==='TOP')return'TOP'; if(p==='JUNGLE')return'JUNGLE'; if(p==='MID'||p==='MIDDLE')return'MIDDLE';
  if(p==='BOT'||p==='ADC'||p==='BOTTOM')return'ADC'; if(p==='SUP'||p==='SUPPORT')return'SUPPORT';
  return null;
}

function patchFromVersion(v:string){const x=v.split('.'); if(x.length<2)return v; return x[0]+'.'+x[1];}

export async function aggregateBuilds(){
  const supabase=createServiceClient();
  const {data:parts,error}=await supabase.from('lol_match_participants').select('match_id,month,champion_id,win,team_id,team_position,queue_id,runes,summoner1_id,summoner2_id,items').limit(10_000_000);
  if(error) throw error;
  if(!parts||parts.length===0)return{builds:0};

  // key by core build signature: first 6 items sorted? or common; also keystone
  const key=(c:number,p:string,q:number,t:string,r:string,items:number[],keystone:number)=>`${c}|${p}|${q}|${t}|${r}|${items.slice(0,6).join(',')}|${keystone}`;
  const agg=new Map<string,any>();
  for(const pr of parts as any[]){
    const role=normalizeRole(pr.team_position); if(!role) continue;
    const patch='14.1';
    const q=pr.queue_id||420; const tier='ALL';
    const items=(pr.items||[]).filter((x:any)=>x&&x!==0);
    // extract keystone from runes if present
    let keystone=0;
    let primaryTree=0;
    let secondaryTree=0;
    try{ if(pr.runes?.styles?.[0]?.style) primaryTree=pr.runes.styles[0].style; }catch(e){}
    try{ if(pr.runes?.styles?.[0]?.selections?.[0]?.perk) keystone=pr.runes.styles[0].selections[0].perk; }catch(e){}
    try{ if(pr.runes?.styles?.[1]?.style) secondaryTree=pr.runes.styles[1].style; }catch(e){}
    const k=key(pr.champion_id,patch,q,tier,role,items,keystone);
    const a=agg.get(k)??{champion_id:pr.champion_id,patch,q,queue_id:q,tier,role,item_build:items.slice(0,6),games:0,wins:0,keystone,primary_tree:primaryTree,secondary_tree:secondaryTree,summoner_spells:[pr.summoner1_id,pr.summoner2_id]};
    if(!a.primary_tree && primaryTree) a.primary_tree=primaryTree;
    if(!a.secondary_tree && secondaryTree) a.secondary_tree=secondaryTree;
    a.games++; if(pr.win) a.wins++; agg.set(k,a);
  }

  const rows=Array.from(agg.values()).map((x:any)=>({
    champion_id:x.champion_id, patch:x.patch, queue_id:x.queue_id, tier:x.tier, role:x.role,
    item_build:x.item_build, games:x.games, wins:x.wins, win_rate:x.games?Number(((x.wins/x.games)*100).toFixed(2)):0,
    keystone:x.keystone||0, primary_tree:x.primary_tree||0, secondary_tree:x.secondary_tree||0,
    summoner_spells:x.summoner_spells||[],
  }));
  const chunk=1000;
  for(let i=0;i<rows.length;i+=chunk){
    const {error:e}=await supabase.from('lol_champion_builds').upsert(rows.slice(i,i+chunk),{onConflict:'champion_id,patch,queue_id,tier,role,item_build,keystone'});
    if(e) throw e;
  }
  return {builds:rows.length};
}
