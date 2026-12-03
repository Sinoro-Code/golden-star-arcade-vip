import {
  getConnectionMode,
  getServerUrl,
  setConnectionConfig,
  type ConnectionMode,
} from "../lib/api";
import { esc } from "../lib/format";
import {
  sanitizeNumericInput,
  validateAccount,
  validatePassword,
} from "../lib/validation";

export interface LoginViewCallbacks {
  onSubmit: (account: string, password: string, confirmed18: boolean) => Promise<void>;
}

export function renderLoginView(
  root: HTMLElement,
  callbacks: LoginViewCallbacks
): void {
  const mode = getConnectionMode();
  const savedUrl = getServerUrl();

  root.innerHTML = `
    <main class="login-shell">
      <section class="login-card" aria-label="電子遊戲場會員登入">
        <header class="brand-header">
          <div class="brand-mark">
            <div class="brand-emblem" aria-hidden="true">GS</div>
            <div>
              <h1 class="brand-title">金星殿 VIP 會員端</h1>
              <p class="brand-sub">${mode === "demo" ? "本機離線測試模式（免架伺服器）" : "場內伺服器即時連線模式"}</p>
            </div>
          </div>
        </header>

        <div id="login-error" class="login-error-banner" hidden role="alert"></div>

        <form id="login-form" novalidate autocomplete="off">
          <div class="field-group">
            <div class="field-label-row">
              <label class="field-label" for="account-input">會員帳號</label>
            </div>
            <input
              id="account-input"
              class="field-input tabular"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="9"
              placeholder="例：80100301"
              autocomplete="username"
              required
            />
          </div>

          <div class="field-group">
            <div class="field-label-row">
              <label class="field-label" for="password-input">會員密碼</label>
            </div>
            <input
              id="password-input"
              class="field-input tabular"
              type="password"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="4"
              placeholder="••••"
              autocomplete="current-password"
              required
            />
          </div>

          <button id="login-submit" class="btn-primary" type="submit" style="margin-top:8px;">
            安全驗證並登入
          </button>
        </form>

        <div class="demo-strip">
          <p class="demo-strip-title">快速測試帳號（點擊自動填入）：</p>
          <div class="demo-pills">
            <button type="button" class="demo-pill tabular" data-acct="80100301" data-pwd="4827">
              80100301 / 4827（黑金VIP）
            </button>
            <button type="button" class="demo-pill tabular" data-acct="75061802" data-pwd="9104">
              75061802 / 9104（鑽石VIP）
            </button>
            <button type="button" class="demo-pill tabular" data-acct="92031501" data-pwd="3319">
              92031501 / 3319（星級會員）
            </button>
            <button type="button" class="demo-pill danger-test tabular" data-acct="100051201" data-pwd="1234">
              100051201（未滿18歲攔截）
            </button>
          </div>
        </div>

        <details class="demo-strip" style="margin-top:14px;">
          <summary style="cursor:pointer;font-size:12px;color:var(--text-secondary);user-select:none;">
            連線設定：目前為「${mode === "demo" ? "本機離線測試" : "正式伺服器"}」
          </summary>
          <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">
            <div class="seg-tabs" style="width:100%;">
              <button type="button" id="mode-demo-btn" class="seg-btn ${mode === "demo" ? "active" : ""}" style="flex:1;">
                本機離線測試
              </button>
              <button type="button" id="mode-server-btn" class="seg-btn ${mode === "server" ? "active" : ""}" style="flex:1;">
                連線正式伺服器
              </button>
            </div>
            <div id="server-url-box" ${mode === "demo" ? "hidden" : ""} style="display:flex;flex-direction:column;gap:6px;">
              <input
                id="server-url-input"
                type="url"
                value="${esc(savedUrl)}"
                placeholder="例如：https://vip.yourdomain.com 或 http://192.168.1.50:8787"
                style="height:38px;padding:0 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border-strong);font-size:12.5px;"
              />
              <button type="button" id="save-server-btn" class="icon-btn" style="justify-content:center;">
                儲存伺服器網址
              </button>
            </div>
          </div>
        </details>
      </section>
    </main>
  `;

  const form = root.querySelector<HTMLFormElement>("#login-form")!;
  const acctInput = root.querySelector<HTMLInputElement>("#account-input")!;
  const pwdInput = root.querySelector<HTMLInputElement>("#password-input")!;
  const errBanner = root.querySelector<HTMLElement>("#login-error")!;
  const submitBtn = root.querySelector<HTMLButtonElement>("#login-submit")!;

  const switchMode = (next: ConnectionMode) => {
    const urlInput = root.querySelector<HTMLInputElement>("#server-url-input");
    setConnectionConfig(next, urlInput ? urlInput.value : savedUrl);
    renderLoginView(root, callbacks);
  };

  root.querySelector("#mode-demo-btn")?.addEventListener("click", () => switchMode("demo"));
  root.querySelector("#mode-server-btn")?.addEventListener("click", () => switchMode("server"));
  root.querySelector("#save-server-btn")?.addEventListener("click", () => switchMode("server"));

  const showError = (msg: string | null) => {
    if (!msg) {
      errBanner.hidden = true;
      errBanner.textContent = "";
    } else {
      errBanner.hidden = false;
      errBanner.textContent = msg;
    }
  };

  acctInput.addEventListener("input", () => {
    const clean = sanitizeNumericInput(acctInput.value, 9);
    if (acctInput.value !== clean) {
      acctInput.value = clean;
    }
    acctInput.classList.remove("is-error");
    showError(null);
  });

  pwdInput.addEventListener("input", () => {
    const clean = sanitizeNumericInput(pwdInput.value, 4);
    if (pwdInput.value !== clean) {
      pwdInput.value = clean;
    }
    pwdInput.classList.remove("is-error");
    showError(null);
  });

  root.querySelectorAll<HTMLButtonElement>(".demo-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      acctInput.value = sanitizeNumericInput(btn.dataset.acct || "", 9);
      pwdInput.value = sanitizeNumericInput(btn.dataset.pwd || "", 4);
      acctInput.classList.remove("is-error");
      pwdInput.classList.remove("is-error");
      showError(null);
      acctInput.focus();
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const acct = sanitizeNumericInput(acctInput.value, 9);
    const pwd = sanitizeNumericInput(pwdInput.value, 4);
    acctInput.value = acct;
    pwdInput.value = pwd;

    const acctRes = validateAccount(acct);
    if (!acctRes.valid) {
      acctInput.classList.add("is-error");
      showError(acctRes.error || "帳號格式錯誤");
      acctInput.focus();
      return;
    }

    const pwdRes = validatePassword(pwd);
    if (!pwdRes.valid) {
      pwdInput.classList.add("is-error");
      showError(pwdRes.error || "密碼格式錯誤");
      pwdInput.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "驗證中…";
    showError(null);

    try {
      await callbacks.onSubmit(acct, pwd, true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "登入失敗，請稍後再試";
      showError(msg);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "安全驗證並登入";
    }
  });
}
