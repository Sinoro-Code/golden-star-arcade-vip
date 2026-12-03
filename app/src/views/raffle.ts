import { esc } from "../lib/format";
import type { RaffleWinner } from "../lib/types";

export interface RaffleViewState {
  selectedSession: string;
  onlyMine: boolean;
  myAccount: string;
  winners: RaffleWinner[];
}

export function renderRaffleView(
  container: HTMLElement,
  state: RaffleViewState,
  onSessionChange: (session: string) => void,
  onToggleMine: () => void
): void {
  const sessions = Array.from(new Set(state.winners.map((w) => w.session)));
  const filtered = state.winners.filter((w) => {
    if (state.selectedSession !== "all" && w.session !== state.selectedSession) {
      return false;
    }
    if (state.onlyMine && w.account !== state.myAccount) {
      return false;
    }
    return true;
  });

  const myWinCount = state.winners.filter((w) => w.account === state.myAccount).length;

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title">摸彩中獎名單</h2>
        <p class="section-desc">您於近期開獎共中獎 <strong class="tabular" style="color:var(--gold)">${myWinCount}</strong> 次，可直接核對摸彩券號</p>
      </div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
        <div class="seg-tabs" role="tablist">
          <button type="button" class="seg-btn ${state.selectedSession === "all" ? "active" : ""}" data-session="all">
            全部期別
          </button>
          ${sessions
            .map(
              (s) => `
            <button type="button" class="seg-btn ${state.selectedSession === s ? "active" : ""}" data-session="${esc(s)}">
              ${esc(s)}
            </button>`
            )
            .join("")}
        </div>
        <button type="button" id="toggle-mine-raffle" class="toggle-chip ${state.onlyMine ? "active" : ""}">
          ${state.onlyMine ? "✓ 僅顯示本人中獎" : "只看我的中獎"}
        </button>
      </div>
    </div>

    <section class="panel-card">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>獎項等級</th>
              <th>獎品名稱</th>
              <th>摸彩券號</th>
              <th>中獎會員</th>
              <th>期別／開獎日</th>
              <th>兌領狀態</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:28px;">目前無符合篩選條件的中獎紀錄</td></tr>`
                : filtered
                    .map((w) => {
                      const isMine = w.account === state.myAccount;
                      const tierCls =
                        w.tier === "頭獎"
                          ? "gold"
                          : w.tier === "貳獎"
                          ? "amber"
                          : "green";
                      return `
                      <tr class="${isMine ? "row-mine" : ""}">
                        <td><span class="status-badge ${tierCls}">${esc(w.tier)}</span></td>
                        <td style="font-weight:600">${esc(w.prizeName)}</td>
                        <td class="tabular" style="font-family:ui-monospace,Menlo,monospace;color:var(--gold)">${esc(w.ticketNo)}</td>
                        <td>
                          ${esc(w.winnerMask)}
                          <span class="tabular" style="color:var(--text-muted);font-size:12px;"> (${esc(w.maskedAccount)})</span>
                          ${isMine ? `<span class="mine-tag" style="margin-left:6px;">本人中獎</span>` : ""}
                        </td>
                        <td class="tabular" style="color:var(--text-secondary)">${esc(w.session)}・${esc(w.drawDate)}</td>
                        <td>
                          <span class="status-badge ${w.claimed ? "green" : "amber"}">
                            ${w.claimed ? "已兌領" : "尚未領取"}
                          </span>
                        </td>
                      </tr>`;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </section>
  `;

  container.querySelectorAll<HTMLButtonElement>("[data-session]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onSessionChange(btn.dataset.session || "all");
    });
  });

  container.querySelector("#toggle-mine-raffle")?.addEventListener("click", onToggleMine);
}
