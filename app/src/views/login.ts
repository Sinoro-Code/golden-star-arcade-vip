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
              <span class="field-label" aria-hidden="true">&nbsp;</span>
            </div>
            <input
              id="account-input"
              class="field-input tabular"
              type="text"
              inputmode="none"
              virtualkeyboardpolicy="manual"
              pattern="[0-9]*"
              maxlength="9"
              placeholder="帳號"
              aria-label="帳號"
              autocomplete="off"
              required
            />
          </div>

          <div class="field-group">
            <div class="field-label-row">
              <span class="field-label" aria-hidden="true">&nbsp;</span>
            </div>
            <input
              id="password-input"
              class="field-input tabular"
              type="password"
              inputmode="none"
              virtualkeyboardpolicy="manual"
              pattern="[0-9]*"
              maxlength="4"
              placeholder="密碼"
              aria-label="密碼"
              autocomplete="off"
              required
            />
          </div>

          <button id="login-submit" class="btn-primary" type="submit" style="margin-top:8px;">
            安全驗證並登入
          </button>
        </form>
      </section>

      <div id="numpad-dock" class="numpad-dock" aria-hidden="true" role="group" aria-label="數字鍵盤">
        <div class="numpad-grid">
          <button type="button" class="numpad-key tabular" data-digit="1">1</button>
          <button type="button" class="numpad-key tabular" data-digit="2">2</button>
          <button type="button" class="numpad-key tabular" data-digit="3">3</button>
          <button type="button" class="numpad-key tabular" data-digit="4">4</button>
          <button type="button" class="numpad-key tabular" data-digit="5">5</button>
          <button type="button" class="numpad-key tabular" data-digit="6">6</button>
          <button type="button" class="numpad-key tabular" data-digit="7">7</button>
          <button type="button" class="numpad-key tabular" data-digit="8">8</button>
          <button type="button" class="numpad-key tabular" data-digit="9">9</button>
          <button type="button" class="numpad-key numpad-key-del" data-action="close" aria-label="收起鍵盤">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>
          <button type="button" class="numpad-key tabular" data-digit="0">0</button>
          <button type="button" class="numpad-key numpad-key-del" data-action="backspace" aria-label="刪除">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 5H9l-7 7 7 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/>
              <line x1="18" y1="9" x2="12" y2="15"/>
              <line x1="12" y1="9" x2="18" y2="15"/>
            </svg>
          </button>
        </div>
      </div>
    </main>
  `;

  const loginShell = root.querySelector<HTMLElement>(".login-shell")!;
  const form = root.querySelector<HTMLFormElement>("#login-form")!;
  const acctInput = root.querySelector<HTMLInputElement>("#account-input")!;
  const pwdInput = root.querySelector<HTMLInputElement>("#password-input")!;
  const errBanner = root.querySelector<HTMLElement>("#login-error")!;
  const submitBtn = root.querySelector<HTMLButtonElement>("#login-submit")!;
  const numpadDock = root.querySelector<HTMLElement>("#numpad-dock")!;

  let activeInput: HTMLInputElement | null = null;
  let repeatDelayTimer: number | null = null;
  let repeatIntervalTimer: number | null = null;

  const stopBackspaceRepeat = () => {
    if (repeatDelayTimer !== null) {
      window.clearTimeout(repeatDelayTimer);
      repeatDelayTimer = null;
    }
    if (repeatIntervalTimer !== null) {
      window.clearInterval(repeatIntervalTimer);
      repeatIntervalTimer = null;
    }
  };

  const openKeypad = (target: HTMLInputElement) => {
    activeInput = target;
    numpadDock.classList.add("is-open");
    numpadDock.setAttribute("aria-hidden", "false");
  };

  const closeKeypad = (shouldBlur = true) => {
    stopBackspaceRepeat();
    if (shouldBlur) {
      activeInput?.blur();
    }
    activeInput = null;
    numpadDock.classList.remove("is-open");
    numpadDock.setAttribute("aria-hidden", "true");
  };

  const showError = (msg: string | null) => {
    if (!msg) {
      errBanner.hidden = true;
      errBanner.textContent = "";
    } else {
      errBanner.hidden = false;
      errBanner.textContent = msg;
    }
  };

  const insertDigit = (digit: string) => {
    const target = activeInput;
    if (!target) return;
    const maxLen = target === acctInput ? 9 : 4;
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? start;
    if (start === end && target.value.length >= maxLen) {
      return;
    }
    const next = (
      target.value.slice(0, start) +
      digit +
      target.value.slice(end)
    ).slice(0, maxLen);
    target.value = next;
    const nextPos = Math.min(start + 1, next.length);
    target.setSelectionRange(nextPos, nextPos);
    target.classList.remove("is-error");
    showError(null);
  };

  const deleteBackward = () => {
    const target = activeInput;
    if (!target || target.value.length === 0) return;
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? start;
    let next: string;
    let pos: number;
    if (start !== end) {
      next = target.value.slice(0, start) + target.value.slice(end);
      pos = start;
    } else if (start > 0) {
      next = target.value.slice(0, start - 1) + target.value.slice(start);
      pos = start - 1;
    } else {
      return;
    }
    target.value = next;
    target.setSelectionRange(pos, pos);
    target.classList.remove("is-error");
    showError(null);
  };

  for (const input of [acctInput, pwdInput]) {
    input.addEventListener("focus", () => openKeypad(input));
    input.addEventListener("pointerdown", () => openKeypad(input));
    input.addEventListener("blur", stopBackspaceRepeat);
  }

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

  numpadDock.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".numpad-key");
    if (!btn) return;

    const digit = btn.dataset.digit;
    if (digit !== undefined) {
      stopBackspaceRepeat();
      insertDigit(digit);
      return;
    }

    if (btn.dataset.action === "close") {
      closeKeypad(true);
      return;
    }

    if (btn.dataset.action === "backspace") {
      stopBackspaceRepeat();
      deleteBackward();
      repeatDelayTimer = window.setTimeout(() => {
        repeatIntervalTimer = window.setInterval(deleteBackward, 75);
      }, 380);
    }
  });

  for (const ev of ["pointerup", "pointercancel", "pointerleave"] as const) {
    numpadDock.addEventListener(ev, stopBackspaceRepeat);
  }

  loginShell.addEventListener("pointerdown", (e) => {
    const target = e.target as Node;
    if (
      target !== acctInput &&
      target !== pwdInput &&
      target !== submitBtn &&
      !submitBtn.contains(target) &&
      !numpadDock.contains(target)
    ) {
      closeKeypad(true);
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    stopBackspaceRepeat();
    const acct = sanitizeNumericInput(acctInput.value, 9);
    const pwd = sanitizeNumericInput(pwdInput.value, 4);
    acctInput.value = acct;
    pwdInput.value = pwd;

    const acctRes = validateAccount(acct);
    if (!acctRes.valid) {
      acctInput.classList.add("is-error");
      showError(acctRes.error || "帳號格式錯誤");
      openKeypad(acctInput);
      acctInput.focus();
      return;
    }

    const pwdRes = validatePassword(pwd);
    if (!pwdRes.valid) {
      pwdInput.classList.add("is-error");
      showError(pwdRes.error || "密碼格式錯誤");
      openKeypad(pwdInput);
      pwdInput.focus();
      return;
    }

    closeKeypad(false);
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
