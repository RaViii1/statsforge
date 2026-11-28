'use client';
 
import Link from 'next/link';
import { ArrowLeft, Swords } from 'lucide-react';
import { useState } from 'react';
import ChampionLolImport from './ChampionLolForm';
import ChampionLolList from './ChampionLolList';
 
export default function AdminChampionsLolPage() {
  const [refreshKey, setRefreshKey] = useState(0);
 
  return (
    <div className="min-h-screen bg-[#0a0a0b] pb-24">
      <div className="border-b border-white/[0.06] bg-[#0d0d0f]/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-[1600px] mx-auto px-6 h-14 flex items-center gap-6">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-zinc-500 hover:text-orange-400 transition-colors text-[11px] font-semibold tracking-[0.12em] uppercase group"
          >
            <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
            Admin Panel
          </Link>
          <span className="text-white/10 text-lg font-thin">/</span>
          <span className="text-[11px] font-semibold tracking-[0.12em] uppercase text-orange-400">
            LoL Champions
          </span>
        </div>
      </div>
 
      <div className="max-w-[1600px] mx-auto px-6 pt-10 space-y-10">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
            <Swords className="w-5 h-5 text-orange-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              LoL Champion Management
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Add, seed and remove League of Legends champions
            </p>
          </div>
        </div>
 
        <div className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-8 items-start">
          <div className="xl:sticky top-20">
            <ChampionLolImport onSaved={() => setRefreshKey((k) => k + 1)} />
          </div>
          <div>
            <ChampionLolList refreshKey={refreshKey} />
          </div>
        </div>
      </div>
    </div>
  );
}
 