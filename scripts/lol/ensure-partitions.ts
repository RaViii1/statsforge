import { createServiceClient } from '@/lib/supabase/service';

async function main(){
  const supabase=createServiceClient();
  const {data,error}=await supabase.rpc('lol_ensure_partitions_ahead',{months_ahead:6});
  if(error) throw error;
  console.log('Partitions ensured');
}

main().catch(e=>{console.error(e);process.exit(1);});
