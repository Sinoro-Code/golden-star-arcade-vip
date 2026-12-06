export interface AccountValidationResult {
  valid: boolean;
  error?: string;
  rocYear?: number;
  gregYear?: number;
  month?: number;
  day?: number;
  serial?: number;
  age?: number;
  summary?: string;
}

/**
 * Strips any character outside ASCII digits '0'-'9' and enforces maxLen.
 * Also automatically rejects full-width digits, spaces, symbols, and letters.
 */
export function sanitizeNumericInput(raw: string, maxLen: number): string {
  let out = "";
  for (let i = 0; i < raw.length && out.length < maxLen; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      out += raw[i];
    }
  }
  return out;
}

/**
 * Development-stage account validator:
 * - Strictly ASCII digits ('0'-'9')
 * - Length strictly 8 or 9 digits
 * - Optionally parses ROC birth-date metadata when valid
 */
export function validateAccount(
  account: string,
  now: Date = new Date()
): AccountValidationResult {
  if (!/^[0-9]+$/.test(account)) {
    return { valid: false, error: "帳號只能輸入阿拉伯數字（0–9）" };
  }
  if (account.length !== 8 && account.length !== 9) {
    return {
      valid: false,
      error: "帳號長度必須為 8 或 9 位數",
    };
  }

  const n = account.length;
  const rocYear = Number(account.slice(0, n - 6));
  const month = Number(account.slice(n - 6, n - 4));
  const day = Number(account.slice(n - 4, n - 2));
  const serial = Number(account.slice(n - 2));
  const gregYear = rocYear + 1911;

  if (
    rocYear >= 1 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= 31 &&
    serial >= 1 &&
    serial <= 99
  ) {
    const dob = new Date(gregYear, month - 1, day);
    if (
      dob.getFullYear() === gregYear &&
      dob.getMonth() === month - 1 &&
      dob.getDate() === day &&
      dob.getTime() <= now.getTime()
    ) {
      let age = now.getFullYear() - gregYear;
      const mDiff = now.getMonth() + 1 - month;
      if (mDiff < 0 || (mDiff === 0 && now.getDate() < day)) {
        age--;
      }
      const pad2 = (v: number) => String(v).padStart(2, "0");
      return {
        valid: true,
        rocYear,
        gregYear,
        month,
        day,
        serial,
        age,
        summary: `民國 ${rocYear} 年 ${pad2(month)} 月 ${pad2(day)} 日`,
      };
    }
  }

  return { valid: true };
}

/**
 * Validates password: strictly 4 ASCII digits.
 */
export function validatePassword(password: string): {
  valid: boolean;
  error?: string;
} {
  if (!/^[0-9]+$/.test(password)) {
    return { valid: false, error: "密碼只能輸入阿拉伯數字（0–9）" };
  }
  if (password.length !== 4) {
    return { valid: false, error: "密碼必須為 4 位數" };
  }
  return { valid: true };
}
