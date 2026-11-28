import { createServiceClient } from '@/lib/supabase/service';

function normalizeRole(pos?: string|null){
  if(!pos)return null;
  const p=pos.toUpperCase();
  if(p==='TOP')return'TOP'; if(p==='JUNGLE')return'JUNGLE'; if(p==='MID'||p==='MIDDLE')return'MIDDLE';
  if(p==='BOT'||p==='ADC'||p==='BOTTOM')return'ADC';   if(p==='SUP'||p==='SUPPORT'||p==='UTILITY')return'SUPPORT';
  return null;
}

function patchFromVersion(v:string){const x=v.split('.'); if(x.length<2)return v; return x[0]+'.'+x[1];}

export async function aggregateMatchups(){
  const supabase=createServiceClient();
  const {data:parts,error}=await supabase.from('lol_match_participants').select('match_id,month,champion_id,win,team_id,team_position,queue_id').limit(10_000_000);
  if(error) throw error;
  if(!parts||parts.length===0)return{matchups:0};

  // group by match
  const byMatch=new Map<string,any[]>();
  for(const pr of parts as any[]){
    const k=`${pr.match_id}|${pr.month}`;
    const arr=byMatch.get(k)??[]; arr.push(pr); byMatch.set(k,arr);
  }

  const key=(c:number,e:number,p:string,q:number,t:string,r:string)=>`${c}|${e}|${p}|${q}|${t}|${r}`;
  const agg=new Map<string,any>();
  for(const list of byMatch.values()){
    if(list.length<2) continue;
    // team sides
    const t1=list.filter(x=>x.team_id===100); const t2=list.filter(x=>x.team_id===200);
    if(t1.length===0||t2.length===0) continue;
    // build enemy sets per side? simple: for each champ on t1 vs each champ on t2
    const patch='14.1';
    const q=list[0].queue_id||420; const tier='ALL';
    for(const a of t1){
      const r=normalizeRole(a.team_position); if(!r) continue;
      for(const b of t2){
        const br=normalizeRole(b.team_position);
        if(br !== r) continue;
        const k=key(a.champion_id,b.champion_id,patch,q,tier,r);
        const m=agg.get(k)??{champion_id:a.champion_id,enemy_champion_id:b.champion_id,patch,q,queue_id:q,tier,role:r,games:0,wins:0};
        m.games++; if(a.win) m.wins++; agg.set(k,m);
        const k2=key(b.champion_id,a.champion_id,patch,q,tier,br);
        const m2=agg.get(k2)??{champion_id:b.champion_id,enemy_champion_id:a.champion_id,patch,q,queue_id:q,tier,role:br,games:0,wins:0};
        m2.games++; if(b.win) m2.wins++; agg.set(k2,m2);
      }
    }
  }

  const rows=Array.from(agg.values()).map((x:any)=>({
    champion_id:x.champion_id, enemy_champion_id:x.enemy_champion_id,
    patch:x.patch, queue_id:x.queue_id, tier:x.tier, role:x.role,
    games:x.games, wins:x.wins,
  }));
  const chunk=1000;
  for(let i=0;i<rows.length;i+=chunk){
    const {error:e}=await supabase.from('lol_champion_matchups').upsert(rows.slice(i,i+chunk),{onConflict:'champion_id,enemy_champion_id,patch,queue_id,tier,role'});
    if(e) throw e;
  }
  return {matchups:rows.length};
}
