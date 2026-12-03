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
      <section class="login-card" aria-label="18禁電子遊戲場會員登入">
        <header class="brand-header">
          <div class="brand-mark">
            <div class="brand-emblem" aria-hidden="true">GS</div>
            <div>
              <h1 class="brand-title">金星殿 VIP 會員端</h1>
              <p class="brand-sub">${mode === "demo" ? "本機離線測試模式（免架伺服器）" : "場內伺服器即時連線模式"}</p>
            </div>
          </div>
          <span class="age-badge">18+ 限制級</span>
        </header>

        <div id="login-error" class="login-error-banner" hidden role="alert"></div>

        <form id="login-form" novalidate autocomplete="off">
          <div class="field-group">
            <div class="field-label-row">
              <label class="field-label" for="account-input">會員帳號（民國年月日＋兩位數編號）</label>
              <span id="account-count" class="field-counter tabular">0 / 8-9 碼</span>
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
            <p id="account-hint" class="field-hint">
              僅限阿拉伯數字，8 或 9 位數（例：民國 80/10/03 第 01 位為 80100301）
            </p>
          </div>

          <div class="field-group">
            <div class="field-label-row">
              <label class="field-label" for="password-input">會員密碼（身分證末四碼）</label>
              <span id="password-count" class="field-counter tabular">0 / 4 碼</span>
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
            <p id="password-hint" class="field-hint">
              僅限 4 位阿拉伯數字
            </p>
          </div>

          <label class="age-check-box">
            <input id="confirm-18" type="checkbox" checked />
            <span class="age-check-text">
              本人聲明已年滿 18 歲，並同意依《電子遊戲場業管理條例》限制級規範使用本會員查詢服務。
            </span>
          </label>

          <button id="login-submit" class="btn-primary" type="submit">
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
  const confirm18 = root.querySelector<HTMLInputElement>("#confirm-18")!;
  const acctCount = root.querySelector<HTMLElement>("#account-count")!;
  const pwdCount = root.querySelector<HTMLElement>("#password-count")!;
  const acctHint = root.querySelector<HTMLElement>("#account-hint")!;
  const pwdHint = root.querySelector<HTMLElement>("#password-hint")!;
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

  const refreshValidationUI = () => {
    const acct = acctInput.value;
    const pwd = pwdInput.value;
    acctCount.textContent = `${acct.length} / 8-9 碼`;
    pwdCount.textContent = `${pwd.length} / 4 碼`;

    if (acct.length === 0) {
      acctInput.classList.remove("is-error");
      acctHint.className = "field-hint";
      acctHint.textContent =
        "僅限阿拉伯數字，8 或 9 位數（例：民國 80/10/03 第 01 位為 80100301）";
    } else if (acct.length < 8) {
      acctInput.classList.remove("is-error");
      acctHint.className = "field-hint";
      acctHint.textContent = `請繼續輸入阿拉伯數字（尚需 ${8 - acct.length}～${9 - acct.length} 碼）`;
    } else {
      const res = validateAccount(acct);
      if (res.valid) {
        acctInput.classList.remove("is-error");
        acctHint.className = "field-hint ok";
        acctHint.textContent = `✓ ${res.summary}・符合 18+ 成年資格`;
      } else {
        acctInput.classList.add("is-error");
        acctHint.className = "field-hint err";
        acctHint.textContent = res.error || "帳號格式無效";
      }
    }

    if (pwd.length === 0) {
      pwdInput.classList.remove("is-error");
      pwdHint.className = "field-hint";
      pwdHint.textContent = "僅限 4 位阿拉伯數字";
    } else if (pwd.length < 4) {
      pwdInput.classList.remove("is-error");
      pwdHint.className = "field-hint";
      pwdHint.textContent = `請輸入身分證末四碼（尚需 ${4 - pwd.length} 碼）`;
    } else {
      const pRes = validatePassword(pwd);
      if (pRes.valid) {
        pwdInput.classList.remove("is-error");
        pwdHint.className = "field-hint ok";
        pwdHint.textContent = "✓ 已輸入 4 位數字密碼";
      } else {
        pwdInput.classList.add("is-error");
        pwdHint.className = "field-hint err";
        pwdHint.textContent = pRes.error || "密碼格式無效";
      }
    }
  };

  acctInput.addEventListener("input", () => {
    const clean = sanitizeNumericInput(acctInput.value, 9);
    if (acctInput.value !== clean) {
      acctInput.value = clean;
    }
    showError(null);
    refreshValidationUI();
  });

  pwdInput.addEventListener("input", () => {
    const clean = sanitizeNumericInput(pwdInput.value, 4);
    if (pwdInput.value !== clean) {
      pwdInput.value = clean;
    }
    showError(null);
    refreshValidationUI();
  });

  root.querySelectorAll<HTMLButtonElement>(".demo-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      acctInput.value = sanitizeNumericInput(btn.dataset.acct || "", 9);
      pwdInput.value = sanitizeNumericInput(btn.dataset.pwd || "", 4);
      showError(null);
      refreshValidationUI();
      acctInput.focus();
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const acct = sanitizeNumericInput(acctInput.value, 9);
    const pwd = sanitizeNumericInput(pwdInput.value, 4);
    acctInput.value = acct;
    pwdInput.value = pwd;

    if (!confirm18.checked) {
      showError("請先勾選確認您已年滿 18 歲");
      return;
    }

    const acctRes = validateAccount(acct);
    if (!acctRes.valid) {
      refreshValidationUI();
      showError(acctRes.error || "帳號格式錯誤");
      acctInput.focus();
      return;
    }

    const pwdRes = validatePassword(pwd);
    if (!pwdRes.valid) {
      refreshValidationUI();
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
