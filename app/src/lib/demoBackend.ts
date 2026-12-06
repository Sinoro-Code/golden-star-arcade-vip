import type { BootstrapPayload, Member, MemberPrize } from "./types";
import { validateAccount, validatePassword } from "./validation";

const DEMO_CLAIMED_KEY = "gs_demo_claimed_ids_v1";
const DEMO_MEMBER_KEY = "gs_demo_session_member_v1";

const RANDOM_NAMES = [
  "林柏宇",
  "陳雅萱",
  "張家豪",
  "王冠廷",
  "李佳穎",
  "黃志明",
  "吳佩珊",
  "劉承翰",
  "蔡宜庭",
  "鄭宇翔",
  "許峻瑋",
  "謝欣怡",
  "楊宗翰",
  "周語彤",
  "賴彥廷",
  "林詩涵",
];

const RANDOM_TIERS = ["黑金 VIP", "鑽石 VIP", "星級會員"];

function maskDisplayName(name: string): string {
  if (name.length <= 1) return name;
  return `${name.slice(0, 1)}＊${name.slice(-1)}`;
}

function maskAccount(acct: string): string {
  if (acct.length <= 4) return acct;
  return `${acct.slice(0, 2)}****${acct.slice(-2)}`;
}

function buildRandomMember(account: string): Member {
  const name = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
  const tier = RANDOM_TIERS[Math.floor(Math.random() * RANDOM_TIERS.length)];
  const parsed = validateAccount(account);
  const points = 35000 + Math.floor(Math.random() * 220000);
  return {
    account,
    displayName: name,
    maskedName: maskDisplayName(name),
    tier,
    cardNo: `GS-VIP-${account.slice(-4)}`,
    points,
    verified18: true,
    birthDateRoc: parsed.summary || "VIP 會員",
  };
}

function loadSessionMember(account: string): Member | null {
  try {
    const raw = localStorage.getItem(DEMO_MEMBER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Member;
    if (parsed && parsed.account === account && parsed.displayName) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveSessionMember(member: Member): void {
  try {
    localStorage.setItem(DEMO_MEMBER_KEY, JSON.stringify(member));
  } catch {
    // Ignore storage errors
  }
}

function getClaimedMap(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(DEMO_CLAIMED_KEY) || "{}") as Record<
      string,
      string
    >;
  } catch {
    return {};
  }
}

function saveClaimedMap(map: Record<string, string>): void {
  localStorage.setItem(DEMO_CLAIMED_KEY, JSON.stringify(map));
}

function fmtDateTime(d: Date): string {
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fmtDate(d: Date): string {
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
}

export function demoLogin(
  account: string,
  password: string
): { token: string; member: Member } {
  const acctCheck = validateAccount(account);
  if (!acctCheck.valid) {
    throw new Error(acctCheck.error || "帳號格式無效");
  }
  const pwdCheck = validatePassword(password);
  if (!pwdCheck.valid) {
    throw new Error(pwdCheck.error || "密碼格式無效");
  }

  const member = buildRandomMember(account);
  saveSessionMember(member);
  return {
    token: `demo.${account}`,
    member,
  };
}

export function demoAccountFromToken(token: string): string | null {
  if (!token.startsWith("demo.")) return null;
  const acct = token.slice(5);
  return /^[0-9]{8,9}$/.test(acct) ? acct : null;
}

function buildPrizesForAccount(
  acct: string,
  now: Date,
  claimedMap: Record<string, string>
): MemberPrize[] {
  const addMin = (m: number) => new Date(now.getTime() + m * 60_000);
  const addDay = (d: number) => new Date(now.getTime() + d * 86_400_000);
  const prefix = acct.slice(0, 4);

  const raw: MemberPrize[] = [
    {
      id: "pz-1",
      account: acct,
      source: "摸彩中獎",
      eventTitle: "第 115-12 期週六大摸彩・貳獎",
      prizeName: "黃金福氣招財金元寶 5 分",
      valueDesc: "市價約 NT$6,800（券號 GS-120419）",
      status: "unclaimed",
      earnedAt: fmtDateTime(addMin(-360)),
      expiresAt: `${fmtDate(addDay(14))} 23:59`,
      claimCode: `GS-${prefix}-419A`,
    },
    {
      id: "pz-2",
      account: acct,
      source: "特殊活動",
      eventTitle: "12 月黑金 VIP 滿額回饋第 2 名",
      prizeName: "5,000 分回饋券 + VIP 雙人餐飲",
      valueDesc: "現場櫃台直接核銷入卡",
      status: "unclaimed",
      earnedAt: fmtDateTime(addMin(-20)),
      expiresAt: `${fmtDate(addDay(7))} 23:59`,
      claimCode: `GS-${prefix}-772B`,
    },
    {
      id: "pz-3",
      account: acct,
      source: "機台大獎加碼",
      eventTitle: "百倍爆機榮譽殿堂・A-08 x1,200 倍",
      prizeName: "爆機榮譽加碼 3,000 分",
      valueDesc: "已由巡場主管複核完成",
      status: "unclaimed",
      earnedAt: fmtDateTime(addMin(-38)),
      expiresAt: `${fmtDate(addDay(3))} 23:59`,
      claimCode: `GS-${prefix}-120C`,
    },
    {
      id: "pz-4",
      account: acct,
      source: "摸彩中獎",
      eventTitle: "第 115-12 期週六大摸彩・幸運獎",
      prizeName: "1,000 分開分禮券",
      valueDesc: "券號 GS-120155",
      status: "claimed",
      earnedAt: fmtDateTime(addMin(-360)),
      claimedAt: fmtDateTime(addMin(-240)),
      claimCode: `GS-${prefix}-155D`,
      counterStaff: "一樓櫃台 #02（小美）",
      counterNote: "已核對會員卡與身分證末四碼並入點",
    },
    {
      id: "pz-5",
      account: acct,
      source: "摸彩中獎",
      eventTitle: "第 115-11 期月度加碼抽・貳獎",
      prizeName: "5,000 分 VIP 彩金券",
      valueDesc: "券號 GS-110602",
      status: "claimed",
      earnedAt: fmtDateTime(addDay(-7)),
      claimedAt: fmtDateTime(addDay(-6)),
      claimCode: `GS-${prefix}-602E`,
      counterStaff: "貴賓室專屬櫃台 #01",
      counterNote: "本人親領簽收完畢",
    },
  ];

  return raw.map((p) => {
    const claimedAt = claimedMap[`${acct}:${p.id}`];
    if (claimedAt && p.status === "unclaimed") {
      return {
        ...p,
        status: "claimed" as const,
        claimedAt,
        counterStaff: "一樓貴賓櫃台（現場即時核銷）",
        counterNote: "已核驗會員資格與核銷碼",
      };
    }
    return p;
  });
}

export function demoBootstrap(token: string): BootstrapPayload {
  const acct = demoAccountFromToken(token);
  if (!acct) {
    throw new Error("UNAUTHORIZED");
  }
  let member = loadSessionMember(acct);
  if (!member) {
    member = buildRandomMember(acct);
    saveSessionMember(member);
  }

  const now = new Date();
  const claimedMap = getClaimedMap();
  const addMin = (m: number) => new Date(now.getTime() + m * 60_000);
  const addDay = (d: number) => new Date(now.getTime() + d * 86_400_000);
  const maskedAcct = maskAccount(acct);
  const winnerLabel = `${member.maskedName} (****${acct.slice(-2)})`;

  const prizes = buildPrizesForAccount(acct, now, claimedMap);
  const unclaimed = prizes.filter((p) => p.status === "unclaimed").length;
  const claimed = prizes.length - unclaimed;
  const claimedPrizeNames = new Set(
    prizes.filter((p) => p.status === "claimed").map((p) => p.prizeName)
  );

  return {
    version: Object.keys(claimedMap).length + 1,
    serverTime: now.toISOString(),
    member,
    jackpotPhotos: [
      {
        id: "jp-p-101",
        title: "皇冠盛世 GRAND JACKPOT 爆彩實拍",
        machineCode: "A-08",
        gameName: "金皇冠盛世 Slot",
        zone: "VIP 貴賓Ａ區",
        multiplier: "x1,200 倍",
        winScore: "388,800 分",
        winnerMask: winnerLabel,
        winnerAccount: acct,
        capturedAt: fmtDateTime(addMin(-38)),
        thumbUrl: "./media/jackpot_slot_grand_thumb.webp",
        fullUrl: "./media/jackpot_slot_grand.webp",
        width: 1280,
        height: 720,
      },
      {
        id: "jp-p-102",
        title: "黃金錦鯉寶箱全場彩金捕獲",
        machineCode: "F-12",
        gameName: "深海龍王捕魚機",
        zone: "多人捕魚Ｂ區",
        multiplier: "x500 倍",
        winScore: "250,000 分",
        winnerMask: "陳＊萱 (****02)",
        winnerAccount: "75061802",
        capturedAt: fmtDateTime(addMin(-120)),
        thumbUrl: "./media/jackpot_fishing_boss_thumb.webp",
        fullUrl: "./media/jackpot_fishing_boss.webp",
        width: 1280,
        height: 720,
      },
      {
        id: "jp-p-103",
        title: "週末 VIP 貴賓廳現場開獎頒獎",
        machineCode: "STAGE-01",
        gameName: "週六高階摸彩頭獎現場",
        zone: "一樓貴賓兌獎中心",
        multiplier: "頭獎特賞",
        winScore: "勞力士／黃金紀念幣",
        winnerMask: "王＊誠 (****05)",
        winnerAccount: "78091205",
        capturedAt: fmtDateTime(addMin(-360)),
        thumbUrl: "./media/jackpot_raffle_hall_thumb.webp",
        fullUrl: "./media/jackpot_raffle_hall.webp",
        width: 1280,
        height: 720,
      },
      {
        id: "jp-p-104",
        title: "雷霆戰神連爆免費局 15 連莊",
        machineCode: "A-19",
        gameName: "金皇冠盛世 Slot",
        zone: "VIP 貴賓Ａ區",
        multiplier: "x840 倍",
        winScore: "218,400 分",
        winnerMask: "張＊豪 (****01)",
        winnerAccount: "92031501",
        capturedAt: fmtDateTime(addMin(-840)),
        thumbUrl: "./media/jackpot_slot_grand_thumb.webp",
        fullUrl: "./media/jackpot_slot_grand.webp",
        width: 1280,
        height: 720,
      },
    ],
    jackpotVideos: [
      {
        id: "jp-v-201",
        title: "【實錄】A-08 皇冠盛世 x1200 倍 GRAND 爆機瞬間",
        machineCode: "A-08",
        gameName: "金皇冠盛世 Slot",
        zone: "VIP 貴賓Ａ區",
        multiplier: "x1,200 倍",
        winScore: "388,800 分",
        winnerMask: winnerLabel,
        winnerAccount: acct,
        capturedAt: fmtDateTime(addMin(-35)),
        durationSec: 6,
        fileSizeKb: 152,
        posterUrl: "./media/jackpot_slot_grand_thumb.webp",
        videoUrl: "./media/jackpot_slot_clip.mp4",
      },
      {
        id: "jp-v-202",
        title: "【實錄】F-12 黃金錦鯉王連環爆分 25 萬分",
        machineCode: "F-12",
        gameName: "深海龍王捕魚機",
        zone: "多人捕魚Ｂ區",
        multiplier: "x500 倍",
        winScore: "250,000 分",
        winnerMask: "陳＊萱 (****02)",
        winnerAccount: "75061802",
        capturedAt: fmtDateTime(addMin(-120)),
        durationSec: 6,
        fileSizeKb: 144,
        posterUrl: "./media/jackpot_fishing_boss_thumb.webp",
        videoUrl: "./media/jackpot_fishing_clip.mp4",
      },
    ],
    specialEvents: [
      {
        id: "se-01",
        title: "12 月黑金 VIP 滿額回饋入圍名單",
        tag: "VIP 專屬",
        status: "領獎中",
        period: "115/12/01 – 115/12/15",
        summary: "當月累計有效開分達標前 10 名會員，憑核銷碼至一樓櫃台領取加碼禮遇。",
        totalSlots: 10,
        updatedAt: fmtDateTime(addMin(-20)).slice(-5),
        entries: [
          { rank: 1, account: "75061802", maskedAccount: "75****02", winnerMask: "陳＊萱", metric: "累計 185,000 分", reward: "純金紀念牌 1 錢 + 8,800 分", status: "已達標" },
          { rank: 2, account: acct, maskedAccount: maskedAcct, winnerMask: member.maskedName, metric: "累計 142,600 分", reward: "5,000 分回饋券 + VIP 餐飲", status: claimedMap[`${acct}:pz-2`] ? "已領取" : "待領取" },
          { rank: 3, account: "79042103", maskedAccount: "79****03", winnerMask: "黃＊銘", metric: "累計 118,200 分", reward: "3,000 分回饋券", status: "已領取" },
          { rank: 4, account: "84110804", maskedAccount: "84****04", winnerMask: "吳＊廷", metric: "累計 96,500 分", reward: "2,000 分回饋券", status: "待領取" },
          { rank: 5, account: "92031501", maskedAccount: "92****01", winnerMask: "張＊豪", metric: "累計 84,000 分", reward: "1,500 分回饋券", status: "待領取" },
        ],
      },
      {
        id: "se-02",
        title: "百倍爆機榮譽殿堂名單",
        tag: "機台彩金",
        status: "已公布",
        period: "本週累計",
        summary: "單局開出 500 倍以上大獎且經現場人員核實留影之會員榮譽名單。",
        totalSlots: 8,
        updatedAt: fmtDateTime(addMin(-50)).slice(-5),
        entries: [
          { rank: 1, account: acct, maskedAccount: maskedAcct, winnerMask: member.maskedName, metric: "A-08 / x1,200 倍", reward: "爆機榮譽徽章 + 3,000 分", status: claimedMap[`${acct}:pz-3`] ? "已領取" : "待領取" },
          { rank: 2, account: "92031501", maskedAccount: "92****01", winnerMask: "張＊豪", metric: "A-19 / x840 倍", reward: "1,800 分加碼金", status: "已領取" },
          { rank: 3, account: "75061802", maskedAccount: "75****02", winnerMask: "陳＊萱", metric: "F-12 / x500 倍", reward: "1,200 分加碼金", status: "已領取" },
        ],
      },
    ],
    limitedEvents: [
      {
        id: "le-01",
        title: "黃金三小時極速積分衝刺賽",
        tag: "限時進行中",
        status: "進行中",
        startsAt: addMin(-45).toISOString(),
        endsAt: addMin(135).toISOString(),
        ruleBrief: "活動結束時前三名直接贈送限時紅利，免填表自動入帳至「我的獎項」。",
        entries: [
          { rank: 1, account: acct, maskedAccount: maskedAcct, winnerMask: member.maskedName, metric: "48,920 積分", reward: "限時頭賞 6,600 分", status: "領先中" },
          { rank: 2, account: "75061802", maskedAccount: "75****02", winnerMask: "陳＊萱", metric: "46,150 積分", reward: "限時貳賞 3,600 分", status: "追趕中" },
          { rank: 3, account: "81072206", maskedAccount: "81****06", winnerMask: "周＊翔", metric: "39,800 積分", reward: "限時參賞 1,800 分", status: "在榜內" },
          { rank: 4, account: "92031501", maskedAccount: "92****01", winnerMask: "張＊豪", metric: "34,210 積分", reward: "入圍安慰獎 500 分", status: "差 5,590 分" },
        ],
      },
      {
        id: "le-02",
        title: "午夜捕魚王限時加碼榜",
        tag: "即將截止",
        status: "進行中",
        startsAt: addMin(-90).toISOString(),
        endsAt: addMin(42).toISOString(),
        ruleBrief: "捕魚機台擊落黃金 Boss 累計次數排名前 3 名額外加贈 2,000 分。",
        entries: [
          { rank: 1, account: "75061802", maskedAccount: "75****02", winnerMask: "陳＊萱", metric: "擊落 7 隻 Boss", reward: "加碼 2,000 分", status: "領先中" },
          { rank: 2, account: "85021409", maskedAccount: "85****09", winnerMask: "許＊維", metric: "擊落 5 隻 Boss", reward: "加碼 1,200 分", status: "在榜內" },
          { rank: 3, account: acct, maskedAccount: maskedAcct, winnerMask: member.maskedName, metric: "擊落 4 隻 Boss", reward: "加碼 800 分", status: "在榜內" },
        ],
      },
    ],
    raffleWinners: [
      { id: "rf-01", session: "第 115-12 期週六大摸彩", drawDate: fmtDate(now), tier: "頭獎", prizeName: "iPhone 17 Pro Max 512G", ticketNo: "GS-120888", account: "75061802", maskedAccount: "75****02", winnerMask: "陳＊萱", claimed: false },
      { id: "rf-02", session: "第 115-12 期週六大摸彩", drawDate: fmtDate(now), tier: "貳獎", prizeName: "黃金福氣招財金元寶 5 分", ticketNo: "GS-120419", account: acct, maskedAccount: maskedAcct, winnerMask: member.maskedName, claimed: claimedPrizeNames.has("黃金福氣招財金元寶 5 分") },
      { id: "rf-03", session: "第 115-12 期週六大摸彩", drawDate: fmtDate(now), tier: "參獎", prizeName: "3,000 分 VIP 體驗券", ticketNo: "GS-120307", account: "92031501", maskedAccount: "92****01", winnerMask: "張＊豪", claimed: true },
      { id: "rf-04", session: "第 115-12 期週六大摸彩", drawDate: fmtDate(now), tier: "幸運獎", prizeName: "1,000 分開分禮券", ticketNo: "GS-120155", account: acct, maskedAccount: maskedAcct, winnerMask: member.maskedName, claimed: true },
      { id: "rf-05", session: "第 115-11 期月度加碼抽", drawDate: fmtDate(addDay(-7)), tier: "頭獎", prizeName: "Dyson 精品空氣清淨機", ticketNo: "GS-110921", account: "79042103", maskedAccount: "79****03", winnerMask: "黃＊銘", claimed: true },
      { id: "rf-06", session: "第 115-11 期月度加碼抽", drawDate: fmtDate(addDay(-7)), tier: "貳獎", prizeName: "5,000 分 VIP 彩金券", ticketNo: "GS-110602", account: acct, maskedAccount: maskedAcct, winnerMask: member.maskedName, claimed: true },
    ],
    myPrizes: {
      total: prizes.length,
      unclaimed,
      claimed,
      items: prizes,
    },
  };
}

export function demoClaimPrize(
  token: string,
  prizeId: string
): { prize: MemberPrize; version: number } {
  const acct = demoAccountFromToken(token);
  if (!acct) {
    throw new Error("UNAUTHORIZED");
  }
  const map = getClaimedMap();
  map[`${acct}:${prizeId}`] = fmtDateTime(new Date());
  saveClaimedMap(map);
  const boot = demoBootstrap(token);
  const found = boot.myPrizes.items.find((p) => p.id === prizeId);
  if (!found) {
    throw new Error("查無可核銷之獎項");
  }
  return { prize: found, version: boot.version };
}
