export interface Member {
  account: string;
  displayName: string;
  maskedName: string;
  tier: string;
  cardNo: string;
  points: number;
  verified18: boolean;
  birthDateRoc: string;
}

export interface JackpotPhoto {
  id: string;
  title: string;
  machineCode: string;
  gameName: string;
  zone: string;
  multiplier: string;
  winScore: string;
  winnerMask: string;
  winnerAccount: string;
  capturedAt: string;
  thumbUrl: string;
  fullUrl: string;
  width: number;
  height: number;
}

export interface JackpotVideo {
  id: string;
  title: string;
  machineCode: string;
  gameName: string;
  zone: string;
  multiplier: string;
  winScore: string;
  winnerMask: string;
  winnerAccount: string;
  capturedAt: string;
  durationSec: number;
  fileSizeKb: number;
  posterUrl: string;
  videoUrl: string;
}

export interface EventRosterEntry {
  rank: number;
  account: string;
  maskedAccount: string;
  winnerMask: string;
  metric: string;
  reward: string;
  status: string;
}

export interface SpecialEvent {
  id: string;
  title: string;
  tag: string;
  status: string;
  period: string;
  summary: string;
  totalSlots: number;
  updatedAt: string;
  entries: EventRosterEntry[];
}

export interface LimitedEvent {
  id: string;
  title: string;
  tag: string;
  status: string;
  startsAt: string;
  endsAt: string;
  ruleBrief: string;
  entries: EventRosterEntry[];
}

export interface RaffleWinner {
  id: string;
  session: string;
  drawDate: string;
  tier: string;
  prizeName: string;
  ticketNo: string;
  account: string;
  maskedAccount: string;
  winnerMask: string;
  claimed: boolean;
}

export interface MemberPrize {
  id: string;
  account: string;
  source: string;
  eventTitle: string;
  prizeName: string;
  valueDesc: string;
  status: "unclaimed" | "claimed";
  earnedAt: string;
  expiresAt?: string;
  claimedAt?: string;
  claimCode: string;
  counterStaff?: string;
  counterNote?: string;
}

export interface BootstrapPayload {
  version: number;
  serverTime: string;
  member: Member;
  jackpotPhotos: JackpotPhoto[];
  jackpotVideos: JackpotVideo[];
  specialEvents: SpecialEvent[];
  limitedEvents: LimitedEvent[];
  raffleWinners: RaffleWinner[];
  myPrizes: {
    total: number;
    unclaimed: number;
    claimed: number;
    items: MemberPrize[];
  };
}

export type TabKey = "jackpots" | "events" | "raffle" | "prizes";
export type JackpotSubTab = "photos" | "videos";
export type EventSubTab = "special" | "limited";
export type PrizeFilter = "all" | "unclaimed" | "claimed";

export interface SyncMetrics {
  lastLatencyMs: number;
  lastStatus: "cached" | "304" | "200" | "offline";
  lastSyncAt: string;
  sseState: "connected" | "paused-hidden" | "eco-off" | "disconnected";
  ecoMode: boolean;
}
