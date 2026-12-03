import { resolveMediaUrl } from "../lib/api";
import { esc } from "../lib/format";
import type { JackpotPhoto, JackpotVideo, JackpotSubTab } from "../lib/types";

export interface JackpotsViewState {
  subTab: JackpotSubTab;
  onlyMine: boolean;
  myAccount: string;
  photos: JackpotPhoto[];
  videos: JackpotVideo[];
}

export function renderJackpotsView(
  container: HTMLElement,
  state: JackpotsViewState,
  onSubTabChange: (sub: JackpotSubTab) => void,
  onToggleMine: () => void,
  onOpenLightbox: (photo: JackpotPhoto) => void
): void {
  const photos = state.onlyMine
    ? state.photos.filter((p) => p.winnerAccount === state.myAccount)
    : state.photos;
  const videos = state.onlyMine
    ? state.videos.filter((v) => v.winnerAccount === state.myAccount)
    : state.videos;

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title">開大獎實況殿堂</h2>
        <p class="section-desc">縮圖採 WebP 超輕量快取；影片點擊後才按需硬體解碼串流，零待機耗電</p>
      </div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
        <div class="seg-tabs" role="tablist">
          <button type="button" class="seg-btn ${state.subTab === "photos" ? "active" : ""}" data-sub="photos">
            開大獎相片（${state.photos.length}）
          </button>
          <button type="button" class="seg-btn ${state.subTab === "videos" ? "active" : ""}" data-sub="videos">
            開大獎影片（${state.videos.length}）
          </button>
        </div>
        <button type="button" id="toggle-mine-jp" class="toggle-chip ${state.onlyMine ? "active" : ""}">
          ${state.onlyMine ? "✓ 僅看我的紀錄" : "只看我的大獎"}
        </button>
      </div>
    </div>
    <div id="jackpots-body"></div>
  `;

  container.querySelectorAll<HTMLButtonElement>("[data-sub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onSubTabChange(btn.dataset.sub as JackpotSubTab);
    });
  });

  container.querySelector("#toggle-mine-jp")?.addEventListener("click", onToggleMine);

  const body = container.querySelector<HTMLElement>("#jackpots-body")!;

  if (state.subTab === "photos") {
    if (photos.length === 0) {
      body.innerHTML = `<div class="empty-state">目前沒有符合條件的開大獎相片</div>`;
      return;
    }
    body.innerHTML = `
      <div class="media-grid">
        ${photos
          .map((p) => {
            const isMine = p.winnerAccount === state.myAccount;
            return `
            <article class="media-card">
              <div class="media-thumb-wrap" data-photo-id="${esc(p.id)}" role="button" tabindex="0" aria-label="檢視大圖：${esc(p.title)}">
                <img
                  src="${esc(resolveMediaUrl(p.thumbUrl))}"
                  alt="${esc(p.title)}"
                  width="480"
                  height="270"
                  loading="lazy"
                  decoding="async"
                />
                <span class="media-badge-tl tabular">${esc(p.machineCode)}・${esc(p.multiplier)}</span>
                <span class="media-badge-br">${esc(p.zone)}</span>
              </div>
              <div class="media-body">
                <h3 class="media-title">${esc(p.title)}</h3>
                <div class="media-score-row">
                  <span class="score-highlight tabular">${esc(p.winScore)}</span>
                  ${isMine ? `<span class="mine-tag">本人爆獎</span>` : ""}
                </div>
                <div class="media-meta-row">
                  <span>${esc(p.winnerMask)}</span>
                  <span class="tabular">${esc(p.capturedAt)}</span>
                </div>
              </div>
            </article>`;
          })
          .join("")}
      </div>
    `;

    body.querySelectorAll<HTMLElement>("[data-photo-id]").forEach((el) => {
      const open = () => {
        const found = photos.find((p) => p.id === el.dataset.photoId);
        if (found) onOpenLightbox(found);
      };
      el.addEventListener("click", open);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });
  } else {
    if (videos.length === 0) {
      body.innerHTML = `<div class="empty-state">目前沒有符合條件的開大獎影片</div>`;
      return;
    }
    body.innerHTML = `
      <div class="media-grid">
        ${videos
          .map((v) => {
            const isMine = v.winnerAccount === state.myAccount;
            return `
            <article class="media-card">
              <div class="media-thumb-wrap" data-video-id="${esc(v.id)}">
                <img
                  src="${esc(resolveMediaUrl(v.posterUrl))}"
                  alt="${esc(v.title)}"
                  width="480"
                  height="270"
                  loading="lazy"
                  decoding="async"
                />
                <span class="media-badge-tl tabular">${esc(v.machineCode)}・${esc(v.multiplier)}</span>
                <span class="media-badge-br tabular">00:${String(v.durationSec).padStart(2, "0")} ・ ${v.fileSizeKb} KB</span>
                <button type="button" class="play-overlay-btn" aria-label="播放影片：${esc(v.title)}">
                  <span class="play-circle">▶</span>
                </button>
              </div>
              <div class="media-body">
                <h3 class="media-title">${esc(v.title)}</h3>
                <div class="media-score-row">
                  <span class="score-highlight tabular">${esc(v.winScore)}</span>
                  ${isMine ? `<span class="mine-tag">本人實錄</span>` : ""}
                </div>
                <div class="media-meta-row">
                  <span>${esc(v.winnerMask)}</span>
                  <span class="tabular">${esc(v.capturedAt)}</span>
                </div>
              </div>
            </article>`;
          })
          .join("")}
      </div>
    `;

    // On-demand video mount: zero video bytes downloaded until user explicitly clicks Play!
    body.querySelectorAll<HTMLElement>("[data-video-id]").forEach((wrap) => {
      wrap.addEventListener("click", () => {
        if (wrap.querySelector("video")) return;
        const vid = videos.find((v) => v.id === wrap.dataset.videoId);
        if (!vid) return;

        // Pause any other active videos to save hardware decoder power
        document.querySelectorAll("video").forEach((other) => other.pause());

        const videoEl = document.createElement("video");
        videoEl.src = resolveMediaUrl(vid.videoUrl);
        videoEl.poster = resolveMediaUrl(vid.posterUrl);
        videoEl.controls = true;
        videoEl.autoplay = true;
        videoEl.playsInline = true;
        videoEl.preload = "metadata";
        wrap.innerHTML = "";
        wrap.appendChild(videoEl);
      });
    });
  }
}
