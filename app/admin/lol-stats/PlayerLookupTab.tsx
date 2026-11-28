'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Loader2, User, Swords, ChevronLeft } from 'lucide-react';
import { getChampionImage, getQueueName } from '@/lib/lol/lolfunctions';
import { getChampionNameById } from '@/lib/champion-data';
import { motion, AnimatePresence } from 'framer-motion';

interface Player {
  puuid: string;
  name: string;
  tag: string;
  profileIcon: number | null;
  summonerLevel: number | null;
}

interface MatchRecord {
  puuid: string;
  match_id: string;
  game_creation: string;
  champion_id: number;
  win: boolean;
  kda: number | null;
  queue_id: number | null;
}

export default function PlayerLookupTab() {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Player[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchSuggestions = useCallback(async (q: string) => {
    if (q.length < 2) { setSuggestions([]); setShowSuggestions(false); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/lol/players/search?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      setSuggestions(json.data ?? []);
      setShowSuggestions(true);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(query), 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, fetchSuggestions]);

  const selectPlayer = async (player: Player) => {
    setSelectedPlayer(player);
    setQuery(`${player.name}#${player.tag}`);
    setShowSuggestions(false);
    setLoadingMatches(true);
    try {
      const res = await fetch(`/api/lol/players/${encodeURIComponent(player.puuid)}/matches?limit=50`);
      const json = await res.json();
      setMatches(json.data ?? []);
    } catch {
      setMatches([]);
    } finally {
      setLoadingMatches(false);
    }
  };

  const profileIconUrl = (iconId: number | null) =>
    iconId
      ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/profile-icons/${iconId}.jpg`
      : null;

  const winRate = matches.length > 0
    ? Math.round((matches.filter(m => m.win).length / matches.length) * 100)
    : null;

  return (
    <div className="space-y-8">
      {/* Search */}
      <div className="relative max-w-xl" ref={dropdownRef}>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600" />
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedPlayer(null); setMatches([]); }}
            placeholder="Search player..."
            className="w-full pl-9 pr-4 py-2.5 bg-zinc-900 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:bg-zinc-800 transition-colors"
          />
          {loading && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600 animate-spin" />}
        </div>

        <AnimatePresence>
          {showSuggestions && suggestions.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="absolute top-full left-0 right-0 mt-2 bg-zinc-900 border border-zinc-800 rounded-lg shadow-2xl z-20 overflow-hidden"
            >
              {suggestions.map((p) => (
                <button
                  key={p.puuid}
                  onClick={() => selectPlayer(p)}
                  className="w-full px-4 py-3 flex items-center gap-3 hover:bg-zinc-800/60 transition-colors text-left border-b border-zinc-800/50 last:border-b-0"
                >
                  {profileIconUrl(p.profileIcon) ? (
                    <img
                      src={profileIconUrl(p.profileIcon)!}
                      alt=""
                      className="w-9 h-9 rounded-lg object-cover border border-zinc-700"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4 text-orange-400" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-white text-sm font-bold truncate">{p.name}</span>
                      <span className="text-zinc-500 text-xs">#{p.tag}</span>
                    </div>
                    {p.summonerLevel && (
                      <span className="text-[10px] text-zinc-600 uppercase tracking-wider">Level {p.summonerLevel}</span>
                    )}
                  </div>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Selected player header */}
      <AnimatePresence mode="wait">
        {selectedPlayer && (
          <motion.div
            key={selectedPlayer.puuid}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="flex items-end justify-between gap-6 flex-wrap"
          >
            <div className="flex items-center gap-4">
              {profileIconUrl(selectedPlayer.profileIcon) ? (
                <img
                  src={profileIconUrl(selectedPlayer.profileIcon)!}
                  alt=""
                  className="w-16 h-16 rounded-xl object-cover border border-zinc-700"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
                  <User className="w-8 h-8 text-orange-400" />
                </div>
              )}
              <div>
                <p className="text-[10px] font-black text-orange-500 uppercase tracking-[0.3em] mb-1">
                  Player
                </p>
                <h2 className="font-bebas text-5xl leading-none text-white tracking-wide">
                  {selectedPlayer.name.toUpperCase()}
                  <span className="text-zinc-500 text-3xl ml-2">#{selectedPlayer.tag}</span>
                </h2>
                {selectedPlayer.summonerLevel && (
                  <p className="text-xs text-zinc-500 mt-1 uppercase tracking-wider">
                    Level {selectedPlayer.summonerLevel}
                  </p>
                )}
              </div>
            </div>

            {winRate !== null && (
              <div className="text-right">
                <motion.p
                  key={winRate}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="font-bebas text-5xl text-white tabular-nums leading-none"
                >
                  {winRate}%
                </motion.p>
                <p className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em]">
                  win rate
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Match list */}
      {loadingMatches ? (
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 rounded-full border-2 border-zinc-800 border-t-orange-500 animate-spin" />
        </div>
      ) : matches.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between py-2 border-b border-zinc-900">
            <p className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em]">
              <span className="text-white tabular-nums">{matches.length}</span> matches
            </p>
          </div>

          <div className="space-y-2">
            {matches.map((m, index) => (
              <motion.div
                key={m.match_id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: index * 0.03 }}
                className="group relative bg-zinc-900/40 backdrop-blur-sm border border-zinc-800/60 rounded-xl overflow-hidden hover:border-orange-500/30 transition-all duration-300"
              >
                {/* Left accent line on hover */}
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-transparent via-orange-500/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

                {/* Background champion splash */}
                <div className="absolute inset-0 pointer-events-none bg-[#0c0c0e]">
                  <img
                    src={getChampionImage(String(m.champion_id))}
                    alt=""
                    className="absolute right-0 top-0 h-full w-[35%] object-cover object-top opacity-[0.08]"
                    style={{
                      maskImage: "linear-gradient(to left, rgba(0,0,0,1) 0%, rgba(0,0,0,0.5) 50%, rgba(0,0,0,0) 100%)",
                      WebkitMaskImage: "linear-gradient(to left, rgba(0,0,0,1) 0%, rgba(0,0,0,0.5) 50%, rgba(0,0,0,0) 100%)",
                    }}
                  />
                </div>

                <div className="relative z-10 p-4 pl-5 flex items-center gap-5">
                  {/* Champion */}
                  <div className="flex items-center gap-4 min-w-[200px]">
                    <div className="w-12 h-12 rounded-full border-2 border-zinc-700 overflow-hidden bg-zinc-900/80 shrink-0">
                      <img
                        src={getChampionImage(String(m.champion_id))}
                        alt={getChampionNameById(m.champion_id)}
                        className="w-full h-full object-cover"
                        onError={(e) => { (e.target as HTMLImageElement).src = '/images/nochampionimage.jpg'; }}
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-white font-bold truncate text-sm">{getChampionNameById(m.champion_id)}</h3>
                      <p className="text-[10px] text-zinc-500 uppercase tracking-widest truncate">
                        {new Date(m.game_creation).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {/* Result badge */}
                  <div className="shrink-0">
                    {m.win ? (
                      <span className="px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded text-[10px] font-black uppercase tracking-widest text-emerald-400">
                        Win
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 bg-red-500/10 border border-red-500/20 rounded text-[10px] font-black uppercase tracking-widest text-red-400">
                        Loss
                      </span>
                    )}
                  </div>

                  {/* Stats */}
                  <div className="flex-1 flex items-center justify-end gap-8 overflow-x-auto">
                    <div className="text-center min-w-[56px]">
                      <p className="text-[9px] font-black text-zinc-600 uppercase tracking-widest mb-0.5">KDA</p>
                      <p className="text-sm font-bold tabular-nums text-zinc-300">
                        {m.kda != null ? m.kda.toFixed(2) : '-'}
                      </p>
                    </div>
                    <div className="text-center min-w-[72px] hidden md:block">
                      <p className="text-[9px] font-black text-zinc-600 uppercase tracking-widest mb-0.5">Queue</p>
                      <p className="text-sm font-bold tabular-nums text-zinc-300">
                        {m.queue_id ? getQueueName(m.queue_id) : '-'}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      ) : selectedPlayer ? (
        <div className="text-center py-24 space-y-4">
          <Swords className="w-10 h-10 text-zinc-700 mx-auto" />
          <p className="font-bebas text-3xl text-zinc-700 tracking-wide">No matches found</p>
          <p className="text-zinc-500 text-sm">This player has no recorded matches</p>
        </div>
      ) : null}
    </div>
  );
}