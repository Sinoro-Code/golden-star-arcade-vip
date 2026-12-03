export interface AccountValidationResult {
  valid: boolean;
  error?: string;
  underAge?: boolean;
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
 * Validates ROC birth-date + 2-digit registration serial account format:
 * - Strictly 8 or 9 ASCII digits (e.g. 80100301 -> ROC 80/10/03 #01, 100051202 -> ROC 100/05/12 #02)
 * - Valid Gregorian calendar date including leap years
 * - Serial in 01..99
 * - Verified >= 18 years old as of `now`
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
      error: "帳號長度必須為 8 或 9 位數（民國年月日＋兩位數編號）",
    };
  }

  const n = account.length;
  const rocYear = Number(account.slice(0, n - 6));
  const month = Number(account.slice(n - 6, n - 4));
  const day = Number(account.slice(n - 4, n - 2));
  const serial = Number(account.slice(n - 2));

  if (serial < 1 || serial > 99) {
    return { valid: false, error: "末兩位辦理編號必須為 01 至 99" };
  }

  const gregYear = rocYear + 1911;
  if (rocYear < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
    return { valid: false, error: "民國出生年月日無效，請檢查月份與日期" };
  }

  const dob = new Date(gregYear, month - 1, day);
  if (
    dob.getFullYear() !== gregYear ||
    dob.getMonth() !== month - 1 ||
    dob.getDate() !== day
  ) {
    return { valid: false, error: "該民國日期不存在（請確認大小月或閏年）" };
  }

  if (dob.getTime() > now.getTime()) {
    return { valid: false, error: "出生日期不可晚於今天" };
  }

  let age = now.getFullYear() - gregYear;
  const mDiff = now.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < day)) {
    age--;
  }

  const pad2 = (v: number) => String(v).padStart(2, "0");
  const summary = `民國 ${rocYear} 年 ${pad2(month)} 月 ${pad2(day)} 日・第 ${pad2(serial)} 位會員（${age} 歲）`;

  if (age < 18) {
    return {
      valid: false,
      underAge: true,
      rocYear,
      gregYear,
      month,
      day,
      serial,
      age,
      summary,
      error: `偵測年齡為 ${age} 歲（未滿 18 歲），限制級電子遊戲場禁止登入`,
    };
  }

  return {
    valid: true,
    rocYear,
    gregYear,
    month,
    day,
    serial,
    age,
    summary,
  };
}

/**
 * Validates password: strictly 4 ASCII digits (身分證末四碼).
 */
export function validatePassword(password: string): {
  valid: boolean;
  error?: string;
} {
  if (!/^[0-9]+$/.test(password)) {
    return { valid: false, error: "密碼只能輸入阿拉伯數字（0–9）" };
  }
  if (password.length !== 4) {
    return { valid: false, error: "密碼必須為 4 位數（身分證末四碼）" };
  }
  return { valid: true };
}
