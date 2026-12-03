import "./styles/app.css";
import {
  claimPrizeApi,
  clearSession,
  createSyncStream,
  fetchBootstrapApi,
  getStoredToken,
  isTauriRuntime,
  loadCachedSnapshot,
  loginApi,
  resolveMediaUrl,
  saveToken,
} from "./lib/api";
import { esc } from "./lib/format";
import { powerManager } from "./lib/power";
import type {
  BootstrapPayload,
  EventSubTab,
  JackpotPhoto,
  JackpotSubTab,
  PrizeFilter,
  SyncMetrics,
  TabKey,
} from "./lib/types";
import { renderEventsView, tickEventCountdowns } from "./views/events";
import { renderJackpotsView } from "./views/jackpots";
import { renderLoginView } from "./views/login";
import { renderPrizesView } from "./views/prizes";
import { renderRaffleView } from "./views/raffle";

interface AppState {
  token: string | null;
  data: BootstrapPayload | null;
  tab: TabKey;
  jackpotSub: JackpotSubTab;
  jackpotOnlyMine: boolean;
  eventSub: EventSubTab;
  eventOnlyMine: boolean;
  raffleSession: string;
  raffleOnlyMine: boolean;
  prizeFilter: PrizeFilter;
  claimingId: string | null;
  lightboxPhoto: JackpotPhoto | null;
  metrics: SyncMetrics;
}

const root = document.querySelector<HTMLElement>("#app")!;

const state: AppState = {
  token: getStoredToken(),
  data: loadCachedSnapshot(),
  tab: "jackpots",
  jackpotSub: "photos",
  jackpotOnlyMine: false,
  eventSub: "special",
  eventOnlyMine: false,
  raffleSession: "all",
  raffleOnlyMine: false,
  prizeFilter: "all",
  claimingId: null,
  lightboxPhoto: null,
  metrics: {
    lastLatencyMs: 0,
    lastStatus: "cached",
    lastSyncAt: "本機快取",
    sseState: powerManager.eco ? "eco-off" : "disconnected",
    ecoMode: powerManager.eco,
  },
};

let sseSource: EventSource | null = null;
let countdownTimer: number | null = null;
let activeFetchController: AbortController | null = null;

function stopCountdownTimer(): void {
  if (countdownTimer !== null) {
    window.clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function syncCountdownTimer(): void {
  stopCountdownTimer();
  const shouldTick =
    state.token !== null &&
    state.data !== null &&
    state.tab === "events" &&
    state.eventSub === "limited" &&
    powerManager.visible;

  if (shouldTick) {
    // Update every 1s in normal mode, or every 15s in Ultra Eco Mode
    const intervalMs = state.metrics.ecoMode ? 15000 : 1000;
    countdownTimer = window.setInterval(() => {
      if (!powerManager.visible) {
        stopCountdownTimer();
        return;
      }
      tickEventCountdowns(root);
    }, intervalMs);
  }
}

function closeSSE(): void {
  if (sseSource) {
    sseSource.close();
    sseSource = null;
  }
}

function reconcileSSE(): void {
  if (!state.token) {
    closeSSE();
    state.metrics.sseState = "disconnected";
    return;
  }
  if (state.metrics.ecoMode) {
    closeSSE();
    state.metrics.sseState = "eco-off";
    updateTelemetryBadge();
    return;
  }
  if (!powerManager.visible) {
    closeSSE();
    state.metrics.sseState = "paused-hidden";
    return;
  }
  if (sseSource) return;

  sseSource = createSyncStream(
    state.token,
    () => {
      void refreshBootstrap();
    },
    (connState) => {
      state.metrics.sseState = connState;
      updateTelemetryBadge();
    }
  );
}

async function refreshBootstrap(): Promise<void> {
  if (!state.token) return;

  if (activeFetchController) {
    activeFetchController.abort();
  }
  activeFetchController = new AbortController();

  try {
    const res = await fetchBootstrapApi(state.token, activeFetchController.signal);
    const nowTime = new Date().toLocaleTimeString("zh-TW", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    state.metrics.lastLatencyMs = res.latencyMs;
    state.metrics.lastStatus = res.status;
    state.metrics.lastSyncAt = nowTime;

    if (res.status === "200" && res.data) {
      state.data = res.data;
      render();
    } else {
      // 304 Not Modified: zero DOM re-render needed! Just update telemetry pill.
      updateTelemetryBadge();
    }
  } catch (err) {
    if ((err as Error).name === "AbortError") return;
    if ((err as Error).message === "UNAUTHORIZED") {
      logout();
      return;
    }
    state.metrics.lastStatus = "offline";
    updateTelemetryBadge();
  }
}

function logout(): void {
  closeSSE();
  stopCountdownTimer();
  powerManager.pauseAllMedia();
  clearSession();
  state.token = null;
  state.data = null;
  state.lightboxPhoto = null;
  render();
}

function updateTelemetryBadge(): void {
  const pill = root.querySelector<HTMLElement>("#telemetry-pill");
  if (!pill) return;
  const statusMap = {
    cached: "快取秒開",
    "304": `304 零流量・${state.metrics.lastLatencyMs}ms`,
    "200": `同步完成・${state.metrics.lastLatencyMs}ms`,
    offline: "離線快取模式",
  };
  pill.textContent = state.metrics.ecoMode
    ? `極致省電｜${statusMap[state.metrics.lastStatus]}`
    : `${statusMap[state.metrics.lastStatus]}`;
  pill.classList.toggle("eco-on", state.metrics.ecoMode);
}

function renderLightbox(): void {
  document.querySelector(".lightbox-backdrop")?.remove();
  const photo = state.lightboxPhoto;
  if (!photo) return;

  const backdrop = document.createElement("div");
  backdrop.className = "lightbox-backdrop";
  backdrop.innerHTML = `
    <div class="lightbox-inner">
      <div class="lightbox-bar">
        <div>
          <strong style="font-size:15px;">${esc(photo.title)}</strong>
          <div style="font-size:12px;color:var(--text-secondary)">
            ${esc(photo.machineCode)}・${esc(photo.winScore)}（${esc(photo.multiplier)}）・${esc(photo.winnerMask)}
          </div>
        </div>
        <button type="button" id="lb-close" class="icon-btn">關閉 ✕</button>
      </div>
      <img src="${esc(resolveMediaUrl(photo.fullUrl))}" alt="${esc(photo.title)}" />
    </div>
  `;

  const close = () => {
    state.lightboxPhoto = null;
    backdrop.remove();
  };
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  backdrop.querySelector("#lb-close")?.addEventListener("click", close);
  document.body.appendChild(backdrop);
}

function render(): void {
  if (!state.token) {
    stopCountdownTimer();
    renderLoginView(root, {
      onSubmit: async (account, password, confirmed18) => {
        const res = await loginApi(account, password, confirmed18);
        saveToken(res.token);
        state.token = res.token;
        await refreshBootstrap();
        reconcileSSE();
      },
    });
    return;
  }

  if (!state.data) {
    root.innerHTML = `
      <main class="login-shell">
        <div style="text-align:center;color:var(--text-secondary)">
          <div style="font-size:15px;font-weight:600;color:var(--text)">正在以單次壓縮封包載入會員資料…</div>
        </div>
      </main>
    `;
    void refreshBootstrap();
    return;
  }

  const { member, myPrizes } = state.data;
  const runtimeLabel = isTauriRuntime() ? "Tauri 原生端" : "輕量預覽端";

  const navItems: Array<{ key: TabKey; label: string; icon: string; badge?: number }> = [
    { key: "jackpots", label: "大獎影音", icon: "★" },
    { key: "events", label: "活動名單", icon: "≡" },
    { key: "raffle", label: "摸彩中獎", icon: "◎" },
    { key: "prizes", label: "我的獎項", icon: "◆", badge: myPrizes.unclaimed },
  ];

  root.innerHTML = `
    <div class="app-shell">
      <aside class="side-rail" aria-label="主導覽列">
        <div class="brand-mark">
          <div class="brand-emblem">GS</div>
          <div>
            <div class="brand-title" style="font-size:15.5px;">金星殿 VIP 18+</div>
            <div class="brand-sub">${runtimeLabel}・OLED 省電</div>
          </div>
        </div>

        <nav class="rail-nav">
          ${navItems
            .map(
              (item) => `
            <button type="button" class="rail-item ${state.tab === item.key ? "active" : ""}" data-nav="${item.key}">
              <span class="rail-item-left">
                <span aria-hidden="true">${item.icon}</span>
                <span>${item.label}</span>
              </span>
              ${item.badge ? `<span class="rail-count tabular">${item.badge}</span>` : ""}
            </button>`
            )
            .join("")}
        </nav>

        <div class="rail-footer">
          <div class="tabular">會員卡：${esc(member.cardNo)}</div>
          <div class="tabular">目前點數：${member.points.toLocaleString("zh-TW")} 分</div>
          <div>18+ 成年驗證：已通過</div>
        </div>
      </aside>

      <div class="main-area">
        <header class="top-bar">
          <div class="member-mini">
            <div class="member-avatar" aria-hidden="true">${esc(member.displayName.slice(0, 1))}</div>
            <div class="member-meta">
              <div class="member-name-row">
                <span>${esc(member.displayName)}</span>
                <span class="tier-tag">${esc(member.tier)}</span>
              </div>
              <div class="member-acct-sub tabular">帳號 ${esc(member.account)}・${esc(member.birthDateRoc)}</div>
            </div>
          </div>

          <div class="top-actions">
            <button type="button" id="telemetry-pill" class="telemetry-pill tabular" title="點擊切換極致省電模式">
              快取秒開
            </button>
            <button type="button" id="btn-sync" class="icon-btn" title="手動 ETag 增量更新">
              ↻ 更新
            </button>
            <button type="button" id="btn-logout" class="icon-btn">
              登出
            </button>
          </div>
        </header>

        <main id="page-content" class="page-content"></main>
      </div>

      <nav class="bottom-nav" aria-label="行動端導覽列">
        ${navItems
          .map(
            (item) => `
          <button type="button" class="nav-item ${state.tab === item.key ? "active" : ""}" data-nav="${item.key}">
            <span style="font-size:17px;line-height:1;" aria-hidden="true">${item.icon}</span>
            <span>${item.label}</span>
            ${item.badge ? `<span class="nav-badge tabular">${item.badge}</span>` : ""}
          </button>`
          )
          .join("")}
      </nav>
    </div>
  `;

  updateTelemetryBadge();

  root.querySelectorAll<HTMLButtonElement>("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.nav as TabKey;
      if (next !== state.tab) {
        powerManager.pauseAllMedia();
        state.tab = next;
        render();
      }
    });
  });

  root.querySelector("#telemetry-pill")?.addEventListener("click", () => {
    const nextEco = !state.metrics.ecoMode;
    state.metrics.ecoMode = nextEco;
    powerManager.setEcoMode(nextEco);
    reconcileSSE();
    syncCountdownTimer();
    updateTelemetryBadge();
  });

  root.querySelector("#btn-sync")?.addEventListener("click", () => {
    void refreshBootstrap();
  });

  root.querySelector("#btn-logout")?.addEventListener("click", logout);

  const page = root.querySelector<HTMLElement>("#page-content")!;

  if (state.tab === "jackpots") {
    renderJackpotsView(
      page,
      {
        subTab: state.jackpotSub,
        onlyMine: state.jackpotOnlyMine,
        myAccount: member.account,
        photos: state.data.jackpotPhotos,
        videos: state.data.jackpotVideos,
      },
      (sub) => {
        powerManager.pauseAllMedia();
        state.jackpotSub = sub;
        render();
      },
      () => {
        state.jackpotOnlyMine = !state.jackpotOnlyMine;
        render();
      },
      (photo) => {
        state.lightboxPhoto = photo;
        renderLightbox();
      }
    );
  } else if (state.tab === "events") {
    renderEventsView(
      page,
      {
        subTab: state.eventSub,
        onlyMine: state.eventOnlyMine,
        myAccount: member.account,
        specialEvents: state.data.specialEvents,
        limitedEvents: state.data.limitedEvents,
      },
      (sub) => {
        state.eventSub = sub;
        render();
      },
      () => {
        state.eventOnlyMine = !state.eventOnlyMine;
        render();
      }
    );
  } else if (state.tab === "raffle") {
    renderRaffleView(
      page,
      {
        selectedSession: state.raffleSession,
        onlyMine: state.raffleOnlyMine,
        myAccount: member.account,
        winners: state.data.raffleWinners,
      },
      (session) => {
        state.raffleSession = session;
        render();
      },
      () => {
        state.raffleOnlyMine = !state.raffleOnlyMine;
        render();
      }
    );
  } else if (state.tab === "prizes") {
    renderPrizesView(
      page,
      {
        filter: state.prizeFilter,
        total: myPrizes.total,
        unclaimed: myPrizes.unclaimed,
        claimed: myPrizes.claimed,
        items: myPrizes.items,
        claimingId: state.claimingId,
      },
      (f) => {
        state.prizeFilter = f;
        render();
      },
      async (prizeId) => {
        if (!state.token || state.claimingId) return;
        state.claimingId = prizeId;
        render();
        try {
          await claimPrizeApi(state.token, prizeId);
          await refreshBootstrap();
        } finally {
          state.claimingId = null;
          render();
        }
      }
    );
  }

  syncCountdownTimer();
}

// Visibility lifecycle hook: zero background battery drain
powerManager.onVisibilityChange((visible) => {
  reconcileSSE();
  syncCountdownTimer();
  if (visible && state.token) {
    // Cheap conditional 304 check on returning to foreground
    void refreshBootstrap();
  }
});

// Keyboard Escape closes lightbox immediately
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.lightboxPhoto) {
    state.lightboxPhoto = null;
    document.querySelector(".lightbox-backdrop")?.remove();
  }
});

// Instant cold-start render (0ms from cached snapshot if signed in)
render();
if (state.token) {
  void refreshBootstrap();
  reconcileSSE();
}
