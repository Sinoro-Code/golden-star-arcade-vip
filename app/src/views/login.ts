import {
  sanitizeNumericInput,
  validateAccount,
  validatePassword,
} from "../lib/validation";

export interface LoginViewCallbacks {
  onSubmit: (account: string, password: string) => Promise<void>;
}

export function renderLoginView(
  root: HTMLElement,
  callbacks: LoginViewCallbacks
): void {
  root.innerHTML = `
    <main class="login-shell">
      <section class="login-card" aria-label="電子遊戲場會員登入">
        <header class="brand-header">
          <div class="brand-mark">
            <div class="brand-emblem" aria-hidden="true">GS</div>
            <div>
              <h1 class="brand-title">金星殿</h1>
            </div>
          </div>
        </header>

        <div id="login-error" class="login-error-banner" hidden role="alert"></div>

        <form id="login-form" novalidate autocomplete="off">
          <div class="field-group">
            <div class="field-label-row">
              <label class="field-label" for="account-input">會員帳號</label>
            </div>
            <div class="pin-visible-wrap">
              <input
                id="account-input"
                class="field-input tabular pin-visible-input"
                type="password"
                inputmode="numeric"
                pattern="[0-9]*"
                maxlength="9"
                enterkeyhint="next"
                placeholder=""
                autocomplete="off"
                required
              />
              <div id="account-display" class="pin-visible-display tabular" aria-hidden="true"><span class="pin-placeholder">帳號</span></div>
            </div>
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
              enterkeyhint="done"
              placeholder="密碼"
              autocomplete="current-password"
              required
            />
          </div>

          <button id="login-submit" class="btn-primary" type="submit" style="margin-top:8px;">
            安全驗證並登入
          </button>
        </form>
      </section>
    </main>
  `;

  const form = root.querySelector<HTMLFormElement>("#login-form")!;
  const acctInput = root.querySelector<HTMLInputElement>("#account-input")!;
  const acctDisplay = root.querySelector<HTMLElement>("#account-display")!;
  const pwdInput = root.querySelector<HTMLInputElement>("#password-input")!;
  const errBanner = root.querySelector<HTMLElement>("#login-error")!;
  const submitBtn = root.querySelector<HTMLButtonElement>("#login-submit")!;

  const showError = (msg: string | null) => {
    if (!msg) {
      errBanner.hidden = true;
      errBanner.textContent = "";
    } else {
      errBanner.hidden = false;
      errBanner.textContent = msg;
    }
  };

  const syncAccountDisplay = () => {
    const val = acctInput.value;
    const focused = document.activeElement === acctInput;

    if (val.length === 0) {
      const ph = document.createElement("span");
      ph.className = "pin-placeholder";
      ph.textContent = "帳號";
      if (focused) {
        const caret = document.createElement("span");
        caret.className = "pin-caret";
        acctDisplay.replaceChildren(caret, ph);
      } else {
        acctDisplay.replaceChildren(ph);
      }
      return;
    }

    if (!focused) {
      acctDisplay.replaceChildren(document.createTextNode(val));
      return;
    }

    const pos = acctInput.selectionStart ?? val.length;
    const before = val.slice(0, pos);
    const after = val.slice(pos);
    const caret = document.createElement("span");
    caret.className = "pin-caret";
    const nodes: Node[] = [];
    if (before) nodes.push(document.createTextNode(before));
    nodes.push(caret);
    if (after) nodes.push(document.createTextNode(after));
    acctDisplay.replaceChildren(...nodes);
  };

  acctInput.addEventListener("input", () => {
    const clean = sanitizeNumericInput(acctInput.value, 9);
    if (acctInput.value !== clean) {
      acctInput.value = clean;
    }
    acctInput.classList.remove("is-error");
    showError(null);
    syncAccountDisplay();
  });

  for (const ev of ["focus", "blur", "click", "keyup", "select"] as const) {
    acctInput.addEventListener(ev, syncAccountDisplay);
  }

  pwdInput.addEventListener("input", () => {
    const clean = sanitizeNumericInput(pwdInput.value, 4);
    if (pwdInput.value !== clean) {
      pwdInput.value = clean;
    }
    pwdInput.classList.remove("is-error");
    showError(null);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const acct = sanitizeNumericInput(acctInput.value, 9);
    const pwd = sanitizeNumericInput(pwdInput.value, 4);
    acctInput.value = acct;
    pwdInput.value = pwd;
    syncAccountDisplay();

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
      await callbacks.onSubmit(acct, pwd);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "登入失敗，請稍後再試";
      showError(msg);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "安全驗證並登入";
    }
  });
}
