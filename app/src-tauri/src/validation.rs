use serde::Serialize;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RocAccountCheck {
    pub valid: bool,
    pub roc_year: u16,
    pub greg_year: u16,
    pub month: u8,
    pub day: u8,
    pub serial: u8,
    pub error: Option<String>,
}

fn is_leap_year(year: u16) -> bool {
    (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0)
}

fn days_in_month(year: u16, month: u8) -> u8 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if is_leap_year(year) {
                29
            } else {
                28
            }
        }
        _ => 0,
    }
}

/// Pure Rust zero-allocation validator for ROC birth-date + 2-digit serial account:
/// - ASCII digits only ('0'..='9')
/// - Length strictly 8 or 9
/// - Valid Gregorian date + serial 01..=99
/// - Age >= 18 against provided reference (ref_year, ref_month, ref_day)
pub fn check_roc_account(account: &str, ref_year: u16, ref_month: u8, ref_day: u8) -> RocAccountCheck {
    let invalid = |msg: &str| RocAccountCheck {
        valid: false,
        roc_year: 0,
        greg_year: 0,
        month: 0,
        day: 0,
        serial: 0,
        error: Some(msg.to_string()),
    };

    if !account.bytes().all(|b| b.is_ascii_digit()) || (account.len() != 8 && account.len() != 9) {
        return invalid("帳號僅限 8 或 9 位阿拉伯數字");
    }

    let n = account.len();
    let roc_year: u16 = account[..n - 6].parse().unwrap_or(0);
    let month: u8 = account[n - 6..n - 4].parse().unwrap_or(0);
    let day: u8 = account[n - 4..n - 2].parse().unwrap_or(0);
    let serial: u8 = account[n - 2..].parse().unwrap_or(0);

    if serial == 0 || serial > 99 {
        return invalid("末兩位編號必須為 01 至 99");
    }

    let greg_year = roc_year.saturating_add(1911);
    let max_d = days_in_month(greg_year, month);
    if roc_year == 0 || max_d == 0 || day == 0 || day > max_d {
        return invalid("民國出生年月日無效");
    }

    let mut age = ref_year as i32 - greg_year as i32;
    if ref_month < month || (ref_month == month && ref_day < day) {
        age -= 1;
    }

    if age < 18 {
        return RocAccountCheck {
            valid: false,
            roc_year,
            greg_year,
            month,
            day,
            serial,
            error: Some("未滿 18 歲，依規定限制級電子遊戲場禁止登入".to_string()),
        };
    }

    RocAccountCheck {
        valid: true,
        roc_year,
        greg_year,
        month,
        day,
        serial,
        error: None,
    }
}

pub fn check_password(password: &str) -> bool {
    password.len() == 4 && password.bytes().all(|b| b.is_ascii_digit())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_roc_accounts_and_age_gate() {
        let ok = check_roc_account("80100301", 2026, 12, 2);
        assert!(ok.valid);
        assert_eq!(ok.roc_year, 80);
        assert_eq!(ok.greg_year, 1991);
        assert_eq!(ok.serial, 1);

        let underage = check_roc_account("100051201", 2026, 12, 2);
        assert!(!underage.valid);
        assert!(underage.error.unwrap().contains("18"));

        assert!(!check_roc_account("82022901", 2026, 12, 2).valid);
        assert!(check_roc_account("81022901", 2026, 12, 2).valid);
        assert!(!check_roc_account("80100300", 2026, 12, 2).valid);
        assert!(!check_roc_account("8010030A", 2026, 12, 2).valid);
    }

    #[test]
    fn validates_4_digit_password() {
        assert!(check_password("4827"));
        assert!(!check_password("482"));
        assert!(!check_password("48271"));
        assert!(!check_password("48a7"));
    }
}
