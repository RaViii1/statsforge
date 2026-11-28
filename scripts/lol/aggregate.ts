import 'dotenv/config';
import { aggregateAll } from '@/lib/lol/aggregation/aggregate';
import { aggregateMatchups } from '@/lib/lol/aggregation/matchup';
import { aggregateBuilds } from '@/lib/lol/aggregation/builds';
import { aggregateRunes } from './aggregate-runes';

async function main(){
  console.log('Aggregating champion stats...');
  const a=await aggregateAll();
  console.log('Aggregating matchups...');
  const m=await aggregateMatchups();
  console.log('Aggregating builds...');
  const b=await aggregateBuilds();
  console.log('Aggregating runes...');
  const r=await aggregateRunes();
  console.log('Done', a,m,b,r);
}
main().catch(e=>{console.error(e);process.exit(1);});
