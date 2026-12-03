# 金星殿 VIP 18+｜跨平台極速省電電子遊戲場會員端

專為 **18 禁（限制級）電子遊戲場** 會員打造的跨平台應用程式，以 **Tauri v2（Rust 核心＋系統原生 WebView＋零框架 Vanilla TypeScript）** 搭配 **零外部依賴 Go 1.24 極速後端**，同時達成四大核心目標：

1. **四平台原生運行**：單一專案打包 **Android（APK/AAB）**、**iOS（IPA）**、**Windows（MSI/NSIS）**、**macOS（DMG）**。
2. **最快響應時間與最短延遲**：
   - 前端採零框架 Vanilla TypeScript（產出體積 < 25KB），無 Virtual DOM 運算成本。
   - 啟動即從本機快取 **0ms 秒開**（Stale-While-Revalidate），並透過單一 `/api/v1/bootstrap` 合併端點減少 6 倍行動網路握手延遲。
   - 全端點支援 `ETag` / `If-None-Match`（資料未變回傳 `304 Not Modified`、0 bytes payload）與動態 Gzip 壓縮。
   - 開大獎影片支援 HTTP `206 Partial Content` Range 串流與 `faststart` MP4，點擊即秒播。
3. **最節省軟硬體資源**：
   - Tauri v2 直接複用各作業系統內建 WebView（Android WebView / WKWebView / WebView2），免內嵌 150MB Chromium。
   - Go 後端單一靜態執行檔僅約 **5.9 MB**，待機記憶體低於 10 MB。
   - Rust Release Profile 啟用 `opt-level = "z"` + `LTO` + `strip`，最小化安裝檔與 RAM 佔用。
4. **最省電設計**：
   - **OLED 純黑省電介面**（`#08090C`），關閉高耗電 GPU `backdrop-filter` 模糊與背景常駐動畫。
   - **零背景輪詢（Zero Polling）**：前景以低頻 SSE（45 秒輕量心跳）接收版本異動通知，一旦切換背景或鎖屏（`visibilitychange`）立即斷開 SSE、停止倒數計時器並暫停所有影音硬體解碼器。
   - **按需影音載入**：大獎相片使用 ~25KB WebP 延遲載入縮圖；大獎影片預設 `preload="none"`，未點擊播放前零封包下載。
   - 內建一鍵 **「極致省電模式」**：完全關閉 SSE 長連線，改為手動或開啟時單次 ETag 增量更新。

---

## 帳號與 18+ 成年檢核規則（前後端雙重嚴格驗證）

| 欄位 | 規則 | 範例 |
| --- | --- | --- |
| **會員帳號** | 僅限阿拉伯數字 `0–9`、長度嚴格為 **8 或 9 位數**（`民國年月日 + 兩位數辦理編號 01~99`），自動檢核合法曆法（含閏年）與**是否已年滿 18 歲** | `80100301`（民國 80 年 10 月 03 日第 01 位） |
| **會員密碼** | 僅限阿拉伯數字 `0–9`、長度嚴格為 **4 位數**（身分證末四碼） | `4827` |
| **18 歲門檻** | 未滿 18 歲（例如民國 100 年 `100051201`）前端即時攔截、後端強制回傳 `HTTP 403 UNDER_AGE_18` | `100051201` → 攔截拒絕 |

### 內建測試帳號

- `80100301` / 密碼 `4827`：林柏宇（黑金 VIP，含未領取／已領取獎項、爆機影音、活動入圍、摸彩中獎）
- `75061802` / 密碼 `9104`：陳雅萱（鑽石 VIP，含頭獎待領取）
- `92031501` / 密碼 `3319`：張家豪（星級會員）
- `100051201` / 密碼 `1234`：未滿 18 歲（用於測試年齡防線攔截）

---

## 快速啟動與建置

### 1. 本機同時啟動前後端
```bash
chmod +x scripts/dev.sh scripts/build-all.sh
./scripts/dev.sh
```

### 2. 執行單元與整合測試
```bash
# Go 後端測試（涵蓋民國日期、閏年、18歲攔截、4碼密碼、ETag 304、獎項核銷）
cd backend && go test -v ./...

# 前端 TypeScript 型別檢查與極速打包
cd app && npm run build
```

### 3. 四平台打包指令（Tauri v2）
```bash
./scripts/build-all.sh backend   # 編譯 5.9MB 單檔 Go 後端
./scripts/build-all.sh desktop   # Windows (MSI/NSIS) 或 macOS (DMG)
./scripts/build-all.sh android   # Android APK / AAB
./scripts/build-all.sh ios       # iOS IPA（需於 macOS + Xcode 執行）
```
