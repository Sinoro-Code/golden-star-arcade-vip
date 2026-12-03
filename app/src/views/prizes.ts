import { esc } from "../lib/format";
import type { MemberPrize, PrizeFilter } from "../lib/types";

export interface PrizesViewState {
  filter: PrizeFilter;
  total: number;
  unclaimed: number;
  claimed: number;
  items: MemberPrize[];
  claimingId: string | null;
}

export function renderPrizesView(
  container: HTMLElement,
  state: PrizesViewState,
  onFilterChange: (f: PrizeFilter) => void,
  onDemoClaim: (prizeId: string) => void
): void {
  const list =
    state.filter === "all"
      ? state.items
      : state.items.filter((p) => p.status === state.filter);

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title">我的獎項與領取紀錄</h2>
        <p class="section-desc">核銷碼已同步儲存於本機快取，現場無訊號亦可即時出示櫃台核銷</p>
      </div>
      <div class="seg-tabs" role="tablist">
        <button type="button" class="seg-btn ${state.filter === "all" ? "active" : ""}" data-pf="all">
          全部獲得（${state.total}）
        </button>
        <button type="button" class="seg-btn ${state.filter === "unclaimed" ? "active" : ""}" data-pf="unclaimed">
          未領取（${state.unclaimed}）
        </button>
        <button type="button" class="seg-btn ${state.filter === "claimed" ? "active" : ""}" data-pf="claimed">
          已領取紀錄（${state.claimed}）
        </button>
      </div>
    </div>

    <div class="summary-strip">
      <div class="stat-tile">
        <div class="stat-label">累計獲得獎項</div>
        <div class="stat-val tabular">${state.total}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-label">未領取（待核銷）</div>
        <div class="stat-val amber tabular">${state.unclaimed}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-label">已領取紀錄</div>
        <div class="stat-val green tabular">${state.claimed}</div>
      </div>
    </div>

    <div class="prize-list">
      ${
        list.length === 0
          ? `<div class="empty-state">此分類目前尚無獎項紀錄</div>`
          : list
              .map((p) => {
                const isUnclaimed = p.status === "unclaimed";
                return `
                <article class="prize-card">
                  <div class="prize-top">
                    <div>
                      <div class="prize-source">${esc(p.source)}・${esc(p.eventTitle)}</div>
                      <h3 class="prize-name">${esc(p.prizeName)}</h3>
                      <div class="prize-desc">${esc(p.valueDesc)}</div>
                    </div>
                    <span class="status-badge ${isUnclaimed ? "amber" : "green"}">
                      ${isUnclaimed ? "尚未領取" : "已完成領取"}
                    </span>
                  </div>

                  <div class="claim-code-bar">
                    <div>
                      <div style="font-size:11px;color:var(--text-muted)">
                        ${isUnclaimed ? "櫃台核銷碼（離線可用）" : "歷史核銷編號"}
                      </div>
                      <div class="claim-code-val tabular">${esc(p.claimCode)}</div>
                    </div>
                    ${
                      isUnclaimed
                        ? `<button
                            type="button"
                            class="btn-claim-demo"
                            data-claim-id="${esc(p.id)}"
                            ${state.claimingId === p.id ? "disabled" : ""}
                          >
                            ${state.claimingId === p.id ? "核銷同步中…" : "模擬櫃台核銷"}
                          </button>`
                        : `<span style="font-size:12px;color:var(--success)">✓ 經手：${esc(p.counterStaff || "一樓櫃台")}</span>`
                    }
                  </div>

                  <div class="prize-footer tabular">
                    <span>獲得時間：${esc(p.earnedAt)}</span>
                    ${
                      isUnclaimed && p.expiresAt
                        ? `<span style="color:var(--warning)">領取期限：${esc(p.expiresAt)}</span>`
                        : ""
                    }
                    ${
                      !isUnclaimed && p.claimedAt
                        ? `<span style="color:var(--success)">領取時間：${esc(p.claimedAt)}</span>`
                        : ""
                    }
                    ${
                      !isUnclaimed && p.counterNote
                        ? `<span>備註：${esc(p.counterNote)}</span>`
                        : ""
                    }
                  </div>
                </article>`;
              })
              .join("")
      }
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>("[data-pf]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onFilterChange(btn.dataset.pf as PrizeFilter);
    });
  });

  container.querySelectorAll<HTMLButtonElement>("[data-claim-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.claimId) {
        onDemoClaim(btn.dataset.claimId);
      }
    });
  });
}
