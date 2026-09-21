"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import { getRuneIconUrl, getTreeIconUrl, type Rune, type RuneTree } from "@/lib/lol/runes";
import { slotsToGrid } from "@/lib/runes-utils";
import { getSummonerSpellIconUrl } from "@/lib/summoner-spell";
import { getChampionImage } from "@/lib/lol/lolfunctions";
import { getChampionIdByName } from "@/lib/champion-data";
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
  roleQuest?: {
    blurb: string;
    totalPoints: number;
    points: { label: string; value: number }[];
    goalTime: string;
    reward: string;
  };
}

const choice = (name: string, winRate: number, matches: number): ItemChoice => ({
  item: { name },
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

function getMockBuild(champion: string, roleId: string, rankId: string): BuildData {
  const displayName = champion.charAt(0).toUpperCase() + champion.slice(1);
  const roleLabel = ROLES.find((r) => r.id === roleId)?.label ?? roleId.toUpperCase();
  const rankLabel = RANKS.find((r) => r.id === rankId)?.label ?? RANKS[0].label;

  return {
    championName: displayName,
    title: `${roleLabel} Build, ${rankLabel}`,
    description: `Highest win rate ${displayName} ${roleLabel} build: runes, skill order, and items from ${rankLabel} matches this patch.`,
    portrait: getChampionImage(String(getChampionIdByName(displayName) ?? "")),
    splash: getSplashArtUrl(champion),
    patch: "25.19",
    tier: "S",
    rank: "4 / 57",
    winRate: 51.4,
    pickRate: 8.2,
    banRate: 12.7,
    matches: 88214,
    abilities: [
      { key: "P", name: "Passive" },
      { key: "Q", name: "Ability Q" },
      { key: "W", name: "Ability W" },
      { key: "E", name: "Ability E" },
      { key: "R", name: "Ultimate" },
    ],
    runes: {
      winRate: 52.1,
      matches: 52553,
      primary: { tree: "Domination", keystones: [], rows: [] },
      secondary: { tree: "Sorcery", rows: [] },
      shards: [],
    },
    summonerSpells: {
      spells: [{ name: "Flash" }, { name: "Ignite" }],
      winRate: 51.9,
      matches: 92416,
    },
    skills: {
      priority: ["Q", "E", "W"],
      winRate: 54.5,
      matches: 1735,
      path: [
        { key: "Q", levels: [1, 5, 7, 8, 9] },
        { key: "W", levels: [2, 4, 10, 12, 13] },
        { key: "E", levels: [3, 14, 15, 17, 18] },
        { key: "R", levels: [6, 11, 16] },
      ],
    },
    items: {
      starting: {
        items: [{ name: "Doran's Ring" }, { name: "Health Potion" }],
        winRate: 53.4,
        matches: 10524,
        note: "Best for most matchups",
      },
      core: {
        items: [{ name: "Core Item 1" }, { name: "Core Item 2" }, { name: "Core Item 3" }],
        winRate: 55.1,
        matches: 470,
      },
      boots: [choice("Sorcerer's Shoes", 53.8, 6120), choice("Ionian Boots", 52.4, 2210)],
      slots: [
        {
          label: "Fourth item",
          choices: [
            choice("Fourth Item A", 56.4, 2286),
            choice("Fourth Item B", 71.3, 310),
            choice("Fourth Item C", 54.2, 198),
          ],
        },
        {
          label: "Fifth item",
          choices: [
            choice("Fifth Item A", 72.9, 203),
            choice("Fifth Item B", 55.9, 951),
            choice("Fifth Item C", 56.2, 338),
          ],
        },
        {
          label: "Sixth item",
          choices: [
            choice("Sixth Item A", 55.6, 270),
            choice("Sixth Item B", 61.7, 81),
            choice("Sixth Item C", 63.0, 54),
          ],
        },
      ],
    },
    matchups: [
      withChampionIcon({ name: "Yasuo", winRate: 43.4, matches: 4812, type: "toughest" }),
      withChampionIcon({ name: "Zed", winRate: 44.8, matches: 3971, type: "toughest" }),
      withChampionIcon({ name: "Ahri", winRate: 45.1, matches: 5654, type: "toughest" }),
      withChampionIcon({ name: "Garen", winRate: 46.0, matches: 1204, type: "toughest" }),
      withChampionIcon({ name: "Katarina", winRate: 46.9, matches: 2188, type: "toughest" }),
      withChampionIcon({ name: "Lux", winRate: 60.3, matches: 5502, type: "easy" }),
      withChampionIcon({ name: "Yunara", winRate: 58.6, matches: 1503, type: "easy" }),
      withChampionIcon({ name: "Vi", winRate: 57.2, matches: 2260, type: "easy" }),
      withChampionIcon({ name: "Jinx", winRate: 56.4, matches: 987, type: "easy" }),
      withChampionIcon({ name: "Caitlyn", winRate: 55.7, matches: 1341, type: "easy" }),
    ],
    roleQuest: {
      blurb: `Extra power for the late game as ${displayName} in ${roleLabel}.`,
      totalPoints: 1350,
      points: [
        { label: "Kills", value: 15 },
        { label: "Minions", value: 1.5 },
        { label: "Plates", value: 20 },
        { label: "Towers", value: 25 },
        { label: "Epic monsters", value: 30 },
      ],
      goalTime: "12:25",
      reward:
        "Completing this quest grants a flat amount of gold, increased gold from minions and champion takedowns, and an effective 7th item slot.",
    },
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
}: {
  activeTab: string;
  onTabChange: (tab: string) => void;
  keystone?: RuneOption;
  firstItem?: ItemRef;
}) {
  const tabs = [
    { id: "recommended", label: "Recommended" },
    { id: "ad", label: "AD" },
    { id: "onhit", label: "On Hit" },
    { id: "tank", label: "Tank" },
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
                <PlaceholderSwatch label="R" size="xs" shape="circle" title="Rune" dimmed />
                <PlaceholderSwatch label="I" size="xs" title="Item" dimmed />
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

  const data = useMemo(() => getMockBuild(champion, role, rankId), [champion, role, rankId]);

  useEffect(() => {
    const loadRunes = async () => {
      try {
        const [runesRes, treesRes, spell4Res, spell14Res] = await Promise.all([
          fetch("/api/runes"),
          fetch("/api/trees"),
          fetch("/api/summoner-spells/4"),
          fetch("/api/summoner-spells/14"),
        ]);
        const runesData = runesRes.ok ? await runesRes.json() : [];
        const treesData = treesRes.ok ? await treesRes.json() : [];
        const spell4Data = spell4Res.ok ? await spell4Res.json() : null;
        const spell14Data = spell14Res.ok ? await spell14Res.json() : null;
        setRunes(Array.isArray(runesData) ? runesData : []);
        setTrees(Array.isArray(treesData) ? treesData : []);
        setSummonerSpells(
          [spell4Data, spell14Data].filter(
            (s): s is SpellRef => s !== null && typeof s === "object"
          )
        );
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

  const treeMap = useMemo(
    () => Object.fromEntries(trees.map((t) => [t.id, t])) as Record<string, RuneTree>,
    [trees]
  );

  const buildTreeData = useCallback(
    (treeId: string, isSecondary = false): {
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
          const isSelected = isSecondary
            ? (rowIdx === 1 && visibleColIdx === 2) || (rowIdx === 2 && visibleColIdx === 2)
            : visibleColIdx < 1;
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

  const primaryRunes = useMemo(
    () => buildTreeData(DOMINATION_TREE_ID, false),
    [buildTreeData]
  );
  const secondaryRunes = useMemo(
    () => buildTreeData(SORCERY_TREE_ID, true),
    [buildTreeData]
  );

  const statShards = useMemo(() => {
    const tree = treeMap[STAT_SHARDS_TREE_ID];
    const grid = tree ? slotsToGrid(tree.slots) : [[], [], [], []];
    const runeById = Object.fromEntries(runes.map((r) => [r.id, r]));

    const rows: RuneOption[][] = grid.map((row) => {
      const opts: RuneOption[] = [];
      for (const runeId of row) {
        if (!runeId) continue;
        const rune = runeById[runeId];
        if (!rune) continue;
        opts.push({
          id: runeId,
          name: rune.name,
          selected: false,
          icon: getRuneIconUrl(rune.icon_path),
        });
      }
      return opts;
    });

    return rows.map((row, rowIdx) => {
      if (row.length === 0) return row;
      return row.map((opt, colIdx) => ({
        ...opt,
        selected: colIdx === rowIdx || (rowIdx === 3 && colIdx === 2),
      }));
    });
  }, [treeMap, runes]);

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
    () => Object.fromEntries(data.abilities.map((a) => [a.key, a])) as Record<AbilityKey, Ability>,
    [data.abilities]
  );

  const keystone = runesState.primary.keystones.find((k) => k.selected);
  const firstCoreItem = data.items.core.items[0];
  const toughest = data.matchups.filter((m) => m.type === "toughest");
  const easy = data.matchups.filter((m) => m.type === "easy");

  const tabs = [
    { label: "Build", href: `/lol/champions/${champion}/build/${role}`, active: true },
    { label: "ARAM", href: `/lol/champions/${champion}/aram`, active: false },
    { label: "Counters", href: `/lol/champions/${champion}/counter`, active: false },
    { label: "Leaderboards", href: `/lol/champions/${champion}/leaderboards`, active: false },
  ];

  const stats = [
    { label: "Tier", value: data.tier, color: TIER_COLORS[data.tier] ?? "text-orange-400" },
    { label: "Win rate", value: `${data.winRate}%`, color: winRateColor(data.winRate) },
    { label: "Rank", value: data.rank, color: "text-white" },
    { label: "Pick rate", value: `${data.pickRate}%`, color: "text-white" },
    { label: "Ban rate", value: `${data.banRate}%`, color: "text-white" },
    { label: "Matches", value: fmt(data.matches), color: "text-white" },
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
                  activeTab={activeRuneTab}
                  onTabChange={setActiveRuneTab}
                  keystone={keystone}
                  firstItem={firstCoreItem}
                />
                <SectionCard
                  title={`${data.championName} Runes`}
                  subtitle={`${data.championName} ${roleLabel} Build`}
                  aside={<WinStat winRate={runesState.winRate} matches={runesState.matches} />}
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
                        <AbilityIcon ability={abilityByKey[key]} />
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
                          <AbilityIcon ability={abilityByKey[row.key]} size="sm" />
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
                        {data.items.core.items.map((it, i) => (
                          <div key={it.name} className="flex items-center gap-1.5">
                            <ItemIcon item={it} />
                            {i < data.items.core.items.length - 1 && (
                              <ArrowRight className="w-3 h-3 text-zinc-700 shrink-0" />
                            )}
                          </div>
                        ))}
                      </div>
                    </ItemColumn>
                  </div>

                  <Divider />

                  <div className="flex-1 flex justify-center">
                    <ItemColumn label="Boots">
                      <div className="flex flex-col gap-3 w-full">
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