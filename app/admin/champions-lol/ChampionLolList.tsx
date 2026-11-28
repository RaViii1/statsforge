'use client';
 
import { Trash2, Edit2, Search, Swords } from 'lucide-react';
import { toast } from 'sonner';
import { useState, useEffect, useCallback } from 'react';
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll';
 
const ICON_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/lol_champion_icons`;
 
export default function ChampionLolList({ refreshKey }: { refreshKey: number }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [champions, setChampions] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
 
  const load = useCallback(async () => {
    const res = await fetch('/api/lol/champions/db');
    if (res.ok) {
      const d = await res.json();
      setChampions(d.champions ?? []);
    }
    setLoaded(true);
  }, []);
 
  useEffect(() => { load(); }, [load, refreshKey]);
 
  const handleDelete = async (id: number) => {
    if (!confirm('Delete this champion?')) return;
    const res = await fetch(`/api/lol/champions/db?id=${id}`, { method: 'DELETE' });
    if (res.ok) { toast.success('Champion deleted'); load(); }
    else toast.error('Delete failed');
  };
 
  const handleEdit = (champ: any) => {
    window.dispatchEvent(new CustomEvent('edit-lol-champion', { detail: champ }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
 
  const filtered = champions.filter((c) =>
    c.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );
 
  const { visibleItems, sentinelRef, isLoadingMore, hasMore, reset } = useInfiniteScroll(filtered);
 
  return (
    <div className="space-y-6">
      <style>{`
        @keyframes champ-in {
          from { opacity: 0; transform: translateY(12px) scale(0.98); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes champ-shine {
          from { transform: translateX(-120%) skewX(-20deg); }
          to   { transform: translateX(260%) skewX(-20deg); }
        }
      `}</style>
 
      {/* Search + count */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search champions..."
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); reset(); }}
            className="w-full bg-zinc-900/60 border border-white/5 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:bg-zinc-900/80 transition-all"
          />
        </div>
        <div className="shrink-0 bg-orange-500/10 border border-orange-500/20 rounded-xl px-3.5 py-2.5 text-sm font-bold text-orange-400 tabular-nums">
          {filtered.length}
          <span className="text-orange-400/60 font-medium ml-1.5 text-[10px] uppercase tracking-widest">champions</span>
        </div>
      </div>
 
      {!loaded ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[112px] rounded-2xl bg-white/[0.03] border border-white/5 animate-pulse" />
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {visibleItems.map((c, i) => (
              <ChampionCard key={c.id} champ={c} index={i} onDelete={handleDelete} onEdit={handleEdit} />
            ))}
          </div>
 
          {hasMore && (
            <div ref={sentinelRef} className="flex items-center justify-center py-4">
              {isLoadingMore && (
                <div className="w-5 h-5 border-2 border-zinc-700 border-t-orange-500 rounded-full animate-spin" />
              )}
            </div>
          )}
          {!hasMore && filtered.length > 8 && (
            <p className="text-center text-[10px] text-zinc-700 pt-2">All results loaded</p>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="relative mb-5">
            <div className="absolute inset-0 bg-orange-500/20 blur-2xl rounded-full" />
            <div className="relative w-16 h-16 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
              <Swords className="w-7 h-7 text-orange-400" />
            </div>
          </div>
          <p className="text-sm font-semibold text-zinc-300">No champions found</p>
          <p className="text-xs text-zinc-600 mt-1">Try a different search</p>
        </div>
      )}
    </div>
  );
}
 
function ChampionCard({
  champ,
  index,
  onDelete,
  onEdit,
}: {
  champ: any;
  index: number;
  onDelete: (id: number) => void;
  onEdit: (champ: any) => void;
}) {
  const [imgError, setImgError] = useState(false);
  const src = champ.image_url && !imgError ? `${ICON_BASE}/${champ.image_url}` : null;
 
  return (
    <div
      className="group relative overflow-hidden rounded-2xl bg-[#111112] border border-white/5 hover:border-orange-500/30 hover:-translate-y-1 hover:shadow-[0_12px_40px_-12px_rgba(249,115,22,0.35)] transition-all duration-300"
      style={{ animation: 'champ-in 0.5s cubic-bezier(0.22,1,0.36,1) both', animationDelay: `${Math.min(index, 12) * 40}ms` }}
    >
      {/* Ambient blurred art */}
      {src && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <img
            src={src}
            alt=""
            aria-hidden
            className="w-full h-full object-cover scale-[2] blur-2xl opacity-30 group-hover:opacity-50 group-hover:scale-[2.2] transition-all duration-700"
            style={{
              maskImage: 'radial-gradient(ellipse 90% 120% at 0% 50%, black 20%, transparent 75%)',
              WebkitMaskImage: 'radial-gradient(ellipse 90% 120% at 0% 50%, black 20%, transparent 75%)',
            }}
          />
        </div>
      )}
 
      {/* Colour wash + depth */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 70% 90% at 100% 0%, rgba(249,115,22,0.10) 0%, transparent 60%),
            linear-gradient(to right, transparent 0%, rgba(17,17,18,0.55) 55%, rgba(17,17,18,0.95) 100%)
          `,
        }}
      />
 
      {/* Top shine line */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-400/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
 
      {/* Sweep highlight on hover */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="absolute top-0 bottom-0 w-1/4 bg-gradient-to-r from-transparent via-white/[0.06] to-transparent opacity-0 group-hover:opacity-100"
          style={{ transform: 'translateX(-120%) skewX(-20deg)' }}
        >
          <div className="w-full h-full group-hover:[animation:champ-shine_0.9s_ease-out]" />
        </div>
      </div>
 
      {/* Content */}
      <div className="relative p-4 flex items-center gap-4">
        {/* Icon with glow */}
        <div className="relative shrink-0">
          {src && (
            <img
              src={src}
              alt=""
              aria-hidden
              className="absolute inset-0 w-full h-full rounded-xl blur-xl opacity-40 group-hover:opacity-80 scale-110 transition-opacity duration-500"
            />
          )}
          <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-zinc-900 ring-1 ring-white/10 group-hover:ring-orange-500/50 shadow-lg shadow-black/40 transition-all duration-300 flex items-center justify-center">
            {src ? (
              <img
                src={src}
                alt={champ.name}
                onError={() => setImgError(true)}
                className="w-full h-full object-cover scale-[1.08] group-hover:scale-[1.18] transition-transform duration-500"
              />
            ) : (
              <Swords className="w-6 h-6 text-zinc-700" />
            )}
          </div>
        </div>
 
        {/* Text */}
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-bold text-white leading-tight group-hover:text-orange-400 transition-colors">
            {champ.name}
          </h3>
          <span className="inline-flex items-center gap-1 text-[10px] bg-white/[0.04] text-zinc-400 border border-white/5 group-hover:bg-orange-500/10 group-hover:text-orange-400 group-hover:border-orange-500/20 px-2 py-0.5 rounded-full font-mono font-medium mt-2 transition-colors">
            #{champ.id}
          </span>
        </div>
 
        {/* Actions */}
        <div className="absolute top-3 right-3 flex gap-1.5 opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-300">
          <button
            onClick={() => onEdit(champ)}
            title="Edit"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-zinc-900/70 backdrop-blur-sm border border-white/5 text-zinc-500 hover:text-white hover:bg-white/10 hover:border-white/10 transition-all"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDelete(champ.id)}
            title="Delete"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-zinc-900/70 backdrop-blur-sm border border-white/5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 hover:border-red-500/20 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
 