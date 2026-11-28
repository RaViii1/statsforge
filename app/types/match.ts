// Basic Riot match types (minimal)
export interface MatchDTO {
  metadata: { matchId: string; participants: string[] };
  info: {
    gameCreation: number;
    gameDuration: number;
    gameVersion: string;
    queueId: number;
    gameMode: string;
    teams: Array<{ teamId: number; win: boolean; objectives?: any; bans?: any[] }>;
    participants: ParticipantDTO[];
    platformId?: string;
  };
}

export interface ParticipantDTO {
  puuid: string;
  summonerId?: string;
  teamId: number;
  teamPosition?: string;
  championId: number;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  totalDamageDealt: number;
  totalDamageDealtToChampions: number;
  damageTaken: number;
  goldEarned: number;
  goldSpent: number;
  totalMinionsKilled: number;
  neutralMinionsKilled: number;
  champLevel: number;
  visionScore: number;
  item0: number; item1: number; item2: number; item3: number; item4: number; item5: number; item6: number;
  perks?: any;
  summoner1Id: number;
  summoner2Id: number;
  timeCCingOthers?: number;
  longestTimeSpentLiving?: number;
}
