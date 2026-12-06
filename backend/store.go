package main

import (
	"fmt"
	"math/rand/v2"
	"sync"
	"sync/atomic"
	"time"
)

type Member struct {
	Account      string `json:"account"`
	DisplayName  string `json:"displayName"`
	MaskedName   string `json:"maskedName"`
	Tier         string `json:"tier"`
	CardNo       string `json:"cardNo"`
	Points       int    `json:"points"`
	Verified18   bool   `json:"verified18"`
	BirthDateROC string `json:"birthDateRoc"`
	PasswordHash string `json:"-"`
}

type JackpotPhoto struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	MachineCode string `json:"machineCode"`
	GameName    string `json:"gameName"`
	Zone        string `json:"zone"`
	Multiplier  string `json:"multiplier"`
	WinScore    string `json:"winScore"`
	WinnerMask  string `json:"winnerMask"`
	WinnerAcct  string `json:"winnerAccount"`
	CapturedAt  string `json:"capturedAt"`
	ThumbURL    string `json:"thumbUrl"`
	FullURL     string `json:"fullUrl"`
	Width       int    `json:"width"`
	Height      int    `json:"height"`
}

type JackpotVideo struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	MachineCode string `json:"machineCode"`
	GameName    string `json:"gameName"`
	Zone        string `json:"zone"`
	Multiplier  string `json:"multiplier"`
	WinScore    string `json:"winScore"`
	WinnerMask  string `json:"winnerMask"`
	WinnerAcct  string `json:"winnerAccount"`
	CapturedAt  string `json:"capturedAt"`
	DurationSec int    `json:"durationSec"`
	FileSizeKB  int    `json:"fileSizeKb"`
	PosterURL   string `json:"posterUrl"`
	VideoURL    string `json:"videoUrl"`
}

type EventRosterEntry struct {
	Rank       int    `json:"rank"`
	Account    string `json:"account"`
	MaskedAcct string `json:"maskedAccount"`
	WinnerMask string `json:"winnerMask"`
	Metric     string `json:"metric"`
	Reward     string `json:"reward"`
	Status     string `json:"status"`
}

type SpecialEvent struct {
	ID          string             `json:"id"`
	Title       string             `json:"title"`
	Tag         string             `json:"tag"`
	Status      string             `json:"status"`
	Period      string             `json:"period"`
	Summary     string             `json:"summary"`
	TotalSlots  int                `json:"totalSlots"`
	UpdatedAt   string             `json:"updatedAt"`
	Entries     []EventRosterEntry `json:"entries"`
}

type LimitedEvent struct {
	ID        string             `json:"id"`
	Title     string             `json:"title"`
	Tag       string             `json:"tag"`
	Status    string             `json:"status"`
	StartsAt  string             `json:"startsAt"`
	EndsAt    string             `json:"endsAt"`
	RuleBrief string             `json:"ruleBrief"`
	Entries   []EventRosterEntry `json:"entries"`
}

type RaffleWinner struct {
	ID         string `json:"id"`
	Session    string `json:"session"`
	DrawDate   string `json:"drawDate"`
	Tier       string `json:"tier"`
	PrizeName  string `json:"prizeName"`
	TicketNo   string `json:"ticketNo"`
	Account    string `json:"account"`
	MaskedAcct string `json:"maskedAccount"`
	WinnerMask string `json:"winnerMask"`
	Claimed    bool   `json:"claimed"`
}

type MemberPrize struct {
	ID           string `json:"id"`
	Account      string `json:"account"`
	Source       string `json:"source"`
	EventTitle   string `json:"eventTitle"`
	PrizeName    string `json:"prizeName"`
	ValueDesc    string `json:"valueDesc"`
	Status       string `json:"status"` // "unclaimed" | "claimed"
	EarnedAt     string `json:"earnedAt"`
	ExpiresAt    string `json:"expiresAt,omitempty"`
	ClaimedAt    string `json:"claimedAt,omitempty"`
	ClaimCode    string `json:"claimCode"`
	CounterStaff string `json:"counterStaff,omitempty"`
	CounterNote  string `json:"counterNote,omitempty"`
}

type Store struct {
	mu            sync.RWMutex
	version       atomic.Int64
	pepper        string
	members       map[string]*Member
	jackpotPhotos []JackpotPhoto
	jackpotVideos []JackpotVideo
	specialEvents []SpecialEvent
	limitedEvents []LimitedEvent
	raffleWinners []RaffleWinner
	memberPrizes  map[string][]MemberPrize
}

func maskAccount(acct string) string {
	if len(acct) <= 4 {
		return acct
	}
	return acct[:2] + "****" + acct[len(acct)-2:]
}

func NewStore(pepper string) *Store {
	s := &Store{
		pepper:       pepper,
		members:      make(map[string]*Member),
		memberPrizes: make(map[string][]MemberPrize),
	}
	s.version.Store(1)
	s.seedData()
	return s
}

func (s *Store) Version() int64 {
	return s.version.Load()
}

func (s *Store) BumpVersion() int64 {
	return s.version.Add(1)
}

func (s *Store) ETag(scope string) string {
	return fmt.Sprintf(`W/"%s-v%d"`, scope, s.version.Load())
}

func (s *Store) seedData() {
	now := time.Now().In(time.FixedZone("CST", 8*3600))

	// Demo members (all strictly 8 or 9 numeric digits ROC DOB + 2-digit serial; 4-digit numeric ID suffix password)
	seedMembers := []struct {
		acct, pwd, name, masked, tier, card string
		points                              int
		roc                                 string
	}{
		{"80100301", "4827", "林柏宇", "林＊宇", "黑金 VIP", "GS-VIP-0881", 128500, "民國 80 年 10 月 03 日"},
		{"75061802", "9104", "陳雅萱", "陳＊萱", "鑽石 VIP", "GS-VIP-0412", 264000, "民國 75 年 06 月 18 日"},
		{"92031501", "3319", "張家豪", "張＊豪", "星級會員", "GS-STD-1209", 36200, "民國 92 年 03 月 15 日"},
	}
	for _, m := range seedMembers {
		s.members[m.acct] = &Member{
			Account:      m.acct,
			DisplayName:  m.name,
			MaskedName:   m.masked,
			Tier:         m.tier,
			CardNo:       m.card,
			Points:       m.points,
			Verified18:   true,
			BirthDateROC: m.roc,
			PasswordHash: HashPassword(m.acct, m.pwd, s.pepper),
		}
	}

	s.jackpotPhotos = []JackpotPhoto{
		{
			ID:          "jp-p-101",
			Title:       "皇冠盛世 GRAND JACKPOT 爆彩實拍",
			MachineCode: "A-08",
			GameName:    "金皇冠盛世 Slot",
			Zone:        "VIP 貴賓Ａ區",
			Multiplier:  "x1,200 倍",
			WinScore:    "388,800 分",
			WinnerMask:  "林＊宇 (****01)",
			WinnerAcct:  "80100301",
			CapturedAt:  now.Add(-38 * time.Minute).Format("2006/01/02 15:04"),
			ThumbURL:    "/media/jackpot_slot_grand_thumb.webp",
			FullURL:     "/media/jackpot_slot_grand.webp",
			Width:       1280,
			Height:      720,
		},
		{
			ID:          "jp-p-102",
			Title:       "黃金錦鯉寶箱全場彩金捕獲",
			MachineCode: "F-12",
			GameName:    "深海龍王捕魚機",
			Zone:        "多人捕魚Ｂ區",
			Multiplier:  "x500 倍",
			WinScore:    "250,000 分",
			WinnerMask:  "陳＊萱 (****02)",
			WinnerAcct:  "75061802",
			CapturedAt:  now.Add(-2 * time.Hour).Format("2006/01/02 15:04"),
			ThumbURL:    "/media/jackpot_fishing_boss_thumb.webp",
			FullURL:     "/media/jackpot_fishing_boss.webp",
			Width:       1280,
			Height:      720,
		},
		{
			ID:          "jp-p-103",
			Title:       "週末 VIP 貴賓廳現場開獎頒獎",
			MachineCode: "STAGE-01",
			GameName:    "週六高階摸彩頭獎現場",
			Zone:        "一樓貴賓兌獎中心",
			Multiplier:  "頭獎特賞",
			WinScore:    "勞力士／黃金紀念幣",
			WinnerMask:  "王＊誠 (****05)",
			WinnerAcct:  "78091205",
			CapturedAt:  now.Add(-6 * time.Hour).Format("2006/01/02 15:04"),
			ThumbURL:    "/media/jackpot_raffle_hall_thumb.webp",
			FullURL:     "/media/jackpot_raffle_hall.webp",
			Width:       1280,
			Height:      720,
		},
		{
			ID:          "jp-p-104",
			Title:       "雷霆戰神連爆免費局 15 連莊",
			MachineCode: "A-19",
			GameName:    "金皇冠盛世 Slot",
			Zone:        "VIP 貴賓Ａ區",
			Multiplier:  "x840 倍",
			WinScore:    "218,400 分",
			WinnerMask:  "張＊豪 (****01)",
			WinnerAcct:  "92031501",
			CapturedAt:  now.Add(-14 * time.Hour).Format("2006/01/02 15:04"),
			ThumbURL:    "/media/jackpot_slot_grand_thumb.webp",
			FullURL:     "/media/jackpot_slot_grand.webp",
			Width:       1280,
			Height:      720,
		},
	}

	s.jackpotVideos = []JackpotVideo{
		{
			ID:          "jp-v-201",
			Title:       "【實錄】A-08 皇冠盛世 x1200 倍 GRAND 爆機瞬間",
			MachineCode: "A-08",
			GameName:    "金皇冠盛世 Slot",
			Zone:        "VIP 貴賓Ａ區",
			Multiplier:  "x1,200 倍",
			WinScore:    "388,800 分",
			WinnerMask:  "林＊宇 (****01)",
			WinnerAcct:  "80100301",
			CapturedAt:  now.Add(-35 * time.Minute).Format("2006/01/02 15:04"),
			DurationSec: 6,
			FileSizeKB:  152,
			PosterURL:   "/media/jackpot_slot_grand_thumb.webp",
			VideoURL:    "/media/jackpot_slot_clip.mp4",
		},
		{
			ID:          "jp-v-202",
			Title:       "【實錄】F-12 黃金錦鯉王連環爆分 25 萬分",
			MachineCode: "F-12",
			GameName:    "深海龍王捕魚機",
			Zone:        "多人捕魚Ｂ區",
			Multiplier:  "x500 倍",
			WinScore:    "250,000 分",
			WinnerMask:  "陳＊萱 (****02)",
			WinnerAcct:  "75061802",
			CapturedAt:  now.Add(-2 * time.Hour).Format("2006/01/02 15:04"),
			DurationSec: 6,
			FileSizeKB:  144,
			PosterURL:   "/media/jackpot_fishing_boss_thumb.webp",
			VideoURL:    "/media/jackpot_fishing_clip.mp4",
		},
	}

	s.specialEvents = []SpecialEvent{
		{
			ID:         "se-01",
			Title:      "12 月黑金 VIP 滿額回饋入圍名單",
			Tag:        "VIP 專屬",
			Status:     "領獎中",
			Period:     "115/12/01 – 115/12/15",
			Summary:    "當月累計有效開分達標前 10 名會員，憑核銷碼至一樓櫃台領取加碼禮遇。",
			TotalSlots: 10,
			UpdatedAt:  now.Add(-20 * time.Minute).Format("15:04"),
			Entries: []EventRosterEntry{
				{Rank: 1, Account: "75061802", MaskedAcct: maskAccount("75061802"), WinnerMask: "陳＊萱", Metric: "累計 185,000 分", Reward: "純金紀念牌 1 錢 + 8,800 分", Status: "已達標"},
				{Rank: 2, Account: "80100301", MaskedAcct: maskAccount("80100301"), WinnerMask: "林＊宇", Metric: "累計 142,600 分", Reward: "5,000 分回饋券 + VIP 餐飲", Status: "待領取"},
				{Rank: 3, Account: "79042103", MaskedAcct: maskAccount("79042103"), WinnerMask: "黃＊銘", Metric: "累計 118,200 分", Reward: "3,000 分回饋券", Status: "已領取"},
				{Rank: 4, Account: "84110804", MaskedAcct: maskAccount("84110804"), WinnerMask: "吳＊廷", Metric: "累計 96,500 分", Reward: "2,000 分回饋券", Status: "待領取"},
				{Rank: 5, Account: "92031501", MaskedAcct: maskAccount("92031501"), WinnerMask: "張＊豪", Metric: "累計 84,000 分", Reward: "1,500 分回饋券", Status: "待領取"},
			},
		},
		{
			ID:         "se-02",
			Title:      "百倍爆機榮譽殿堂名單",
			Tag:        "機台彩金",
			Status:     "已公布",
			Period:     "本週累計",
			Summary:    "單局開出 500 倍以上大獎且經現場人員核實留影之會員榮譽名單。",
			TotalSlots: 8,
			UpdatedAt:  now.Add(-50 * time.Minute).Format("15:04"),
			Entries: []EventRosterEntry{
				{Rank: 1, Account: "80100301", MaskedAcct: maskAccount("80100301"), WinnerMask: "林＊宇", Metric: "A-08 / x1,200 倍", Reward: "爆機榮譽徽章 + 3,000 分", Status: "待領取"},
				{Rank: 2, Account: "92031501", MaskedAcct: maskAccount("92031501"), WinnerMask: "張＊豪", Metric: "A-19 / x840 倍", Reward: "1,800 分加碼金", Status: "已領取"},
				{Rank: 3, Account: "75061802", MaskedAcct: maskAccount("75061802"), WinnerMask: "陳＊萱", Metric: "F-12 / x500 倍", Reward: "1,200 分加碼金", Status: "已領取"},
			},
		},
	}

	s.limitedEvents = []LimitedEvent{
		{
			ID:        "le-01",
			Title:     "黃金三小時極速積分衝刺賽",
			Tag:       "限時進行中",
			Status:    "進行中",
			StartsAt:  now.Add(-45 * time.Minute).Format(time.RFC3339),
			EndsAt:    now.Add(2*time.Hour + 15*time.Minute).Format(time.RFC3339),
			RuleBrief: "活動結束時前三名直接贈送限時紅利，免填表自動入帳至「我的獎項」。",
			Entries: []EventRosterEntry{
				{Rank: 1, Account: "80100301", MaskedAcct: maskAccount("80100301"), WinnerMask: "林＊宇", Metric: "48,920 積分", Reward: "限時頭賞 6,600 分", Status: "領先中"},
				{Rank: 2, Account: "75061802", MaskedAcct: maskAccount("75061802"), WinnerMask: "陳＊萱", Metric: "46,150 積分", Reward: "限時貳賞 3,600 分", Status: "追趕中"},
				{Rank: 3, Account: "81072206", MaskedAcct: maskAccount("81072206"), WinnerMask: "周＊翔", Metric: "39,800 積分", Reward: "限時參賞 1,800 分", Status: "在榜內"},
				{Rank: 4, Account: "92031501", MaskedAcct: maskAccount("92031501"), WinnerMask: "張＊豪", Metric: "34,210 積分", Reward: "入圍安慰獎 500 分", Status: "差 5,590 分"},
			},
		},
		{
			ID:        "le-02",
			Title:     "午夜捕魚王限時加碼榜",
			Tag:       "即將截止",
			Status:    "進行中",
			StartsAt:  now.Add(-90 * time.Minute).Format(time.RFC3339),
			EndsAt:    now.Add(42 * time.Minute).Format(time.RFC3339),
			RuleBrief: "捕魚機台擊落黃金 Boss 累計次數排名前 3 名額外加贈 2,000 分。",
			Entries: []EventRosterEntry{
				{Rank: 1, Account: "75061802", MaskedAcct: maskAccount("75061802"), WinnerMask: "陳＊萱", Metric: "擊落 7 隻 Boss", Reward: "加碼 2,000 分", Status: "領先中"},
				{Rank: 2, Account: "85021409", MaskedAcct: maskAccount("85021409"), WinnerMask: "許＊維", Metric: "擊落 5 隻 Boss", Reward: "加碼 1,200 分", Status: "在榜內"},
				{Rank: 3, Account: "80100301", MaskedAcct: maskAccount("80100301"), WinnerMask: "林＊宇", Metric: "擊落 4 隻 Boss", Reward: "加碼 800 分", Status: "在榜內"},
			},
		},
	}

	s.raffleWinners = []RaffleWinner{
		{ID: "rf-01", Session: "第 115-12 期週六大摸彩", DrawDate: now.Add(-6 * time.Hour).Format("2006/01/02"), Tier: "頭獎", PrizeName: "iPhone 17 Pro Max 512G", TicketNo: "GS-120888", Account: "75061802", MaskedAcct: maskAccount("75061802"), WinnerMask: "陳＊萱", Claimed: false},
		{ID: "rf-02", Session: "第 115-12 期週六大摸彩", DrawDate: now.Add(-6 * time.Hour).Format("2006/01/02"), Tier: "貳獎", PrizeName: "黃金福氣招財金元寶 5 分", TicketNo: "GS-120419", Account: "80100301", MaskedAcct: maskAccount("80100301"), WinnerMask: "林＊宇", Claimed: false},
		{ID: "rf-03", Session: "第 115-12 期週六大摸彩", DrawDate: now.Add(-6 * time.Hour).Format("2006/01/02"), Tier: "參獎", PrizeName: "3,000 分 VIP 體驗券", TicketNo: "GS-120307", Account: "92031501", MaskedAcct: maskAccount("92031501"), WinnerMask: "張＊豪", Claimed: true},
		{ID: "rf-04", Session: "第 115-12 期週六大摸彩", DrawDate: now.Add(-6 * time.Hour).Format("2006/01/02"), Tier: "幸運獎", PrizeName: "1,000 分開分禮券", TicketNo: "GS-120155", Account: "80100301", MaskedAcct: maskAccount("80100301"), WinnerMask: "林＊宇", Claimed: true},
		{ID: "rf-05", Session: "第 115-11 期月度加碼抽", DrawDate: now.Add(-7 * 24 * time.Hour).Format("2006/01/02"), Tier: "頭獎", PrizeName: "Dyson 精品空氣清淨機", TicketNo: "GS-110921", Account: "79042103", MaskedAcct: maskAccount("79042103"), WinnerMask: "黃＊銘", Claimed: true},
		{ID: "rf-06", Session: "第 115-11 期月度加碼抽", DrawDate: now.Add(-7 * 24 * time.Hour).Format("2006/01/02"), Tier: "貳獎", PrizeName: "5,000 分 VIP 彩金券", TicketNo: "GS-110602", Account: "80100301", MaskedAcct: maskAccount("80100301"), WinnerMask: "林＊宇", Claimed: true},
	}

	// Prizes per member (Earned / Unclaimed / Claimed history)
	s.memberPrizes["80100301"] = []MemberPrize{
		{
			ID:         "pz-801",
			Account:    "80100301",
			Source:     "摸彩中獎",
			EventTitle: "第 115-12 期週六大摸彩・貳獎",
			PrizeName:  "黃金福氣招財金元寶 5 分",
			ValueDesc:  "市價約 NT$6,800（券號 GS-120419）",
			Status:     "unclaimed",
			EarnedAt:   now.Add(-6 * time.Hour).Format("2006/01/02 15:04"),
			ExpiresAt:  now.Add(14 * 24 * time.Hour).Format("2006/01/02 23:59"),
			ClaimCode:  "GS-8010-419A",
		},
		{
			ID:         "pz-802",
			Account:    "80100301",
			Source:     "特殊活動",
			EventTitle: "12 月黑金 VIP 滿額回饋第 2 名",
			PrizeName:  "5,000 分回饋券 + VIP 雙人餐飲",
			ValueDesc:  "現場櫃台直接核銷入卡",
			Status:     "unclaimed",
			EarnedAt:   now.Add(-20 * time.Minute).Format("2006/01/02 15:04"),
			ExpiresAt:  now.Add(7 * 24 * time.Hour).Format("2006/01/02 23:59"),
			ClaimCode:  "GS-8010-772B",
		},
		{
			ID:         "pz-803",
			Account:    "80100301",
			Source:     "機台大獎加碼",
			EventTitle: "百倍爆機榮譽殿堂・A-08 x1,200 倍",
			PrizeName:  "爆機榮譽加碼 3,000 分",
			ValueDesc:  "已由巡場主管複核完成",
			Status:     "unclaimed",
			EarnedAt:   now.Add(-38 * time.Minute).Format("2006/01/02 15:04"),
			ExpiresAt:  now.Add(3 * 24 * time.Hour).Format("2006/01/02 23:59"),
			ClaimCode:  "GS-8010-120C",
		},
		{
			ID:           "pz-804",
			Account:      "80100301",
			Source:       "摸彩中獎",
			EventTitle:   "第 115-12 期週六大摸彩・幸運獎",
			PrizeName:    "1,000 分開分禮券",
			ValueDesc:    "券號 GS-120155",
			Status:       "claimed",
			EarnedAt:     now.Add(-6 * time.Hour).Format("2006/01/02 15:04"),
			ClaimedAt:    now.Add(-4 * time.Hour).Format("2006/01/02 15:04"),
			ClaimCode:    "GS-8010-155D",
			CounterStaff: "一樓櫃台 #02（小美）",
			CounterNote:  "已核對會員卡與身分證末四碼並入點",
		},
		{
			ID:           "pz-805",
			Account:      "80100301",
			Source:       "摸彩中獎",
			EventTitle:   "第 115-11 期月度加碼抽・貳獎",
			PrizeName:    "5,000 分 VIP 彩金券",
			ValueDesc:    "券號 GS-110602",
			Status:       "claimed",
			EarnedAt:     now.Add(-7 * 24 * time.Hour).Format("2006/01/02 15:04"),
			ClaimedAt:    now.Add(-6 * 24 * time.Hour).Format("2006/01/02 15:04"),
			ClaimCode:    "GS-8010-602E",
			CounterStaff: "貴賓室專屬櫃台 #01",
			CounterNote:  "本人親領簽收完畢",
		},
	}

	s.memberPrizes["75061802"] = []MemberPrize{
		{
			ID:         "pz-751",
			Account:    "75061802",
			Source:     "摸彩中獎",
			EventTitle: "第 115-12 期週六大摸彩・頭獎",
			PrizeName:  "iPhone 17 Pro Max 512G",
			ValueDesc:  "券號 GS-120888（限本人憑證領取）",
			Status:     "unclaimed",
			EarnedAt:   now.Add(-6 * time.Hour).Format("2006/01/02 15:04"),
			ExpiresAt:  now.Add(14 * 24 * time.Hour).Format("2006/01/02 23:59"),
			ClaimCode:  "GS-7506-888A",
		},
		{
			ID:           "pz-752",
			Account:      "75061802",
			Source:       "機台大獎加碼",
			EventTitle:   "百倍爆機榮譽殿堂・F-12 x500 倍",
			PrizeName:    "1,200 分加碼金",
			ValueDesc:    "已自動匯入會員卡",
			Status:       "claimed",
			EarnedAt:     now.Add(-2 * time.Hour).Format("2006/01/02 15:04"),
			ClaimedAt:    now.Add(-1 * time.Hour).Format("2006/01/02 15:04"),
			ClaimCode:    "GS-7506-500B",
			CounterStaff: "一樓櫃台 #01",
			CounterNote:  "已入卡",
		},
	}

	s.memberPrizes["92031501"] = []MemberPrize{
		{
			ID:         "pz-921",
			Account:    "92031501",
			Source:     "特殊活動",
			EventTitle: "12 月黑金 VIP 滿額回饋第 5 名",
			PrizeName:  "1,500 分回饋券",
			ValueDesc:  "憑核銷碼櫃台兌換",
			Status:     "unclaimed",
			EarnedAt:   now.Add(-20 * time.Minute).Format("2006/01/02 15:04"),
			ExpiresAt:  now.Add(7 * 24 * time.Hour).Format("2006/01/02 23:59"),
			ClaimCode:  "GS-9203-150A",
		},
		{
			ID:           "pz-922",
			Account:      "92031501",
			Source:       "摸彩中獎",
			EventTitle:   "第 115-12 期週六大摸彩・參獎",
			PrizeName:    "3,000 分 VIP 體驗券",
			ValueDesc:    "券號 GS-120307",
			Status:       "claimed",
			EarnedAt:     now.Add(-6 * time.Hour).Format("2006/01/02 15:04"),
			ClaimedAt:    now.Add(-3 * time.Hour).Format("2006/01/02 15:04"),
			ClaimCode:    "GS-9203-307B",
			CounterStaff: "一樓櫃台 #03",
			CounterNote:  "已核銷領取",
		},
	}
}

func (s *Store) Authenticate(account, password string) (*Member, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	m, ok := s.members[account]
	if !ok {
		return nil, false
	}
	expected := HashPassword(account, password, s.pepper)
	if expected != m.PasswordHash {
		return nil, false
	}
	copyM := *m
	return &copyM, true
}

func (s *Store) GetMember(account string) (*Member, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	m, ok := s.members[account]
	if !ok {
		return nil, false
	}
	copyM := *m
	return &copyM, true
}

var devRandomNames = []string{
	"林志豪", "陳冠宇", "張雅婷", "王俊傑",
	"李佩珊", "黃建宏", "劉佳穎", "吳宗憲",
	"蔡承翰", "楊舒涵", "許家豪", "鄭怡君",
	"謝明哲", "郭子瑜", "洪偉倫", "周品妍",
}

var devTiers = []string{"金星黑卡 VIP", "金星鑽石卡", "金星白金卡"}

func maskDisplayName(name string) string {
	runes := []rune(name)
	if len(runes) <= 1 {
		return name
	}
	if len(runes) == 2 {
		return string(runes[0]) + "〇"
	}
	return string(runes[0]) + "〇" + string(runes[len(runes)-1])
}

func (s *Store) DevLogin(account, password string, parsed ParsedAccount) *Member {
	s.mu.Lock()
	defer s.mu.Unlock()

	displayName := devRandomNames[rand.IntN(len(devRandomNames))]
	maskedName := maskDisplayName(displayName)
	birthROC := parsed.BirthDateROC
	if birthROC == "" {
		birthROC = "VIP 會員"
	}

	existing, ok := s.members[account]
	if ok {
		existing.DisplayName = displayName
		existing.MaskedName = maskedName
		existing.Verified18 = true
		existing.BirthDateROC = birthROC
		existing.PasswordHash = HashPassword(account, password, s.pepper)
	} else {
		existing = &Member{
			Account:      account,
			DisplayName:  displayName,
			MaskedName:   maskedName,
			Tier:         devTiers[rand.IntN(len(devTiers))],
			CardNo:       fmt.Sprintf("GS-%04d", 1000+rand.IntN(9000)),
			Points:       8000 + rand.IntN(42000),
			Verified18:   true,
			BirthDateROC: birthROC,
			PasswordHash: HashPassword(account, password, s.pepper),
		}
		s.members[account] = existing
	}

	if len(s.memberPrizes[account]) == 0 {
		s.memberPrizes[account] = []MemberPrize{
			{
				ID:         "pz-1",
				Account:    account,
				Source:     "期間限定活動",
				EventTitle: "【72 小時極速衝榜賽】第 10 週",
				PrizeName:  "VIP 迎新金星紀念幣禮盒",
				ValueDesc:  "現場櫃台限量禮品（市價 NT$1,800）",
				Status:     "unclaimed",
				EarnedAt:   "2026-12-03 19:00",
				ExpiresAt:  "2026-12-31 23:59",
				ClaimCode:  fmt.Sprintf("GS-DEV-%s-101", account[len(account)-4:]),
			},
			{
				ID:         "pz-2",
				Account:    account,
				Source:     "假日滿額摸彩",
				EventTitle: "第 2026-48 期 週末滿額摸彩",
				PrizeName:  "7-ELEVEN 數位禮券 NT$1,000",
				ValueDesc:  "面額 NT$1,000 實體／序號兌換",
				Status:     "unclaimed",
				EarnedAt:   "2026-12-01 21:05",
				ExpiresAt:  "2026-12-28 23:59",
				ClaimCode:  fmt.Sprintf("GS-DEV-%s-102", account[len(account)-4:]),
			},
			{
				ID:         "pz-3",
				Account:    account,
				Source:     "特殊排行競賽",
				EventTitle: "百倍傳奇月度積分榜",
				PrizeName:  "金星貴賓專屬雙人餐券",
				ValueDesc:  "合作餐飲雙人套餐兌換券",
				Status:     "unclaimed",
				EarnedAt:   "2026-11-28 18:30",
				ExpiresAt:  "2026-12-30 23:59",
				ClaimCode:  fmt.Sprintf("GS-DEV-%s-103", account[len(account)-4:]),
			},
			{
				ID:           "pz-4",
				Account:      account,
				Source:       "特殊活動",
				EventTitle:   "金秋滿貫紀念盃",
				PrizeName:    "VIP 茶點咖啡尊榮招待券 × 2",
				ValueDesc:    "貴賓休息室飲品餐點無限暢享",
				Status:       "claimed",
				EarnedAt:     "2026-11-18 15:20",
				ClaimedAt:    "2026-11-19 14:10",
				ClaimCode:    fmt.Sprintf("GS-DEV-%s-098", account[len(account)-4:]),
				CounterStaff: "林專員（一樓貴賓櫃台）",
				CounterNote:  "已由現場櫃台核銷發放",
			},
			{
				ID:           "pz-5",
				Account:      account,
				Source:       "週末摸彩",
				EventTitle:   "第 2026-45 期 週末滿額摸彩",
				PrizeName:    "紀念精品保溫瓶（限定版）",
				ValueDesc:    "金星殿限量雕刻紀念款",
				Status:       "claimed",
				EarnedAt:     "2026-11-10 21:05",
				ClaimedAt:    "2026-11-11 19:22",
				ClaimCode:    fmt.Sprintf("GS-DEV-%s-095", account[len(account)-4:]),
				CounterStaff: "陳主任（VIP 服務中心）",
				CounterNote:  "本人現場簽收完成",
			},
		}
	}

	s.BumpVersion()
	copyM := *existing
	return &copyM
}

func (s *Store) GetPhotos() []JackpotPhoto {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]JackpotPhoto, len(s.jackpotPhotos))
	copy(out, s.jackpotPhotos)
	return out
}

func (s *Store) GetVideos() []JackpotVideo {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]JackpotVideo, len(s.jackpotVideos))
	copy(out, s.jackpotVideos)
	return out
}

func (s *Store) GetSpecialEvents() []SpecialEvent {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]SpecialEvent, len(s.specialEvents))
	copy(out, s.specialEvents)
	return out
}

func (s *Store) GetLimitedEvents() []LimitedEvent {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]LimitedEvent, len(s.limitedEvents))
	copy(out, s.limitedEvents)
	return out
}

func (s *Store) GetRaffleWinners() []RaffleWinner {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]RaffleWinner, len(s.raffleWinners))
	copy(out, s.raffleWinners)
	return out
}

func (s *Store) GetMemberPrizes(account string) []MemberPrize {
	s.mu.RLock()
	defer s.mu.RUnlock()
	src := s.memberPrizes[account]
	out := make([]MemberPrize, len(src))
	copy(out, src)
	return out
}

// MarkPrizeClaimed simulates counter verification redeeming a prize in real time.
func (s *Store) MarkPrizeClaimed(account, prizeID string) (MemberPrize, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	list := s.memberPrizes[account]
	taipei := time.FixedZone("CST", 8*3600)
	nowStr := time.Now().In(taipei).Format("2006/01/02 15:04")
	for i := range list {
		if list[i].ID == prizeID && list[i].Status == "unclaimed" {
			list[i].Status = "claimed"
			list[i].ClaimedAt = nowStr
			list[i].CounterStaff = "一樓貴賓櫃台（現場即時核銷）"
			list[i].CounterNote = "已核驗 18+ 會員資格與核銷碼"
			s.memberPrizes[account] = list
			// Sync raffle winner status if matching
			for r := range s.raffleWinners {
				if s.raffleWinners[r].Account == account && s.raffleWinners[r].PrizeName == list[i].PrizeName {
					s.raffleWinners[r].Claimed = true
				}
			}
			s.BumpVersion()
			return list[i], true
		}
	}
	return MemberPrize{}, false
}
