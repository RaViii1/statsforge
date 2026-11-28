import Link from 'next/link'
import {
  ArrowLeft,
  Database,
  BarChart3,
  Activity,
  Users,
  Calendar,
  Layers,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  ChevronRight,
  Zap,
  Server,
  Cpu,
  CheckCircle2,
  Circle,
  Loader2,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import TabsWrapper from './TabsWrapper'

const DAY_MS = 86_400_000
const WINDOW_DAYS = 14

function niceMax(n: number) {
  if (n <= 5) return 5
  const pow = 10 ** Math.floor(Math.log10(n))
  const f = n / pow
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow
}

function timeAgo(ms: number) {
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60_000))
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 48) return `${hrs}h ago`
  return `${Math.round(hrs / 24)}d ago`
}

const fmt = (n: number) => n.toLocaleString('en-US')

// Format large numbers compactly for pipeline nodes
const fmtCompact = (n: number) => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toString()
}

export default async function LolStatsAdmin() {
  const supabase = await createClient()

  const tableKeys = [
    'lol_players',
    'lol_matches',
    'lol_match_participants',
    'lol_player_match_history',
    'lol_champion_stats',
    'lol_champion_builds',
  ] as const

  const todayStart = new Date()
  todayStart.setUTCHours(0, 0, 0, 0)
  const days = Array.from({ length: WINDOW_DAYS }, (_, i) => {
    const start = todayStart.getTime() - (WINDOW_DAYS - 1 - i) * DAY_MS
    return { start, end: start + DAY_MS, date: new Date(start).toISOString().slice(0, 10) }
  })

  const [tableCounts, dayCounts, latest] = await Promise.all([
    Promise.all(
      tableKeys.map(async (key) => {
        const { count } = await supabase.from(key).select('*', { count: 'exact', head: true })
        return [key, count ?? 0] as const
      })
    ),
    Promise.all(
      days.map(async (d) => {
        const { count } = await supabase
          .from('lol_matches')
          .select('*', { count: 'exact', head: true })
          .gte('game_creation', new Date(d.start).toISOString())
          .lt('game_creation', new Date(d.end).toISOString())
        return count ?? 0
      })
    ),
    supabase
      .from('lol_matches')
      .select('game_creation')
      .order('game_creation', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const counts = Object.fromEntries(tableCounts) as Record<(typeof tableKeys)[number], number>
  const totalGames = counts.lol_matches
  const chart = days.map((d, i) => ({ date: d.date, count: dayCounts[i] }))

  const windowTotal = dayCounts.reduce((a, b) => a + b, 0)
  const today = dayCounts[WINDOW_DAYS - 1]
  const avgPerDay = Math.round(windowTotal / WINDOW_DAYS)
  const peak = Math.max(...dayCounts, 0)
  const peakIdx = peak > 0 ? dayCounts.indexOf(peak) : -1
  const activeDays = dayCounts.filter((c) => c > 0).length

  const last7 = dayCounts.slice(7).reduce((a, b) => a + b, 0)
  const prev7 = dayCounts.slice(0, 7).reduce((a, b) => a + b, 0)
  const trendPct = prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : null

  const yMax = niceMax(peak)
  const ticks = [yMax, yMax / 2, 0]

  const lastMs = latest.data ? new Date(latest.data.game_creation).getTime() : null
  const ageHrs = lastMs ? (Date.now() - lastMs) / 3_600_000 : Infinity
  const status =
    ageHrs < 24
      ? { dot: 'bg-emerald-400', ring: 'bg-emerald-400/40', text: 'Ingesting', tone: 'text-emerald-300' }
      : ageHrs < 72
        ? { dot: 'bg-amber-400', ring: 'bg-amber-400/40', text: 'Slowing down', tone: 'text-amber-300' }
        : { dot: 'bg-red-400', ring: 'bg-red-400/40', text: 'Stalled', tone: 'text-red-300' }

  const perMatch = totalGames > 0 ? counts.lol_match_participants / totalGames : 0
  const participantsLooksOff = totalGames > 0 && (perMatch < 9.5 || perMatch > 10.5)
  const historyPerPlayer = counts.lol_players > 0 ? counts.lol_player_match_history / counts.lol_players : 0
  const needsAggregate = totalGames > 0 && counts.lol_champion_stats === 0

  // ─────────────────────────────────────────────────────────────
  // REDESIGNED PIPELINE DATA
  // ─────────────────────────────────────────────────────────────

  const pipelineStages = [
    {
      id: 'ingest',
      label: 'Ingest',
      subtitle: 'Riot API',
      icon: Zap,
      color: 'blue',
      tables: [
        { key: 'lol_players' as const, label: 'Players', icon: Users, desc: 'Summoner profiles' },
        { key: 'lol_matches' as const, label: 'Matches', icon: Activity, desc: 'Unique games' },
        { key: 'lol_match_participants' as const, label: 'Participants', icon: Users, desc: 'Per-player per-game' },
        { key: 'lol_player_match_history' as const, label: 'History', icon: Calendar, desc: 'KDA, queue, result' },
      ],
    },
    {
      id: 'aggregate',
      label: 'Aggregate',
      subtitle: 'Compute',
      icon: Cpu,
      color: 'emerald',
      tables: [
        { key: 'lol_champion_stats' as const, label: 'Champion Stats', icon: BarChart3, desc: 'Win/pick/ban rates' },
        { key: 'lol_champion_builds' as const, label: 'Builds', icon: Layers, desc: 'Item builds' },
      ],
    },
  ]

  const colorMap: Record<string, { bg: string; border: string; text: string; glow: string; dot: string; gradient: string }> = {
    blue: {
      bg: 'bg-blue-500/10',
      border: 'border-blue-500/30',
      text: 'text-blue-400',
      glow: 'bg-blue-500/20',
      dot: 'bg-blue-400',
      gradient: 'from-blue-600 via-blue-500 to-blue-400',
    },
    emerald: {
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500/30',
      text: 'text-emerald-400',
      glow: 'bg-emerald-500/20',
      dot: 'bg-emerald-400',
      gradient: 'from-emerald-600 via-emerald-500 to-emerald-400',
    },
  }

  return (
    <div className="min-h-screen bg-[#0a0a0b]">
      {/* Header */}
      <div className="border-b border-white/6 bg-[#0d0d0f]/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-[1600px] mx-auto px-6 h-14 flex items-center gap-6">
          <Link href="/admin" className="inline-flex items-center gap-2 text-zinc-500 hover:text-orange-400 transition-colors text-[11px] font-semibold tracking-[0.12em] uppercase group">
            <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
            Back to Admin
          </Link>
          <span className="text-white/10 text-lg font-thin">/</span>
          <span className="text-[11px] font-semibold tracking-[0.12em] uppercase text-orange-400">LoL Stats Monitor</span>
        </div>
      </div>

      <div className="max-w-[1600px] mx-auto px-6 pt-8 pb-24">
        <TabsWrapper statsContent={
          <div className="space-y-10">
        {/* ───────── 1. Games analyzed ───────── */}
        <section
          aria-labelledby="games-title"
          className="relative overflow-hidden rounded-3xl border border-orange-500/20 bg-gradient-to-br from-orange-950/40 via-zinc-900/50 to-zinc-950/60"
        >
          <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-orange-500/15 blur-3xl" aria-hidden />

          <div className="relative grid lg:grid-cols-[minmax(320px,400px)_1fr]">
            <div className="flex flex-col justify-between gap-8 p-8 lg:border-r lg:border-white/[0.06]">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h1 id="games-title" className="text-sm font-semibold text-orange-300/90">
                    Games analyzed
                  </h1>
                  <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/20 py-1 pl-2.5 pr-3 text-xs">
                    <span className="relative flex h-2 w-2">
                      {ageHrs < 24 && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${status.ring}`} />}
                      <span className={`relative inline-flex h-2 w-2 rounded-full ${status.dot}`} />
                    </span>
                    <span className={status.tone}>{status.text}</span>
                    <span className="text-zinc-500">{lastMs ? timeAgo(lastMs) : 'no data'}</span>
                  </div>
                </div>

                <p className="mt-5 text-7xl font-black leading-none tracking-tighter text-white tabular-nums sm:text-8xl">
                  {fmt(totalGames)}
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                  <span className="text-zinc-300">
                    <span className="font-semibold text-white tabular-nums">+{fmt(windowTotal)}</span> in the last {WINDOW_DAYS} days
                  </span>
                  {trendPct !== null && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${
                        trendPct > 0
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : trendPct < 0
                            ? 'bg-red-500/10 text-red-400'
                            : 'bg-zinc-500/10 text-zinc-400'
                      }`}
                    >
                      {trendPct > 0 ? <TrendingUp className="h-3 w-3" /> : trendPct < 0 ? <TrendingDown className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                      {trendPct > 0 ? '+' : ''}
                      {trendPct}% vs prior week
                    </span>
                  )}
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-white/[0.06] pt-6">
                {[
                  { label: 'Today', value: fmt(today) },
                  { label: 'Average per day', value: fmt(avgPerDay) },
                  { label: 'Best day', value: fmt(peak), sub: peakIdx >= 0 ? chart[peakIdx].date.slice(5) : undefined },
                  { label: 'Active days', value: `${activeDays} / ${WINDOW_DAYS}` },
                ].map((s) => (
                  <div key={s.label}>
                    <dt className="text-xs text-zinc-500">{s.label}</dt>
                    <dd className="mt-1 text-xl font-bold tabular-nums text-white">
                      {s.value}
                      {s.sub && <span className="ml-2 text-xs font-normal text-zinc-500">{s.sub}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="p-8">
              <div className="mb-6 flex items-baseline justify-between">
                <h2 className="text-base font-bold tracking-tight text-white">Games imported per day</h2>
                <span className="text-xs text-zinc-500">Last {WINDOW_DAYS} days · UTC</span>
              </div>

              <div className="flex gap-3">
                <div className="flex h-64 flex-col justify-between text-right text-[11px] tabular-nums text-zinc-600">
                  {ticks.map((t) => (
                    <span key={t} className="leading-none">{fmt(Math.round(t))}</span>
                  ))}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="relative h-64">
                    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden>
                      {ticks.map((t) => (
                        <div key={t} className="border-t border-dashed border-white/[0.07]" />
                      ))}
                    </div>
                    <div className="relative flex h-full items-end gap-1.5 sm:gap-2">
                      {chart.map((d, i) => {
                        const isToday = i === chart.length - 1
                        const isPeak = i === peakIdx
                        return (
                          <div key={d.date} className="group relative flex h-full flex-1 items-end" title={`${d.date}: ${fmt(d.count)} games`}>
                            <div
                              className={`w-full rounded-t-md transition-all duration-200 ${
                                d.count === 0
                                  ? 'bg-zinc-700/50'
                                  : 'bg-gradient-to-t from-orange-600 via-orange-500 to-orange-400 group-hover:from-orange-500 group-hover:to-orange-300'
                              } ${isToday && d.count > 0 ? 'ring-2 ring-orange-300/60 ring-offset-2 ring-offset-zinc-900' : ''}`}
                              style={{ height: d.count === 0 ? '3px' : `max(${(d.count / yMax) * 100}%, 6px)` }}
                            />
                            {isPeak && (
                              <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-bold tabular-nums text-orange-300 group-hover:opacity-0">
                                {fmt(d.count)}
                              </span>
                            )}
                            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-zinc-800 px-2 py-1 text-xs opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
                              <span className="font-bold tabular-nums text-white">{fmt(d.count)}</span>
                              <span className="ml-1.5 text-zinc-400">{d.date.slice(5)}</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="mt-2 flex gap-1.5 sm:gap-2">
                    {chart.map((d, i) => (
                      <span
                        key={d.date}
                        className={`flex-1 text-center font-mono text-[10px] ${
                          i === chart.length - 1 ? 'font-bold text-orange-300' : 'text-zinc-600'
                        } ${i % 2 === 0 ? '' : 'hidden sm:block'}`}
                      >
                        {i === chart.length - 1 ? 'today' : d.date.slice(8)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

{/* ───────── 2. DATA PIPELINE — Depth Edition ───────── */}
<section aria-labelledby="pipeline-title" className="relative">
  {/* Ambient background glow */}
  <div className="pointer-events-none absolute -top-20 left-1/4 h-64 w-64 rounded-full bg-blue-500/8 blur-3xl" aria-hidden />
  <div className="pointer-events-none absolute -bottom-10 right-1/4 h-64 w-64 rounded-full bg-emerald-500/8 blur-3xl" aria-hidden />

  <div className="relative mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-zinc-800 to-zinc-900 shadow-lg shadow-black/40 ring-1 ring-white/10">
          <Database className="h-4 w-4 text-zinc-400" />
        </div>
        <h2 id="pipeline-title" className="text-xl font-bold tracking-tight text-white">
          Data Pipeline
        </h2>
      </div>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-500">
        Row counts at each stage, from raw Riot API ingestion to computed aggregates.
      </p>
    </div>

    {/* Live badge with pulse */}
    <div className="flex items-center gap-2.5 self-start rounded-full border border-zinc-800 bg-zinc-900/80 py-1.5 pl-3 pr-4 shadow-lg shadow-black/20 sm:self-auto">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
      </span>
      <span className="text-xs font-medium text-zinc-400">Live counts</span>
    </div>
  </div>

  {/* Alerts */}
  {(participantsLooksOff || needsAggregate) && (
    <div className="relative mb-6 space-y-3">
      {participantsLooksOff && (
        <div className="group flex items-start gap-4 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-amber-500/[0.08] to-transparent p-4 shadow-lg shadow-amber-500/5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 ring-1 ring-amber-500/20">
            <AlertTriangle className="h-5 w-5 text-amber-400" />
          </div>
          <div className="flex-1 pt-0.5">
            <p className="text-sm font-semibold text-amber-200">Data quality warning</p>
            <p className="mt-1 text-sm leading-relaxed text-amber-200/70">
              Participants per match is <span className="font-mono font-medium text-amber-300">{perMatch.toFixed(1)}</span> — expected ~10. Some matches may be missing participant rows.
            </p>
          </div>
        </div>
      )}
      {needsAggregate && (
        <div className="group flex items-start gap-4 rounded-2xl border border-orange-500/20 bg-gradient-to-r from-orange-500/[0.08] to-transparent p-4 shadow-lg shadow-orange-500/5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 ring-1 ring-orange-500/20">
            <AlertTriangle className="h-5 w-5 text-orange-400" />
          </div>
          <div className="flex-1 pt-0.5">
            <p className="text-sm font-semibold text-orange-200">Aggregation pending</p>
            <p className="mt-1 text-sm leading-relaxed text-orange-200/70">
              {fmt(totalGames)} matches ingested but no aggregates generated. Run step 2 below to populate champion stats.
            </p>
          </div>
        </div>
      )}
    </div>
  )}

  {/* Pipeline Container — layered card effect */}
  <div className="relative">
    {/* Back layer for depth */}
    <div className="absolute inset-0 translate-y-2 rounded-3xl bg-zinc-900/50" aria-hidden />
    <div className="absolute inset-0 translate-y-1 rounded-3xl bg-zinc-900/80" aria-hidden />
    
    {/* Main container */}
    <div className="relative rounded-3xl border border-zinc-800 bg-gradient-to-b from-zinc-900 to-zinc-950 p-6 shadow-2xl shadow-black/40 sm:p-8">
      
      {/* removed flow line */}

      <div className="relative grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
        
        {/* ═══════════ STAGE 1: INGEST ═══════════ */}
        <div className="relative">
          {/* Stage header — floating */}
          <div className="relative mb-6 flex items-center gap-4">
            <div className="relative">
              <div className="absolute -inset-1 rounded-2xl bg-blue-500/20 blur-lg" aria-hidden />
              <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 shadow-lg shadow-blue-500/30 ring-1 ring-blue-400/50">
                <Zap className="h-6 w-6 text-white" />
              </div>
              {/* Active indicator */}
              <span className="absolute -right-1 -top-1 flex h-4 w-4">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400/50" />
                <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full border-2 border-zinc-950 bg-blue-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                </span>
              </span>
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Ingest</h3>
              <p className="text-sm text-zinc-500">Raw data from Riot API</p>
            </div>
          </div>

          {/* Tables — varied card styles */}
          <div className="space-y-4">
            {/* Hero: Matches — elevated, featured */}
            <div className="group relative">
              <div className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-orange-500/30 to-amber-500/30 opacity-0 blur transition-opacity group-hover:opacity-100" aria-hidden />
              <div className="relative overflow-hidden rounded-2xl border border-orange-500/30 bg-gradient-to-br from-orange-950/40 via-zinc-900 to-zinc-900 p-5 shadow-xl shadow-orange-500/10">
                <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-orange-500/10 blur-2xl" aria-hidden />
                <div className="relative flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/15 ring-1 ring-orange-500/30">
                      <Activity className="h-5 w-5 text-orange-400" />
                    </div>
                    <div>
                      <p className="font-semibold text-white">Matches</p>
                      <p className="text-xs text-zinc-500">Unique games stored</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-black tabular-nums tracking-tight text-orange-400">
                      {fmtCompact(counts.lol_matches)}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-zinc-600">total games</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Secondary: Players & Participants — side by side */}
            <div className="grid grid-cols-2 gap-4">
              <div className="group relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 shadow-lg shadow-black/20 transition-all hover:border-zinc-700 hover:shadow-xl">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 ring-1 ring-emerald-500/20">
                    <Users className="h-4 w-4 text-emerald-400" />
                  </div>
                  <p className="text-sm font-medium text-zinc-300">Players</p>
                </div>
                <p className="mt-3 text-2xl font-bold tabular-nums text-white">{fmtCompact(counts.lol_players)}</p>
                <p className="mt-1 text-xs text-zinc-600">Tracked summoners</p>
              </div>

              <div className="group relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 shadow-lg shadow-black/20 transition-all hover:border-zinc-700 hover:shadow-xl">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/10 ring-1 ring-cyan-500/20">
                    <Users className="h-4 w-4 text-cyan-400" />
                  </div>
                  <p className="text-sm font-medium text-zinc-300">Participants</p>
                </div>
                <p className="mt-3 text-2xl font-bold tabular-nums text-white">{fmtCompact(counts.lol_match_participants)}</p>
                <p className={`mt-1 text-xs tabular-nums ${participantsLooksOff ? 'text-amber-400' : 'text-zinc-600'}`}>
                  {perMatch.toFixed(1)} per match
                </p>
              </div>
            </div>

            {/* Tertiary: Match History — full width, subdued */}
            <div className="group relative overflow-hidden rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-4 shadow-md shadow-black/10 transition-all hover:border-zinc-700/60 hover:bg-zinc-900/60">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/10 ring-1 ring-rose-500/20">
                    <Calendar className="h-4 w-4 text-rose-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-zinc-300">Match History</p>
                    <p className="text-xs text-zinc-600">Champion, KDA, queue, result</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold tabular-nums text-zinc-200">{fmtCompact(counts.lol_player_match_history)}</p>
                  <p className="text-[10px] text-zinc-600">{Math.round(historyPerPlayer)} per player</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ═══════════ STAGE 2: AGGREGATE ═══════════ */}
        <div className="relative">
          {/* Stage header */}
          <div className="relative mb-6 flex items-center gap-4">
            <div className="relative">
              <div className={`absolute -inset-1 rounded-2xl blur-lg transition-colors ${needsAggregate ? 'bg-zinc-700/20' : 'bg-emerald-500/20'}`} aria-hidden />
              <div className={`relative flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg ring-1 transition-all ${
                needsAggregate 
                  ? 'bg-gradient-to-br from-zinc-700 to-zinc-800 shadow-black/30 ring-zinc-600/50' 
                  : 'bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-emerald-500/30 ring-emerald-400/50'
              }`}>
                <Cpu className={`h-6 w-6 ${needsAggregate ? 'text-zinc-500' : 'text-white'}`} />
              </div>
              {!needsAggregate && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/50" />
                  <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full border-2 border-zinc-950 bg-emerald-400">
                    <CheckCircle2 className="h-2.5 w-2.5 text-white" />
                  </span>
                </span>
              )}
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Aggregate</h3>
              <p className="text-sm text-zinc-500">
                {needsAggregate ? 'Waiting for data...' : 'Computed from matches'}
              </p>
            </div>
          </div>

          {/* Tables */}
          <div className="space-y-4">
            {/* Champion Stats — featured when populated */}
            <div className={`group relative overflow-hidden rounded-2xl border p-5 shadow-xl transition-all ${
              counts.lol_champion_stats > 0
                ? 'border-emerald-500/30 bg-gradient-to-br from-emerald-950/30 via-zinc-900 to-zinc-900 shadow-emerald-500/10'
                : 'border-dashed border-zinc-700/60 bg-zinc-900/20'
            }`}>
              {counts.lol_champion_stats > 0 && (
                <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-emerald-500/10 blur-2xl" aria-hidden />
              )}
              <div className="relative flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${
                    counts.lol_champion_stats > 0
                      ? 'bg-emerald-500/15 ring-emerald-500/30'
                      : 'bg-zinc-800 ring-zinc-700'
                  }`}>
                    <BarChart3 className={`h-5 w-5 ${counts.lol_champion_stats > 0 ? 'text-emerald-400' : 'text-zinc-500'}`} />
                  </div>
                  <div>
                    <p className={`font-semibold ${counts.lol_champion_stats > 0 ? 'text-white' : 'text-zinc-400'}`}>Champion Stats</p>
                    <p className="text-xs text-zinc-500">
                      {counts.lol_champion_stats > 0 ? 'Win, pick & ban rates' : 'Not generated yet'}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`text-3xl font-black tabular-nums tracking-tight ${
                    counts.lol_champion_stats > 0 ? 'text-emerald-400' : 'text-zinc-600'
                  }`}>
                    {counts.lol_champion_stats > 0 ? fmtCompact(counts.lol_champion_stats) : '—'}
                  </p>
                  {counts.lol_champion_stats > 0 && (
                    <p className="text-[10px] uppercase tracking-wider text-zinc-600">champions</p>
                  )}
                </div>
              </div>
            </div>

            {/* Builds */}
            <div className={`group relative overflow-hidden rounded-xl border p-4 shadow-lg transition-all ${
              counts.lol_champion_builds > 0
                ? 'border-emerald-500/20 bg-zinc-900/80 shadow-emerald-500/5'
                : 'border-dashed border-zinc-700/60 bg-zinc-900/20'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${
                    counts.lol_champion_builds > 0
                      ? 'bg-pink-500/10 ring-pink-500/20'
                      : 'bg-zinc-800 ring-zinc-700'
                  }`}>
                    <Layers className={`h-4 w-4 ${counts.lol_champion_builds > 0 ? 'text-pink-400' : 'text-zinc-500'}`} />
                  </div>
                  <div>
                    <p className={`text-sm font-medium ${counts.lol_champion_builds > 0 ? 'text-zinc-200' : 'text-zinc-400'}`}>Builds</p>
                    <p className="text-xs text-zinc-600">
                      {counts.lol_champion_builds > 0 ? 'Most played item builds' : 'Pending'}
                    </p>
                  </div>
                </div>
                <p className={`text-xl font-bold tabular-nums ${
                  counts.lol_champion_builds > 0 ? 'text-zinc-200' : 'text-zinc-600'
                }`}>
                  {counts.lol_champion_builds > 0 ? fmtCompact(counts.lol_champion_builds) : '—'}
                </p>
              </div>
            </div>

            {/* Empty state CTA */}
            {needsAggregate && (
              <div className="relative overflow-hidden rounded-xl border border-emerald-500/20 bg-gradient-to-r from-emerald-500/10 to-transparent p-4">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-emerald-300">Ready to aggregate</p>
                    <p className="text-xs text-emerald-400/60">Run step 2 below to populate</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-emerald-400/50" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom summary — integrated into container */}
      <div className="relative mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-zinc-800/60 bg-zinc-950/60 px-5 py-4">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-zinc-500">Pipeline status:</span>
          {needsAggregate ? (
            <span className="flex items-center gap-1.5 font-medium text-amber-400">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              Partial — aggregation needed
            </span>
          ) : (
            <span className="flex items-center gap-1.5 font-medium text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Healthy
            </span>
          )}
        </div>
        
        <div className="hidden h-4 w-px bg-zinc-800 sm:block" aria-hidden />
        
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <Database className="h-4 w-4 text-zinc-600" />
          <span className="font-medium text-zinc-300">{fmt(counts.lol_matches)}</span>
          matches
        </div>
        
        <div className="hidden h-4 w-px bg-zinc-800 sm:block" aria-hidden />
        
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <Users className="h-4 w-4 text-zinc-600" />
          <span className="font-medium text-zinc-300">{fmt(counts.lol_match_participants)}</span>
          participants
        </div>
      </div>
    </div>
  </div>
</section>

        {/* ───────── 3. How to run it ───────── */}
        <section aria-labelledby="ops-title">
          <div className="mb-5">
            <h2 id="ops-title" className="text-lg font-bold tracking-tight text-white">Run the pipeline</h2>
            <p className="mt-0.5 text-sm text-zinc-500">Do these in order. Aggregation needs finished ingestion.</p>
          </div>
          <ol className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <li className="rounded-2xl border border-zinc-800/60 bg-zinc-900/40 p-6">
              <div className="mb-3 flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/10 text-sm font-bold text-blue-400 ring-1 ring-blue-500/30">1</span>
                <h3 className="text-base font-bold text-white">Ingest match data</h3>
              </div>
              <p className="mb-4 text-sm leading-relaxed text-zinc-400">
                Pulls ranked match history from the Riot API and saves matches, participants and players.
              </p>
              <pre className="overflow-x-auto rounded-lg border border-zinc-800/50 bg-zinc-950/60 p-3 font-mono text-xs text-zinc-300">
                <code>{'GET /api/lol/players/{puuid}/ingest?server=na1&count=20'}</code>
              </pre>
            </li>
            <li className="rounded-2xl border border-zinc-800/60 bg-zinc-900/40 p-6">
              <div className="mb-3 flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/10 text-sm font-bold text-emerald-400 ring-1 ring-emerald-500/30">2</span>
                <h3 className="text-base font-bold text-white">Aggregate stats</h3>
              </div>
              <p className="mb-4 text-sm leading-relaxed text-zinc-400">
                Computes champion stats, matchups, builds and runes from the ingested games.
              </p>
              <pre className="overflow-x-auto rounded-lg border border-zinc-800/50 bg-zinc-950/60 p-3 font-mono text-xs text-zinc-300">
                <code>npx tsx scripts/lol/aggregate.ts</code>
              </pre>
            </li>
          </ol>
        </section>
      </div>
    }
    />
  </div>
</div>
)
}