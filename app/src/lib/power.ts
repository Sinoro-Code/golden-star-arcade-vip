/**
 * Adaptive Power Manager
 * Ensures minimum battery & CPU drain across Android, iOS, Windows, macOS:
 * 1. Immediately pauses all active <video> decoders when hidden/backgrounded.
 * 2. Disconnects SSE when screen locks or app goes background (zero background wakeups).
 * 3. Runs countdown tickers ONLY when visible and explicitly subscribed.
 * 4. Supports Ultra Eco Mode (zero SSE connection; manual/on-open ETag 304 sync only).
 */

type VisibilityListener = (visible: boolean) => void;

class PowerManager {
  private listeners = new Set<VisibilityListener>();
  private ecoMode = false;
  private isVisible = typeof document !== "undefined" ? !document.hidden : true;

  constructor() {
    const saved = localStorage.getItem("gs_eco_mode");
    if (saved === "1") {
      this.ecoMode = true;
    }

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        this.isVisible = !document.hidden;
        if (!this.isVisible) {
          this.pauseAllMedia();
        }
        this.listeners.forEach((fn) => fn(this.isVisible));
      });
    }

    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", () => {
        this.pauseAllMedia();
      });
    }
  }

  public get visible(): boolean {
    return this.isVisible;
  }

  public get eco(): boolean {
    return this.ecoMode;
  }

  public setEcoMode(enabled: boolean): void {
    this.ecoMode = enabled;
    localStorage.setItem("gs_eco_mode", enabled ? "1" : "0");
    this.listeners.forEach((fn) => fn(this.isVisible));
  }

  public onVisibilityChange(fn: VisibilityListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public pauseAllMedia(): void {
    document.querySelectorAll("video").forEach((v) => {
      if (!v.paused) {
        v.pause();
      }
    });
  }
}

export const powerManager = new PowerManager();
