"use client";
import { Search, Loader2, Target, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

interface ChampionStats {
  id: string;
  name: string;
  title: string;
  image: string;
  championName: string;
  role: string;
  winRate: number;
  pickRate: number;
  banRate: number;
  matches: number;
  kda: number;
}

interface ChampionsResponse {
  patch: string;
  champions: ChampionStats[];
  totalChampions: number;
  filters: { role: string; champion: string | null };
}

const ROLES = [
  { value: "ALL", label: "All" },
  { value: "TOP", label: "Top" },
  { value: "JUNGLE", label: "Jungle" },
  { value: "MID", label: "Mid" },
  { value: "ADC", label: "ADC" },
  { value: "SUPPORT", label: "Support" },
];

function championHref(name: string, role: string) {
  const slug = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
  const roleSlug = role.toUpperCase() === "MIDDLE" ? "mid" : role.toLowerCase();
  return `/lol/champions/${slug}/build/${roleSlug}`;
}

export default function ChampionsPage() {
  const [champions, setChampions] = useState<ChampionStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [patch, setPatch] = useState("");
  const [selectedRole, setSelectedRole] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const fetchChampions = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedRole !== "ALL") params.append("role", selectedRole);
        if (debouncedSearch) params.append("champion", debouncedSearch);

        const response = await fetch(`/api/lol/champions?${params.toString()}`);
        if (!response.ok) throw new Error("Failed to fetch champions");

        const data: ChampionsResponse = await response.json();
        setChampions(data.champions);
        setPatch(data.patch);
      } catch (error) {
        console.error("Error fetching champions:", error);
        toast.error("Failed to load champion statistics");
      } finally {
        setLoading(false);
      }
    };

    fetchChampions();
  }, [selectedRole, debouncedSearch]);

  const winRateColor = (wr: number) => {
    if (wr >= 53) return "text-green-400";
    if (wr >= 51) return "text-emerald-300";
    if (wr >= 49) return "text-zinc-300";
    if (wr >= 47) return "text-yellow-400";
    return "text-red-400";
  };

  if (loading && champions.length === 0) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-800 border-t-orange-500 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:ital,wght@0,400;0,500;0,700;1,700&display=swap');
        .font-bebas { font-family: 'Bebas Neue', sans-serif; }
        body { font-family: 'DM Sans', sans-serif; }
      `}</style>

      <div className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-orange-500/30">
        {/* Ambient glows */}
        <div className="fixed inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 right-0 w-[700px] h-[500px] bg-orange-500/[0.03] rounded-full blur-[180px]" />
          <div className="absolute bottom-0 left-0 w-[600px] h-[400px] bg-purple-600/[0.03] rounded-full blur-[160px]" />
        </div>

        <Navbar />

        <main className="relative max-w-7xl mx-auto px-4 sm:px-6">
          <div className="pt-10 pb-8">
            <Link
              href="/lol"
              className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-200 mb-6 transition-colors group uppercase text-[10px] font-black tracking-widest"
            >
              <ChevronLeft className="w-3 h-3 group-hover:-translate-x-0.5 transition-transform" />
              League of Legends
            </Link>

            <div className="flex items-end justify-between gap-6 flex-wrap">
              <div>
                <p className="text-[10px] font-black text-orange-500 uppercase tracking-[0.3em] mb-1">
                  Patch {patch || "..."}
                </p>
                <h1 className="font-bebas text-7xl md:text-8xl leading-none text-white tracking-wide">
                  CHAMPIONS
                </h1>
                <p className="text-zinc-400 text-sm mt-2 max-w-md">
                  Win rates, pick rates, and ban rates across every role.
                </p>
              </div>
              <div className="text-right">
                <motion.p
                  key={champions.length}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="font-bebas text-5xl text-white tabular-nums leading-none"
                >
                  {champions.length}
                </motion.p>
                <p className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em]">
                  champions
                </p>
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="py-5 border-b border-zinc-900 flex flex-wrap gap-4 items-center">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search champion..."
                className="pl-9 pr-4 py-2 bg-zinc-900 rounded-lg text-sm text-white placeholder-zinc-600 focus:outline-none focus:bg-zinc-800 transition-colors w-52"
              />
            </div>

            <div className="flex items-center gap-1">
              {ROLES.map((role) => {
                const isActive = selectedRole === role.value;
                return (
                  <motion.button
                    key={role.value}
                    onClick={() => setSelectedRole(role.value)}
                    className="px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider"
                    animate={isActive ? { scale: 1.05 } : { scale: 1 }}
                    style={
                      isActive
                        ? { backgroundColor: "#f97316", color: "#0c0c0e" }
                        : { backgroundColor: "#18181b", color: "#71717a" }
                    }
                    whileHover={{ backgroundColor: isActive ? "#f97316" : "#27272a" }}
                  >
                    {role.label}
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Champion rows */}
          <div className="py-8 my-2">
            {champions.length > 0 && (
              <div className="space-y-3">
                {champions.map((champion, index) => (
                  <Link
                    key={`${champion.id}-${champion.role}-${index}`}
                    href={championHref(champion.name, champion.role)}
                  >
                    <div className="group relative bg-zinc-900/40 backdrop-blur-sm border border-zinc-800/60 rounded-xl overflow-hidden hover:border-orange-500/30 transition-all duration-300 hover:shadow-lg hover:shadow-orange-500/5">
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-transparent via-orange-500/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

                      <div className="absolute inset-0 pointer-events-none bg-[#0c0c0e]">
                        <img
                          src={champion.image}
                          alt=""
                          className="absolute right-0 top-0 h-full w-[35%] object-cover object-top opacity-[0.08]"
                          style={{
                            maskImage:
                              "linear-gradient(to left, rgba(0,0,0,1) 0%, rgba(0,0,0,0.5) 50%, rgba(0,0,0,0) 100%)",
                            WebkitMaskImage:
                              "linear-gradient(to left, rgba(0,0,0,1) 0%, rgba(0,0,0,0.5) 50%, rgba(0,0,0,0) 100%)",
                          }}
                        />
                      </div>

                      <div className="relative z-10 p-4 pl-5 flex items-center gap-5">
                        <div className="flex items-center gap-4 min-w-[220px]">
                          <div className="w-12 h-12 rounded-full border-2 border-zinc-700 overflow-hidden bg-zinc-900/80 shrink-0">
                            <img src={champion.image} alt={champion.name} className="w-full h-full object-cover" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-white font-bold truncate">{champion.name}</h3>
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest truncate">{champion.title}</p>
                          </div>
                        </div>

                        <div className="shrink-0">
                          <span className="px-2.5 py-1 bg-zinc-800/60 border border-zinc-700/50 rounded text-[10px] font-black uppercase tracking-widest text-zinc-300">
{champion.role === "MIDDLE" ? "MID" : champion.role}
                          </span>
                        </div>

                        <div className="flex-1 flex items-center justify-end gap-8 overflow-x-auto">
                          <div className="text-center min-w-[56px]">
                            <p className="text-[9px] font-black text-zinc-600 uppercase tracking-widest mb-0.5">Win</p>
                            <p className={`text-sm font-bold tabular-nums ${winRateColor(champion.winRate)}`}>
                              {champion.winRate}%
                            </p>
                          </div>
                          <div className="text-center min-w-[56px]">
                            <p className="text-[9px] font-black text-zinc-600 uppercase tracking-widest mb-0.5">Pick</p>
                            <p className="text-sm font-bold tabular-nums text-zinc-300">{champion.pickRate}%</p>
                          </div>
                          <div className="text-center min-w-[56px]">
                            <p className="text-[9px] font-black text-zinc-600 uppercase tracking-widest mb-0.5">Ban</p>
                            <p className="text-sm font-bold tabular-nums text-zinc-300">{champion.banRate}%</p>
                          </div>
                          <div className="text-center min-w-[72px] hidden md:block">
                            <p className="text-[9px] font-black text-zinc-600 uppercase tracking-widest mb-0.5">Matches</p>
                            <p className="text-sm font-bold tabular-nums text-zinc-300">{champion.matches.toLocaleString()}</p>
                          </div>
                          <div className="text-center min-w-[56px] hidden md:block">
                            <p className="text-[9px] font-black text-zinc-600 uppercase tracking-widest mb-0.5">KDA</p>
                            <p className="text-sm font-bold tabular-nums text-zinc-300">{champion.kda}</p>
                          </div>
                        </div>

                        <ChevronRight className="w-4 h-4 text-zinc-700 group-hover:text-orange-500 transition-colors shrink-0" />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {champions.length === 0 && (
              <div className="text-center py-24 space-y-4">
                <Target className="w-10 h-10 text-zinc-700 mx-auto" />
                <p className="font-bebas text-3xl text-zinc-700 tracking-wide">No champions found</p>
                <p className="text-zinc-500 text-sm">Try adjusting your search or filters</p>
              </div>
            )}
          </div>

          {/* Info banner */}
          <div className="mb-12 p-5 bg-zinc-900/40 backdrop-blur-sm border border-zinc-800/60 rounded-xl">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-4 w-0.5 bg-orange-500 rounded-full" />
              <h3 className="text-sm font-black text-white uppercase tracking-widest">About These Statistics</h3>
            </div>
            <p className="text-zinc-400 text-sm leading-relaxed mb-4">
              Champion statistics are calculated from ranked games across all regions and update with
              each patch.
            </p>
            <div className="flex flex-wrap gap-4 text-[10px] font-black uppercase tracking-widest">
              <div><span className="text-green-400">≥53%</span> <span className="text-zinc-600">Strong</span></div>
              <div><span className="text-emerald-300">51–53%</span> <span className="text-zinc-600">Good</span></div>
              <div><span className="text-zinc-300">49–51%</span> <span className="text-zinc-600">Balanced</span></div>
              <div><span className="text-yellow-400">47–49%</span> <span className="text-zinc-600">Weak</span></div>
              <div><span className="text-red-400">&lt;47%</span> <span className="text-zinc-600">Very Weak</span></div>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}