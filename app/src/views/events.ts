import { esc, formatRemaining } from "../lib/format";
import type { EventSubTab, LimitedEvent, SpecialEvent } from "../lib/types";

export interface EventsViewState {
  subTab: EventSubTab;
  onlyMine: boolean;
  myAccount: string;
  specialEvents: SpecialEvent[];
  limitedEvents: LimitedEvent[];
}

export function renderEventsView(
  container: HTMLElement,
  state: EventsViewState,
  onSubTabChange: (sub: EventSubTab) => void,
  onToggleMine: () => void
): void {
  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title">場內活動名單</h2>
        <p class="section-desc">支援「本人位置自動高亮」；限時倒數於背景待機時自動停止，零背景耗電</p>
      </div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
        <div class="seg-tabs" role="tablist">
          <button type="button" class="seg-btn ${state.subTab === "special" ? "active" : ""}" data-ev-sub="special">
            特殊活動名單（${state.specialEvents.length}）
          </button>
          <button type="button" class="seg-btn ${state.subTab === "limited" ? "active" : ""}" data-ev-sub="limited">
            限時活動名單（${state.limitedEvents.length}）
          </button>
        </div>
        <button type="button" id="toggle-mine-ev" class="toggle-chip ${state.onlyMine ? "active" : ""}">
          ${state.onlyMine ? "✓ 僅顯示本人紀錄" : "只看我的入圍"}
        </button>
      </div>
    </div>
    <div id="events-body" class="event-stack"></div>
  `;

  container.querySelectorAll<HTMLButtonElement>("[data-ev-sub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onSubTabChange(btn.dataset.evSub as EventSubTab);
    });
  });

  container.querySelector("#toggle-mine-ev")?.addEventListener("click", onToggleMine);

  const body = container.querySelector<HTMLElement>("#events-body")!;
  const nowMs = Date.now();

  if (state.subTab === "special") {
    body.innerHTML = state.specialEvents
      .map((ev) => {
        const rows = state.onlyMine
          ? ev.entries.filter((e) => e.account === state.myAccount)
          : ev.entries;
        return `
        <section class="panel-card">
          <div class="panel-head">
            <div>
              <h3 class="panel-title">${esc(ev.title)}</h3>
              <p class="panel-sub">${esc(ev.summary)}（活動期間：${esc(ev.period)}・更新 ${esc(ev.updatedAt)}）</p>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <span class="status-badge gold">${esc(ev.tag)}</span>
              <span class="status-badge green">${esc(ev.status)}</span>
            </div>
          </div>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>名次</th>
                  <th>會員</th>
                  <th>帳號（遮罩）</th>
                  <th>達標成績</th>
                  <th>獎勵內容</th>
                  <th>狀態</th>
                </tr>
              </thead>
              <tbody>
                ${
                  rows.length === 0
                    ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:20px;">本活動無本人入圍紀錄</td></tr>`
                    : rows
                        .map((r) => {
                          const isMine = r.account === state.myAccount;
                          const badgeClass =
                            r.status === "已領取"
                              ? "green"
                              : r.status === "待領取"
                              ? "amber"
                              : "gold";
                          return `
                          <tr class="${isMine ? "row-mine" : ""}">
                            <td><span class="rank-num tabular ${r.rank === 1 ? "top1" : ""}">${r.rank}</span></td>
                            <td>
                              ${esc(r.winnerMask)}
                              ${isMine ? `<span class="mine-tag" style="margin-left:6px;">本人</span>` : ""}
                            </td>
                            <td class="tabular" style="color:var(--text-secondary)">${esc(r.maskedAccount)}</td>
                            <td class="tabular">${esc(r.metric)}</td>
                            <td style="font-weight:600">${esc(r.reward)}</td>
                            <td><span class="status-badge ${badgeClass}">${esc(r.status)}</span></td>
                          </tr>`;
                        })
                        .join("")
                }
              </tbody>
            </table>
          </div>
        </section>`;
      })
      .join("");
  } else {
    body.innerHTML = state.limitedEvents
      .map((ev) => {
        const rows = state.onlyMine
          ? ev.entries.filter((e) => e.account === state.myAccount)
          : ev.entries;
        return `
        <section class="panel-card">
          <div class="panel-head">
            <div>
              <h3 class="panel-title">${esc(ev.title)}</h3>
              <p class="panel-sub">${esc(ev.ruleBrief)}</p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="countdown-box tabular" data-countdown-end="${esc(ev.endsAt)}">
                剩餘 ${formatRemaining(ev.endsAt, nowMs)}
              </span>
            </div>
          </div>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>即時排名</th>
                  <th>會員</th>
                  <th>帳號（遮罩）</th>
                  <th>即時成績</th>
                  <th>對應限時獎項</th>
                  <th>進度</th>
                </tr>
              </thead>
              <tbody>
                ${
                  rows.length === 0
                    ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:20px;">本限時活動無本人上榜紀錄</td></tr>`
                    : rows
                        .map((r) => {
                          const isMine = r.account === state.myAccount;
                          return `
                          <tr class="${isMine ? "row-mine" : ""}">
                            <td><span class="rank-num tabular ${r.rank === 1 ? "top1" : ""}">${r.rank}</span></td>
                            <td>
                              ${esc(r.winnerMask)}
                              ${isMine ? `<span class="mine-tag" style="margin-left:6px;">本人</span>` : ""}
                            </td>
                            <td class="tabular" style="color:var(--text-secondary)">${esc(r.maskedAccount)}</td>
                            <td class="tabular" style="font-weight:600">${esc(r.metric)}</td>
                            <td>${esc(r.reward)}</td>
                            <td><span class="status-badge ${r.rank === 1 ? "gold" : "green"}">${esc(r.status)}</span></td>
                          </tr>`;
                        })
                        .join("")
                }
              </tbody>
            </table>
          </div>
        </section>`;
      })
      .join("");
  }
}

/**
 * Lightweight in-place text update for countdown badges — avoids re-rendering DOM!
 */
export function tickEventCountdowns(root: HTMLElement): void {
  const nowMs = Date.now();
  root.querySelectorAll<HTMLElement>("[data-countdown-end]").forEach((el) => {
    const end = el.dataset.countdownEnd;
    if (end) {
      el.textContent = `剩餘 ${formatRemaining(end, nowMs)}`;
    }
  });
}
