"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import { getRuneIconUrl, getTreeIconUrl, type Rune, type RuneTree } from "@/lib/lol/runes";
import { slotsToGrid } from "@/lib/runes-utils";
import { getSummonerSpellIconUrl } from "@/lib/summoner-spell";
import { getChampionImage } from "@/lib/lol/lolfunctions";
import { getChampionIdByName, getChampionNameById, CHAMPION_ID_TO_NAME } from "@/lib/champion-data";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import LolBanner from "@/components/LolBaner";

const ROLES = [
  { id: "top", label: "Top" },
  { id: "jungle", label: "Jungle" },
  { id: "mid", label: "Mid" },
  { id: "adc", label: "ADC" },
  { id: "support", label: "Support" },
] as const;

const RANKS = [
  { id: "emerald_plus", label: "Emerald+" },
  { id: "diamond_2_plus", label: "Diamond 2+" },
  { id: "master_plus", label: "Master+" },
  { id: "all", label: "All ranks" },
] as const;

const DOMINATION_TREE_ID = "8100";
const SORCERY_TREE_ID = "8200";
const STAT_SHARDS_TREE_ID = "9999";

type Stat = { winRate: number; matches: number };
type AbilityKey = "P" | "Q" | "W" | "E" | "R";

interface Ability {
  key: AbilityKey;
  name: string;
  icon?: string;
}

interface RuneOption {
  id: string;
  name: string;
  selected: boolean;
  icon?: string;
}

interface ItemRef {
  name: string;
  icon?: string;
}

interface SpellRef {
  id: string;
  name: string;
  icon_path?: string;
  icon?: string;
}

interface ItemChoice extends Stat {
  item: ItemRef;
}

interface Matchup extends Stat {
  name: string;
  icon?: string;
  type: "toughest" | "easy";
}

interface BuildData {
  championName: string;
  title: string;
  description: string;
  portrait?: string;
  splash?: string;
  patch: string;
  tier: string;
  rank: string;
  winRate: number;
  pickRate: number;
  banRate: number;
  matches: number;
  abilities: Ability[];
  runes: Stat & {
    primary: { tree: string; treeIcon?: string; keystones: RuneOption[]; rows: RuneOption[][] };
    secondary: { tree: string; treeIcon?: string; rows: RuneOption[][] };
    shards: RuneOption[][];
  };
  summonerSpells: Stat & { spells: ItemRef[] };
  skills: Stat & {
    priority: Exclude<AbilityKey, "P" | "R">[];
    path: { key: Exclude<AbilityKey, "P">; levels: number[] }[];
  };
  items: {
    starting: Stat & { items: ItemRef[]; note?: string };
    core: Stat & { items: ItemRef[] };
    boots: ItemChoice[];
    slots: { label: string; choices: ItemChoice[] }[];
  };
  matchups: Matchup[];
  popularRunes?: any;
  summonerSpellIds?: number[];
  alternativeBuilds?: any[];
  roleQuest?: {
    blurb: string;
    totalPoints: number;
    points: { label: string; value: number }[];
    goalTime: string;
    reward: string;
  };
}

const choice = (name: string, winRate: number, matches: number, icon?: string): ItemChoice => ({
  item: { name, icon },
  winRate,
  matches,
});

const getSplashArtUrl = (championName: string) => {
  const assetName = championName.toLowerCase();
  return `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/characters/${assetName}/skins/base/images/${assetName}_splash_centered_0.jpg`;
};

const withChampionIcon = (matchup: Omit<Matchup, "icon">): Matchup => ({
  ...matchup,
  icon: getChampionImage(String(getChampionIdByName(matchup.name) ?? "")),
});

async function fetchBuildData(championId: number, roleId: string, patch: string): Promise<BuildData> {
  const roleMap: Record<string, string> = {
    top: "TOP", jungle: "JUNGLE", mid: "MIDDLE", adc: "ADC", support: "SUPPORT",
  };
  const dbRole = roleMap[roleId] ?? "ALL";
  const queueId = 420;
  const tier = "ALL";

  const [statsRes, buildsRes, matchupsRes, champRes, ddragonItemsRes, runesRes] = await Promise.all([
    fetch(`/api/lol/champions/${championId}/stats?patch=${patch}&queue=420&tier=${tier}&role=${dbRole}`),
    fetch(`/api/lol/champions/${championId}/builds?patch=${patch}&queue=420&tier=${tier}&role=${dbRole}`),
    fetch(`/api/lol/champions/${championId}/matchups?patch=${patch}&queue=420&tier=${tier}&role=${dbRole}`),
    fetch(`https://ddragon.leagueoflegends.com/cdn/${patch}/data/en_US/champion.json`),
    fetch(`https://ddragon.leagueoflegends.com/cdn/${patch}/data/en_US/item.json`),
    fetch(`/api/lol/champions/${championId}/runes?patch=${patch}&queue=420&tier=${tier}&role=${dbRole}`),
  ]);

  const stats = statsRes.ok ? await statsRes.json() : null;
  const builds = buildsRes.ok ? await buildsRes.json() : [];
  const matchups = matchupsRes.ok ? await matchupsRes.json() : [];
  const champData = champRes.ok ? await champRes.json() : { data: {} };
  const ddragonItems = ddragonItemsRes.ok ? await ddragonItemsRes.json() : { data: {} };
  const runesData = runesRes.ok ? await runesRes.json() : null;
  const itemMap = new Map<number, any>(
    Object.entries(ddragonItems.data || {}).map(([id, it]: [string, any]) => [
      Number(id),
      { name: it.name, image_url: `https://ddragon.leagueoflegends.com/cdn/${patch}/img/item/${it.image.full}`, gold: it.gold?.total ?? 0, depth: it.depth ?? 0, tags: it.tags ?? [] },
    ])
  );

  const champEntry = Object.values(champData.data as Record<string, any>).find(
    (c: any) => parseInt(c.key, 10) === championId
  );
  const displayName = champEntry?.name || `Champion${championId}`;
  const title = champEntry?.title || "";
  const image = champEntry ? `https://ddragon.leagueoflegends.com/cdn/${patch}/img/champion/${champEntry.id}.png` : getChampionImage(String(championId));

  const roleLabel = ROLES.find((r) => r.id === roleId)?.label ?? roleId.toUpperCase();

  const bestBuild = (builds as any[])?.[0] || null;
  const statRow = (stats as any) || {};

  const itemBuild: number[] = bestBuild?.item_build || [];
  const keystone = bestBuild?.keystone || 0;
  const summonerSpells = bestBuild?.summoner_spells || runesData?.summoner_spells || [];

  const allMatchups = (matchups as any[]) || [];
  const toughest = allMatchups
    .filter((m: any) => m.win_rate < 50)
    .slice(0, 5)
    .map((m: any) => withChampionIcon({
      name: getChampionNameById(m.enemy_champion_id),
      winRate: Number(m.win_rate || 0),
      matches: m.games || 0,
      type: "toughest" as const,
    }));
  const easy = allMatchups
    .filter((m: any) => m.win_rate >= 50)
    .slice(0, 5)
    .map((m: any) => withChampionIcon({
      name: getChampionNameById(m.enemy_champion_id),
      winRate: Number(m.win_rate || 0),
      matches: m.games || 0,
      type: "easy" as const,
    }));

  return {
    championName: displayName,
    title: `${roleLabel} Build`,
    description: `Real data from ${patch} patch. ${statRow.games || 0} games analyzed.`,
    portrait: image,
    splash: getSplashArtUrl(displayName),
    patch,
    tier: statRow.tier || tier,
    rank: dbRole,
    winRate: Number(statRow.win_rate || 0),
    pickRate: Number(statRow.pick_rate || 0),
    banRate: Number(statRow.ban_rate || 0),
    matches: statRow.games || 0,
    abilities: [
      { key: "P", name: "Passive" },
      { key: "Q", name: "Ability Q" },
      { key: "W", name: "Ability W" },
      { key: "E", name: "Ability E" },
      { key: "R", name: "Ultimate" },
    ],
    runes: {
      winRate: Number(statRow.win_rate || 0),
      matches: statRow.games || 0,
      primary: { tree: dbRole, keystones: [], rows: [] },
      secondary: { tree: dbRole, rows: [] },
      shards: [],
    },
    summonerSpells: {
      spells: summonerSpells.map((s: number) => ({ name: String(s), icon: undefined })),
      winRate: bestBuild?.win_rate ?? Number(statRow.win_rate || 0),
      matches: (bestBuild?.games ?? statRow.games) || 0,
    },
    skills: {
      priority: ["Q", "E", "W"],
      winRate: Number(statRow.avg_kda || 0) > 0 ? 50 : 0,
      matches: statRow.games || 0,
      path: [
        { key: "Q", levels: [1, 5, 7, 8, 9] },
        { key: "W", levels: [2, 4, 10, 12, 13] },
        { key: "E", levels: [3, 14, 15, 17, 18] },
        { key: "R", levels: [6, 11, 16] },
      ],
    },
    items: {
      starting: {
        items: itemBuild
          .filter((id: number) => {
            const it: any = itemMap.get(id);
            const gold = it?.gold ?? 0;
            return gold > 0 && gold <= 500;
          })
          .slice(0, 3)
          .map((id: number) => {
            const it: any = itemMap.get(id);
            return { name: it?.name || `Item${id}`, icon: it?.image_url };
          }),
        winRate: bestBuild?.win_rate ?? Number(statRow.win_rate || 0),
        matches: (bestBuild?.games ?? statRow.games) || 0,
        note: "Most common starting items",
      },
      core: {
        items: itemBuild
          .filter((id: number) => {
            const it: any = itemMap.get(id);
            const name = (it?.name || "").toLowerCase();
            return !(name.includes("boots") || name.includes("treads") || name.includes("greaves") || name.includes("sabatons")) && (it?.gold ?? 0) >= 2000;
          })
          .slice(0, 3)
          .map((id: number) => {
            const it: any = itemMap.get(id);
            return { name: it?.name || `Item${id}`, icon: it?.image_url };
          }),
        winRate: bestBuild?.win_rate ?? Number(statRow.win_rate || 0),
        matches: (bestBuild?.games ?? statRow.games) || 0,
      },
      boots: (() => {
        const bootId = itemBuild.find((id: number) => {
          const it: any = itemMap.get(id);
          return (it?.name || "").toLowerCase().includes("boots") || (it?.name || "").toLowerCase().includes("treads") || (it?.name || "").toLowerCase().includes("greaves") || (it?.name || "").toLowerCase().includes("sabatons");
        });
        const it = bootId ? itemMap.get(bootId) : null;
        return bootId
          ? [choice(it?.name || `Item${bootId}`, bestBuild?.win_rate ?? Number(statRow.win_rate || 0), (bestBuild?.games ?? statRow.games) || 0, it?.image_url)]
          : [];
      })(),
      slots: [
        {
          label: "Situational",
          choices: itemBuild
            .filter((id: number) => {
              const it: any = itemMap.get(id);
              const name = (it?.name || "").toLowerCase();
              return !(name.includes("boots") || name.includes("treads") || name.includes("greaves") || name.includes("sabatons")) && (it?.gold ?? 0) >= 1000 && (it?.gold ?? 0) < 2000;
            })
            .map((id: number) => {
              const it: any = itemMap.get(id);
              return choice(it?.name || `Item${id}`, bestBuild?.win_rate ?? Number(statRow.win_rate || 0), (bestBuild?.games ?? statRow.games) || 0, it?.image_url);
            }),
        },
      ],
    },
    matchups: [...toughest, ...easy],
    popularRunes: runesData,
    alternativeBuilds: (builds as any[]).slice(1, 4),
    summonerSpellIds: summonerSpells,
    roleQuest: undefined,
  };
}


const PANEL = "bg-zinc-900/40 backdrop-blur-sm border border-zinc-800/60 rounded-xl";

const fmt = (n: number) => n.toLocaleString("en-US");

const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const winRateColor = (wr: number) => {
  if (wr >= 53) return "text-emerald-400";
  if (wr >= 51) return "text-lime-400";
  if (wr >= 49) return "text-zinc-300";
  if (wr >= 47) return "text-amber-500";
  return "text-red-400";
};

const TIER_COLORS: Record<string, string> = {
  "S+": "text-yellow-300",
  S: "text-yellow-400",
  A: "text-emerald-400",
  B: "text-sky-400",
  C: "text-zinc-300",
  D: "text-red-400",
};


const SWATCH_SIZES = {
    xs: "w-6 h-6 text-[9px]",
    sm: "w-9 h-9 text-[10px]",
    md: "w-12 h-12 text-xs",
    lg: "w-16 h-16 text-sm",
    xl: "w-24 h-24 text-lg",
  };

function PlaceholderSwatch({
  label,
  size = "md",
  shape = "square",
  src,
  title = "Placeholder, swap for real asset",
  dimmed = false,
  highlighted = false,
}: {
  label: string;
  size?: keyof typeof SWATCH_SIZES;
  shape?: "square" | "circle";
  src?: string;
  title?: string;
  dimmed?: boolean;
  highlighted?: boolean;
}) {
return (
    <div
      title={title}
      className={`${SWATCH_SIZES[size]} ${shape === "circle" ? "rounded-full" : "rounded-lg"} shrink-0 overflow-hidden flex items-center justify-center font-black border transition-all ${
        highlighted
          ? "border-orange-500/80 ring-2 ring-orange-500/40 shadow-[0_0_0_1px_rgba(249,115,22,0.25),0_0_18px_rgba(249,115,22,0.35)] bg-gradient-to-br from-orange-500/25 to-orange-900/10"
          : "border-zinc-700/60"
      } ${dimmed ? "opacity-35 grayscale" : ""} ${
        src ? "bg-zinc-900" : "bg-gradient-to-br from-orange-900/30 to-zinc-900 text-orange-300/70"
      }`}
    >
      {src ? <img src={src} alt={title} className="w-full h-full object-cover" /> : label}
    </div>
  );
}

function AbilityIcon({ ability, size = "md" }: { ability: Ability; size?: "sm" | "md" }) {
  return (
    <div className="relative shrink-0">
      <PlaceholderSwatch
        label={ability.key}
        size={size}
        src={ability.icon}
        title={`${ability.key}: ${ability.name}`}
      />
      {ability.icon && (
        <span className="absolute -bottom-1 -right-1 px-1 rounded bg-zinc-950 border border-zinc-700 text-[9px] font-black text-zinc-200 leading-tight">
          {ability.key}
        </span>
      )}
    </div>
  );
}

function SectionCard({
  title,
  subtitle,
  aside,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`${PANEL} p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-4 w-0.5 bg-orange-500 rounded-full" />
            <h2 className="text-sm font-black text-white uppercase tracking-widest">{title}</h2>
          </div>
          {subtitle && <p className="text-xs text-zinc-500 mt-1.5 ml-2.5">{subtitle}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function WinStat({ winRate, matches }: Stat) {
  return (
    <div className="text-right leading-tight shrink-0">
      <p className={`text-sm font-bold tabular-nums ${winRateColor(winRate)}`}>{winRate}% WR</p>
      <p className="text-[10px] text-zinc-500 tabular-nums">{fmt(matches)} matches</p>
    </div>
  );
}

function SubLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">{children}</p>;
}

function RuneRow({
    options,
    size = "md",
  }: {
    options: RuneOption[];
    size?: "xs" | "sm" | "md" | "lg";
  }) {
    const gap = size === "lg" ? "gap-4" : "gap-2";
    return (
      <div className={`flex justify-center items-center ${gap}`}>
        {options.map((o) => (
          <PlaceholderSwatch
            key={o.id}
            label={o.id}
            size={size}
            shape="circle"
            src={o.icon}
            title={o.name}
            dimmed={!o.selected}
            highlighted={o.selected}
          />
        ))}
      </div>
    );
  }

function RuneTreeHeader({ tree, icon, accent = false }: { tree: string; icon?: string; accent?: boolean }) {
    return (
      <div className="flex flex-col items-center gap-2 mb-3">
        <PlaceholderSwatch label={initials(tree)} size="sm" shape="circle" src={icon} title={tree} />
        <p
          className={`text-xs font-black uppercase tracking-widest ${
            accent ? "text-orange-500" : "text-zinc-400"
          }`}
        >
          {tree}
        </p>
      </div>
    );
  }

function ItemIcon({ item }: { item: ItemRef }) {
    return (
      <PlaceholderSwatch
        label={initials(item.name)}
        src={item.icon}
        title={item.name}
        size="md"
      />
    );
  }

  function Divider() {
    return <div className="w-px self-stretch bg-orange-500/40 mx-3" />;
  }

  function spellIconSrc(s: SpellRef): string {
    return (
      s.icon ||
      (s.icon_path ? getSummonerSpellIconUrl(s.icon_path) : "/images/nochampionimage.jpg")
    );
  }

  function ItemColumn({
    label,
    note,
    stat,
    statBelow = false,
    children,
  }: {
    label: string;
    note?: string;
    stat?: Stat;
    statBelow?: boolean;
    children: React.ReactNode;
  }) {
    return (
      <div className="flex flex-col items-center gap-2 min-w-[120px]">
        <div className="flex items-center justify-between gap-2 w-full">
          <SubLabel>{label}</SubLabel>
          {!statBelow && stat && <WinStat {...stat} />}
        </div>
        <div className="flex flex-col items-center gap-2">
          {children}
        </div>
        {statBelow && stat && (
          <div className="flex flex-col items-center mt-1">
            <WinStat {...stat} />
            {note && (
              <p className="text-[10px] text-orange-500/80 leading-tight mt-1">{note}</p>
            )}
          </div>
        )}
        {!statBelow && note && (
          <p className="text-[10px] text-orange-500/80 leading-tight mt-1">{note}</p>
        )}
      </div>
    );
  }

function ItemChoiceCell({ choice: c }: { choice: ItemChoice }) {
    return (
      <div className="flex items-center gap-1.5 min-w-[56px]">
        <PlaceholderSwatch label={initials(c.item.name)} src={c.item.icon} title={c.item.name} size="md" />
        <div className="flex flex-col leading-tight">
          <span className={`text-xs font-bold tabular-nums ${winRateColor(c.winRate)}`}>{c.winRate}%</span>
          <span className="text-[10px] text-zinc-500 tabular-nums">{fmt(c.matches)}</span>
        </div>
      </div>
    );
  }

function MatchupCell({ matchup, role }: { matchup: Matchup; role: string }) {
  return (
    <Link
      href={`/lol/champions/${slugify(matchup.name)}/build/${role}`}
      className="flex flex-col items-center gap-1.5 rounded-lg bg-zinc-800/40 p-2 min-w-[96px] hover:bg-gradient-to-b hover:from-orange-700/25 hover:to-transparent transition-colors"
    >
      <PlaceholderSwatch
        label={initials(matchup.name)}
        shape="circle"
        src={matchup.icon}
        title={matchup.name}
        size="sm"
      />
      <span className="text-xs font-bold text-white truncate max-w-[80px] text-center">
        {matchup.name}
      </span>
      <span className={`text-[10px] font-bold tabular-nums ${winRateColor(matchup.winRate)}`}>
        {matchup.winRate}%
      </span>
      <span className="text-[9px] text-zinc-500 tabular-nums">
        {fmt(matchup.matches)} matches
      </span>
    </Link>
  );
}

function RuneBookmarkTabs({
  activeTab,
  onTabChange,
  keystone,
  firstItem,
  builds,
  patch,
  runes,
}: {
  activeTab: string;
  onTabChange: (tab: string) => void;
  keystone?: RuneOption;
  firstItem?: ItemRef;
  builds?: any[];
  patch?: string;
  runes?: any[];
}) {
  const tabs = [
    { id: "recommended", label: "Recommended" },
    ...(builds || []).map((b: any, i: number) => ({
      id: `alt-${i}`,
      label: `Build ${i + 2}`,
    })),
  ];

  return (
    <div className="flex items-end gap-1 mb-0 relative z-20">
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg text-xs font-black uppercase tracking-wider transition-all border-b-0 ${
              isActive
                ? "bg-zinc-800 text-white border-x border-t border-zinc-700/60 shadow-[0_-4px_12px_rgba(0,0,0,0.3)] pb-3 -mb-1"
                : "bg-zinc-900/60 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/40 border-x border-t border-transparent"
            }`}
          >
            <span className={isActive ? "text-orange-400" : ""}>{tab.label}</span>
            {tab.id === "recommended" ? (
              <>
                <PlaceholderSwatch
                  label={keystone?.id ?? "K"}
                  size="xs"
                  shape="circle"
                  src={keystone?.icon}
                  title={keystone?.name ?? "Keystone"}
                />
                <PlaceholderSwatch
                  label={initials(firstItem?.name ?? "I")}
                  size="xs"
                  src={firstItem?.icon}
                  title={firstItem?.name ?? "First item"}
                />
              </>
            ) : (
              <>
                <PlaceholderSwatch
                  label={String(builds?.[Number(tab.id.replace("alt-", ""))]?.keystone ?? "R")}
                  size="xs"
                  shape="circle"
                  src={
                    (() => {
                      const kp = runes?.find(
                        (r: any) => String(r.id) === String(builds?.[Number(tab.id.replace("alt-", ""))]?.keystone)
                      )?.icon_path;
                      return kp ? getRuneIconUrl(kp) : undefined;
                    })()
                  }
                  title="Keystone"
                />
                <PlaceholderSwatch
                  label="I"
                  size="xs"
                  src={
                    builds?.[Number(tab.id.replace("alt-", ""))]?.item_build?.[0]
                      ? `https://ddragon.leagueoflegends.com/cdn/${patch || "14.1"}/img/item/${
                          builds[Number(tab.id.replace("alt-", ""))].item_build[0]
                        }.png`
                      : undefined
                  }
                  title="First item"
                />
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}


export default function ChampionBuildPage() {
  const params = useParams<{ champion: string; role: string }>();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const champion = params.champion;
  const role = params.role;
  const roleLabel = ROLES.find((r) => r.id === role)?.label ?? role.toUpperCase();
  const requestedRank = searchParams.get("rank");
  const rankId = RANKS.some((rank) => rank.id === requestedRank)
    ? (requestedRank as string)
    : RANKS[0].id;

  const handleRankChange = (value: string) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.set("rank", value);
    router.push(`${pathname ?? "/"}?${nextParams.toString()}`, { scroll: false });
  };

  const [runes, setRunes] = useState<Rune[]>([]);
  const [trees, setTrees] = useState<RuneTree[]>([]);
  const [runesError, setRunesError] = useState(false);
  const [summonerSpells, setSummonerSpells] = useState<SpellRef[]>([]);
  const [activeRuneTab, setActiveRuneTab] = useState("recommended");

  const [buildData, setBuildData] = useState<BuildData | null>(null);
  const [selectedBuildIndex, setSelectedBuildIndex] = useState(0);
  const [matchupQuery, setMatchupQuery] = useState("");
  const [matchupResult, setMatchupResult] = useState<any>(null);
  const [matchupSuggestions, setMatchupSuggestions] = useState<{ id: number; name: string }[]>([]);
  useEffect(() => {
    if (!matchupQuery.trim()) { setMatchupSuggestions([]); setMatchupResult(null); return; }
    const q = matchupQuery.toLowerCase().replace(/[^a-z0-9]/g, '');
    const exactMatch = Object.values(CHAMPION_ID_TO_NAME).some(
      (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '') === q
    );
    if (exactMatch) { setMatchupSuggestions([]); } else {
      const suggestions = Object.entries(CHAMPION_ID_TO_NAME)
        .filter(([, name]) => name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(q))
        .slice(0, 8)
        .map(([id, name]) => ({ id: parseInt(id, 10), name }));
      setMatchupSuggestions(suggestions);
    }
    if (!buildData) return;
    const id = getChampionIdByName(matchupQuery.trim());
    if (!id) { setMatchupResult(null); return; }
    const load = async () => {
      try {
        const res = await fetch(`/api/lol/champions/${getChampionIdByName(champion)}/matchups?patch=14.1&queue=420&tier=ALL&role=${role === "top" ? "TOP" : role === "jungle" ? "JUNGLE" : role === "mid" ? "MIDDLE" : role === "adc" ? "ADC" : "SUPPORT"}`);
        if (!res.ok) { setMatchupResult(null); return; }
        const data = await res.json();
        const m = (Array.isArray(data) ? data : []).find((x: any) => x.enemy_champion_id === id);
        setMatchupResult(m || null);
      } catch {
        setMatchupResult(null);
      }
    };
    load();
  }, [matchupQuery, buildData, champion, role]);

  useEffect(() => {
    const loadBuild = async () => {
      try {
        const championId = getChampionIdByName(champion);
        if (!championId) throw new Error(`Unknown champion: ${champion}`);
        const versionsRes = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
        const versions = versionsRes.ok ? await versionsRes.json() : [];
        const patch = versions[0] || '14.1';
        const data = await fetchBuildData(championId, role, patch);
        setBuildData(data);
      } catch (e) {
        console.error("Failed to load build data:", e);
      }
    };
    loadBuild();
  }, [champion, role]);

  useEffect(() => {
    const loadRunes = async () => {
      try {
        const [runesRes, treesRes] = await Promise.all([
          fetch("/api/runes"),
          fetch("/api/trees"),
        ]);
        const runesData = runesRes.ok ? await runesRes.json() : [];
        const treesData = treesRes.ok ? await treesRes.json() : [];
        setRunes(Array.isArray(runesData) ? runesData : []);
        setTrees(Array.isArray(treesData) ? treesData : []);
        setRunesError(!runesRes.ok || !treesRes.ok);
      } catch {
        setRunes([]);
        setTrees([]);
        setSummonerSpells([]);
        setRunesError(true);
      }
    };
    loadRunes();
  }, []);

  useEffect(() => {
    if (!buildData) return;
    const spells = buildData.popularRunes?.summoner_spells?.length
      ? buildData.popularRunes.summoner_spells
      : (buildData as any)?.summonerSpellIds?.length
      ? (buildData as any).summonerSpellIds
      : [4, 14];
    if (!spells.length) return;
    const loadSpells = async () => {
      try {
        const ress = await Promise.all(spells.map((id: number) => fetch(`/api/summoner-spells/${id}`)));
        const data = await Promise.all(ress.map((r) => (r.ok ? r.json() : null)));
        setSummonerSpells(data.filter((s): s is SpellRef => s !== null && typeof s === "object"));
      } catch {
        setSummonerSpells([]);
      }
    };
    loadSpells();
  }, [buildData]);

  const treeMap = useMemo(
    () => Object.fromEntries(trees.map((t) => [t.id, t])) as Record<string, RuneTree>,
    [trees]
  );

  const buildTreeData = useCallback(
    (treeId: string, isSecondary = false, selectedIds: Set<number> = new Set()): {
      tree: string;
      treeIcon?: string;
      keystones: RuneOption[];
      rows: RuneOption[][];
    } => {
      const tree = treeMap[treeId];
      const grid = tree ? slotsToGrid(tree.slots) : [[], [], [], []];

      const runeById = Object.fromEntries(runes.map((r) => [r.id, r]));

      const rowOptions: RuneOption[][] = grid.map((row, rowIdx) => {
        const opts: RuneOption[] = [];
        let visibleColIdx = 0;
        for (const runeId of row) {
          if (!runeId) continue;
          const rune = runeById[runeId];
          if (!rune) continue;
          const isSelected = selectedIds.has(Number(runeId));
          opts.push({
            id: runeId,
            name: rune.name,
            selected: isSelected,
            icon: getRuneIconUrl(rune.icon_path),
          });
          visibleColIdx++;
        }
        return opts;
      });

      return {
        tree: tree ? tree.name : treeId,
        treeIcon: tree ? getTreeIconUrl(tree.icon_path) : undefined,
        keystones: rowOptions[0],
        rows: rowOptions.slice(1),
      };
    },
    [treeMap, runes]
  );

  const statShards = useMemo(() => {
    const tree = treeMap[STAT_SHARDS_TREE_ID];
    const grid = tree ? slotsToGrid(tree.slots) : [[], [], [], []];
    const runeById = Object.fromEntries(runes.map((r) => [r.id, r]));

    const rows: RuneOption[][] = grid.map((row, rowIdx) => {
      const opts: RuneOption[] = [];
      let visibleColIdx = 0;
        const rawShards = buildData?.popularRunes?.stat_shards;
        const selectedShardIds = (Array.isArray(rawShards) ? rawShards : (typeof rawShards === 'string' ? JSON.parse(rawShards) : [])).map(Number);
        const rowSelectedId = rowIdx > 0 ? selectedShardIds[rowIdx - 1] : undefined;
        for (const runeId of row) {
          if (!runeId) continue;
          const rune = runeById[runeId];
          if (!rune) continue;
          const isSelected = Number(runeId) === rowSelectedId;
        opts.push({
          id: runeId,
          name: rune.name,
          selected: isSelected,
          icon: getRuneIconUrl(rune.icon_path),
        });
        visibleColIdx++;
      }
      return opts;
    });

    return rows;
  }, [treeMap, runes, buildData]);

  const fallbackData: BuildData = {
    championName: champion,
    title: "",
    description: "",
    patch: "",
    tier: "",
    rank: "",
    winRate: 0,
    pickRate: 0,
    banRate: 0,
    matches: 0,
    abilities: [],
    runes: { winRate: 0, matches: 0, primary: { tree: "", keystones: [], rows: [] }, secondary: { tree: "", rows: [] }, shards: [] },
    summonerSpells: { winRate: 0, matches: 0, spells: [] },
    skills: { winRate: 0, matches: 0, priority: ["Q", "W", "E"], path: [] },
    items: { starting: { winRate: 0, matches: 0, items: [], note: "" }, core: { winRate: 0, matches: 0, items: [] }, boots: [], slots: [] },
    matchups: [],
    summonerSpellIds: [],
  };

  const data = buildData || fallbackData;

  const primaryTreeId = data.popularRunes?.primary_tree ? String(data.popularRunes.primary_tree) : DOMINATION_TREE_ID;
  const secondaryTreeId = data.popularRunes?.secondary_tree ? String(data.popularRunes.secondary_tree) : SORCERY_TREE_ID;

  const primaryRunes = useMemo(
    () => buildTreeData(primaryTreeId, false, new Set([
      ...(data.popularRunes?.keystone ? [data.popularRunes.keystone] : []),
      ...Object.values(typeof data.popularRunes?.primary_selections === 'string' ? JSON.parse(data.popularRunes.primary_selections) : (data.popularRunes?.primary_selections || {})),
    ].map(Number))),
    [buildTreeData, primaryTreeId, data.popularRunes]
  );
  const secondaryRunes = useMemo(
    () => {
      const secondarySelections = typeof data.popularRunes?.secondary_selections === 'string'
        ? JSON.parse(data.popularRunes.secondary_selections)
        : (data.popularRunes?.secondary_selections || {});
      const selectedIds = new Set(Object.values(secondarySelections).map(Number));
      return buildTreeData(secondaryTreeId, true, selectedIds as any);
    },
    [buildTreeData, secondaryTreeId, data.popularRunes]
  );

  const runesState = useMemo(
    () => ({
      winRate: data.runes.winRate,
      matches: data.runes.matches,
      primary: primaryRunes,
      secondary: secondaryRunes,
      shards: data.runes.shards,
    }),
    [data.runes, primaryRunes, secondaryRunes]
  );

  const abilityByKey = useMemo(
    () =>
      Object.fromEntries(
        (data.abilities || []).map((a) => [a.key, a])
      ) as Record<AbilityKey, Ability>,
    [data.abilities]
  );

  const safeAbility = (key: AbilityKey) =>
    abilityByKey[key] || ({ key, name: key } as Ability);

  const keystone = runesState.primary.keystones.find((k) => k.selected);
  const firstCoreItem = data.items.core.items[0];
  const altBuild = selectedBuildIndex > 0 ? data.alternativeBuilds?.[selectedBuildIndex - 1] : null;
  const displayCoreItems = altBuild
    ? (altBuild.item_build || []).slice(0, 3).map((id: number) => ({
        name: String(id),
        icon: `https://ddragon.leagueoflegends.com/cdn/${data.patch}/img/item/${id}.png`,
      }))
    : data.items.core.items;
  const displayKeystoneId = altBuild ? altBuild.keystone : keystone?.id;
  const toughest = data.matchups.filter((m) => m.type === "toughest");
  const easy = data.matchups.filter((m) => m.type === "easy");

  const tabs = [
    { label: "Build", href: `/lol/champions/${champion}/build/${role}`, active: true },
    { label: "ARAM", href: `/lol/champions/${champion}/aram`, active: false },
    { label: "Counters", href: `/lol/champions/${champion}/counter`, active: false },
    { label: "Leaderboards", href: `/lol/champions/${champion}/leaderboards`, active: false },
  ];

  const displayWinRate = matchupResult ? (matchupResult.win_rate ?? 0) : data.winRate;
  const displayMatches = matchupResult ? (matchupResult.games ?? 0) : data.matches;
  const stats = [
    { label: "Tier", value: data.tier, color: TIER_COLORS[data.tier] ?? "text-orange-400" },
    { label: "Win rate", value: `${displayWinRate}%`, color: winRateColor(displayWinRate) },
    { label: "Role", value: data.rank, color: "text-white" },
    { label: "Pick rate", value: `${data.pickRate}%`, color: "text-white" },
    { label: "Ban rate", value: `${data.banRate}%`, color: "text-white" },
    { label: "Matches", value: fmt(displayMatches), color: "text-white" },
  ];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:ital,wght@0,400;0,500;0,700;1,700&display=swap');
        .font-bebas { font-family: 'Bebas Neue', sans-serif; }
        body { font-family: 'DM Sans', sans-serif; }
      `}</style>

      <div className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-orange-500/30">
        <div className="fixed inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 right-0 w-[700px] h-[500px] bg-orange-500/[0.03] rounded-full blur-[180px]" />
          <div className="absolute bottom-0 left-0 w-[600px] h-[400px] bg-purple-600/[0.03] rounded-full blur-[160px]" />
        </div>

        <Navbar />

        <main className="relative max-w-7xl mx-auto px-4 sm:px-6">
          <div className="relative pt-10 pb-8">
            <div className="absolute inset-0 -mx-4 sm:-mx-6 rounded-2xl overflow-hidden opacity-90">
              {data.splash ? (
                <img src={data.splash} alt="" className="w-full h-full object-cover object-top" />
              ) : (
                <div className="w-full h-full bg-gradient-to-r from-zinc-900/90 via-orange-900/30 to-zinc-900/60" />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-zinc-950/70 to-zinc-950/50" />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/60 to-transparent" />
            </div>

            <div className="relative z-10">
              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-2 mb-6 text-[10px] font-black uppercase tracking-widest"
              >
                <Link
                  href="/lol"
                  className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-200 transition-colors group"
                >
                  <ChevronLeft className="w-3 h-3 group-hover:-translate-x-0.5 transition-transform" />
                  League of Legends
                </Link>
                <span className="text-zinc-700">/</span>
                <Link href="/lol/champions" className="text-zinc-400 hover:text-zinc-200 transition-colors">
                  Champions
                </Link>
                <span className="text-zinc-700">/</span>
                <span className="text-zinc-300">{data.championName}</span>
            </nav>

              <div className="flex items-start gap-5">
                <div className="rounded-xl ring-1 ring-orange-500/30 shadow-lg shadow-orange-500/10 shrink-0">
                  <PlaceholderSwatch
                    label={data.championName.slice(0, 2).toUpperCase()}
                    size="xl"
                    src={data.portrait}
                    title={data.championName}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <p className="text-[10px] font-black text-orange-500 uppercase tracking-[0.3em]">
                    Patch {data.patch}
                  </p>
                  <h1 className="font-bebas leading-none text-white tracking-wide drop-shadow-2xl text-6xl md:text-8xl">
                    {data.championName}
                  </h1>
                </div>
              </div>

              <div className="mt-4 pl-0">
                <h2 className="font-bebas text-2xl md:text-3xl text-zinc-400 tracking-wide">
                  {data.title}
                </h2>
                <p className="text-zinc-400 text-sm mt-2 max-w-md drop-shadow-lg">
                  {data.description}
                </p>
              </div>

              <div className="flex items-center gap-2.5 mt-4">
                {data.abilities.map((a) => (
                  <AbilityIcon key={a.key} ability={a} />
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-end gap-0">
            {tabs.map((t) => (
              <Link
                key={t.label}
                href={t.href}
                aria-current={t.active ? "page" : undefined}
                className={`px-4 py-2 text-xs font-black uppercase tracking-wider transition-colors border-b-2 ${
                  t.active
                    ? "text-orange-500 border-orange-500"
                    : "text-zinc-500 border-zinc-800 hover:text-zinc-300 hover:border-zinc-700"
                }`}
              >
                {t.label}
              </Link>
            ))}
          </div>

          <div className="py-5 border-b border-zinc-900 flex flex-wrap gap-4 items-center">
            <nav aria-label="Role" className="flex items-center gap-1">
              <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-white mr-2">
                <svg className="w-4 h-4 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                </svg>
                Filters
              </span>
              {ROLES.map((r) => {
                const isActive = r.id === role;
                return (
                  <Link
                    key={r.id}
                    href={`/lol/champions/${champion}/build/${r.id}`}
                    aria-current={isActive ? "page" : undefined}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-colors ${
                      isActive
                        ? "bg-orange-500 text-zinc-950 shadow-lg shadow-orange-500/20"
                        : "bg-zinc-900 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300"
                    }`}
                  >
                    {r.label}
                  </Link>
                );
              })}
            </nav>

            <div className="w-px h-5 bg-zinc-800" />

            <select
              value={rankId}
              onChange={(e) => handleRankChange(e.target.value)}
              aria-label="Rank"
              className="px-3 py-2 bg-zinc-900 rounded-lg text-xs font-black uppercase tracking-wider text-zinc-300 focus:outline-none focus:bg-zinc-800 transition-colors"
            >
              {RANKS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>

            <div className="relative">
            <div className={`flex items-center gap-2 px-3 py-2 bg-zinc-900 rounded-lg text-xs text-zinc-200 focus-within:bg-zinc-800 transition-colors w-40 ${matchupResult ? "border border-orange-500" : "border border-transparent"}`}>
              {matchupResult && (
                <img src={getChampionImage(String(matchupResult.enemy_champion_id))} alt="" className="w-5 h-5 rounded" />
              )}
              <input
                type="text"
                placeholder="vs. Champion..."
                value={matchupQuery}
                onChange={(e) => setMatchupQuery(e.target.value)}
                className="bg-transparent outline-none flex-1 text-zinc-200 placeholder-zinc-500 w-full"
              />
              {matchupQuery && (
                <button
                  type="button"
                  onClick={() => { setMatchupQuery(""); setMatchupResult(null); setMatchupSuggestions([]); }}
                  className="text-orange-500 hover:text-orange-400 transition-colors"
                >
                  ✕
                </button>
              )}
            </div>
              {matchupSuggestions.length > 0 && matchupQuery.trim() && (
                <div className="absolute top-full left-0 mt-1 bg-zinc-900 border border-zinc-700 rounded-lg overflow-hidden z-50 w-48">
                  {matchupSuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => { setMatchupQuery(s.name); setMatchupSuggestions([]); }}
                      className="flex items-center gap-2 w-full px-3 py-2 text-xs text-zinc-200 hover:bg-zinc-800 transition-colors"
                    >
                      <img src={getChampionImage(String(s.id))} alt={s.name} className="w-5 h-5 rounded" />
                      {s.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 md:grid-cols-6 gap-px bg-zinc-800/60 border border-zinc-800/60 rounded-xl overflow-hidden">
            {stats.map((s) => (
              <div key={s.label} className="bg-zinc-950/90 px-4 py-3 text-center">
                <p className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em]">{s.label}</p>
                <p className={`font-bebas text-4xl leading-none mt-1 tabular-nums ${s.color}`}>{s.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-5">
            <div className="grid grid-cols-1 xl:grid-cols-[2fr_1fr] gap-5 items-start">
              <div className="flex flex-col">
                <RuneBookmarkTabs
                  activeTab={selectedBuildIndex === 0 ? "recommended" : `alt-${selectedBuildIndex - 1}`}
                  onTabChange={(id) => {
                    if (id === "recommended") setSelectedBuildIndex(0);
                    else setSelectedBuildIndex(Number(id.replace("alt-", "")) + 1);
                  }}
                  keystone={keystone}
                  firstItem={firstCoreItem}
                  builds={data.alternativeBuilds}
                  patch={data.patch}
                  runes={runes}
                />
                <SectionCard
                  title={`${data.championName} Runes`}
                  subtitle={`${data.championName} ${roleLabel} Build`}
                  aside={<WinStat winRate={matchupResult ? (matchupResult.win_rate ?? 0) : runesState.winRate} matches={matchupResult ? (matchupResult.games ?? 0) : runesState.matches} />}
                  className="rounded-tl-none relative z-10"
                >
                  {runesError && (
                    <p className="text-xs text-red-400 mb-3">
                      Could not load runes from the database. Showing fallback data.
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-5 justify-items-center">
                    <div className="flex flex-col items-center">
                      <RuneTreeHeader
                        tree={runesState.primary.tree}
                        icon={runesState.primary.treeIcon}
                        accent
                      />
                      <RuneRow options={runesState.primary.keystones} size="lg" />
                      <div className="mt-3 pt-3 border-t border-zinc-800/50 flex flex-col gap-2.5">
                        {runesState.primary.rows.map((row, i) => (
                          <RuneRow key={i} options={row} />
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col items-center">
                      <RuneTreeHeader tree={runesState.secondary.tree} icon={runesState.secondary.treeIcon} />
                      <div className="flex flex-col gap-2.5">
                        {runesState.secondary.rows.map((row, i) => (
                          <RuneRow key={i} options={row} size="sm" />
                        ))}
                      </div>
                      <div className="mt-3 pt-3 border-t border-zinc-800/50 flex flex-col gap-2.5">
                        {statShards.some((row) => row.length > 0) && (
                          <>{statShards.map((row, i) => (
                            <RuneRow key={i} options={row} size="xs" />
                          ))}
                          </>
                        )}
                      </div>
                      <div className="mt-3 pt-3 border-t border-zinc-800/50 flex flex-col gap-2">
                        {runesState.shards.map((row, i) => (
                          <RuneRow key={i} options={row} size="xs" />
                        ))}
                      </div>
                    </div>
                  </div>
                </SectionCard>
              </div>

              <div className="flex flex-col gap-5">
                <SectionCard
                  title="Summoner Spells"
                  aside={
                    <WinStat winRate={data.summonerSpells.winRate} matches={data.summonerSpells.matches} />
                  }
                  className="max-w-sm mx-auto"
                >
                  <div className="flex items-center justify-center gap-3">
                    {summonerSpells.length > 0 ? (
                      summonerSpells.map((s) => (
                        <PlaceholderSwatch
                          key={s.id}
                          label={initials(s.name)}
                          src={spellIconSrc(s)}
                          title={s.name}
                          size="sm"
                        />
                      ))
                    ) : (
                      data.summonerSpells.spells.map((s) => (
                        <PlaceholderSwatch
                          key={s.name}
                          label={initials(s.name)}
                          src={s.icon}
                          title={s.name}
                          size="sm"
                        />
                      ))
                    )}
                  </div>
                </SectionCard>
              </div>
            </div>

            <SectionCard
              title="Toughest Matchups"
              subtitle={`These champions counter ${data.championName}`}
            >
              <div className="flex flex-wrap gap-3">
                {toughest.map((m) => (
                  <MatchupCell key={m.name} matchup={m} role={role} />
                ))}
              </div>
            </SectionCard>

            <SectionCard
              title="Easy Matchups"
              subtitle={`${data.championName} counters these champions`}
            >
              <div className="flex flex-wrap gap-3">
                {easy.map((m) => (
                  <MatchupCell key={m.name} matchup={m} role={role} />
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Skill Priority">
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_3fr] gap-6">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <SubLabel>Skill Priority</SubLabel>
                    <WinStat winRate={data.skills.winRate} matches={data.skills.matches} />
                  </div>
                  <div className="flex items-center gap-2">
                    {data.skills.priority.map((key, i) => (
                      <div key={key} className="flex items-center gap-2">
                        <AbilityIcon ability={safeAbility(key)} />
                        {i < data.skills.priority.length - 1 && (
                          <ChevronRight className="w-4 h-4 text-zinc-700" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <SubLabel>Skill path</SubLabel>
                    <p className="text-[10px] text-zinc-500">Most popular leveling order</p>
                  </div>
                  <div className="overflow-x-auto pb-1">
                    <div className="min-w-[460px] flex flex-col gap-1.5">
                      {data.skills.path.map((row) => (
                        <div key={row.key} className="flex items-center gap-2">
                          <AbilityIcon ability={safeAbility(row.key)} size="sm" />
                          <div className="flex-1 grid grid-cols-[repeat(18,minmax(0,1fr))] gap-1">
                            {Array.from({ length: 18 }, (_, i) => i + 1).map((lvl) => {
                              const on = row.levels.includes(lvl);
                              return (
                                <div
                                  key={lvl}
                                  className={`h-6 rounded flex items-center justify-center text-[10px] font-black tabular-nums ${
                                    on ? "bg-orange-500 text-zinc-950" : "bg-zinc-900 text-zinc-700"
                                  }`}
                                >
                                  {lvl}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Items">
              <div className="overflow-x-auto">
                <div className="flex items-stretch w-full gap-0">
                  <div className="flex-1 flex justify-center">
                    <ItemColumn
                      label="Starting"
                      note={data.items.starting.note}
                      stat={{ winRate: data.items.starting.winRate, matches: data.items.starting.matches }}
                      statBelow
                    >
                      {data.items.starting.items.map((it) => (
                        <ItemIcon key={it.name} item={it} />
                      ))}
                    </ItemColumn>
                  </div>

                  <Divider />

                  <div className="flex-1 flex justify-center">
                    <ItemColumn
                      label="Core"
                      stat={{ winRate: data.items.core.winRate, matches: data.items.core.matches }}
                      statBelow
                    >
                      <div className="flex items-center gap-1.5">
                        {displayCoreItems.map((it: any, i: number) => (
                          <div key={it.name ?? i} className="flex items-center gap-1.5">
                            <ItemIcon item={it} />
                            {i < displayCoreItems.length - 1 && (
                              <ArrowRight className="w-3 h-3 text-zinc-700 shrink-0" />
                            )}
                          </div>
                        ))}
                      </div>
                    </ItemColumn>
                  </div>

                  <Divider />

                  <div className="flex justify-center">
                    <ItemColumn label="Boots">
                      <div className="flex items-center gap-2">
                        {data.items.boots.map((c) => (
                          <ItemChoiceCell key={c.item.name} choice={c} />
                        ))}
                      </div>
                    </ItemColumn>
                  </div>

                  {data.items.slots.map((slot) => (
                    <div key={slot.label} className="flex-1 flex justify-center">
                      <div className="flex items-center gap-0">
                        <Divider />
                        <ItemColumn label={slot.label}>
                          <div className="flex flex-col gap-3 w-full">
                            {slot.choices.map((c) => (
                              <ItemChoiceCell key={c.item.name} choice={c} />
                            ))}
                          </div>
                        </ItemColumn>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </SectionCard>
          </div>

          {data.roleQuest && (
            <SectionCard title="Role Quest" subtitle={data.roleQuest.blurb} className="my-5">
              <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-6">
                <div>
                  <div className="flex items-end gap-3 mb-4">
                    <p className="font-bebas text-5xl text-white tabular-nums leading-none">
                      {fmt(data.roleQuest.totalPoints)}
                    </p>
                    <p className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em] pb-1">
                      Total points
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {data.roleQuest.points.map((p) => (
                      <div
                        key={p.label}
                        className="rounded-lg bg-zinc-900/60 border border-zinc-800/60 px-3 py-2"
                      >
                        <SubLabel>{p.label}</SubLabel>
                        <p className="text-lg font-bold text-white tabular-nums">{p.value}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <SubLabel>Role rewards</SubLabel>
                  <div className="flex items-center gap-4 mt-3">
                    <PlaceholderSwatch
                      label={data.championName.slice(0, 2).toUpperCase()}
                      size="lg"
                      shape="circle"
                      src={data.portrait}
                      title={data.championName}
                    />
                    <div>
                      <p className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em]">
                        Completion goal
                      </p>
                      <p className="font-bebas text-4xl text-orange-500 tabular-nums leading-none mt-1">
                        {data.roleQuest.goalTime}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-zinc-400 mt-3 leading-relaxed">{data.roleQuest.reward}</p>
                </div>
              </div>
            </SectionCard>
          )}

          <div className="my-5">
            <LolBanner />
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}
