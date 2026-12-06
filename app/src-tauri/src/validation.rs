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

/// Development-stage validator:
/// - ASCII digits only ('0'..='9')
/// - Length strictly 8 or 9
/// - Optionally extracts ROC birth-date metadata when valid
pub fn check_roc_account(account: &str, ref_year: u16, ref_month: u8, ref_day: u8) -> RocAccountCheck {
    if !account.bytes().all(|b| b.is_ascii_digit()) || (account.len() != 8 && account.len() != 9) {
        return RocAccountCheck {
            valid: false,
            roc_year: 0,
            greg_year: 0,
            month: 0,
            day: 0,
            serial: 0,
            error: Some("帳號僅限 8 或 9 位阿拉伯數字".to_string()),
        };
    }

    let n = account.len();
    let roc_year: u16 = account[..n - 6].parse().unwrap_or(0);
    let month: u8 = account[n - 6..n - 4].parse().unwrap_or(0);
    let day: u8 = account[n - 4..n - 2].parse().unwrap_or(0);
    let serial: u8 = account[n - 2..].parse().unwrap_or(0);
    let greg_year = roc_year.saturating_add(1911);
    let max_d = days_in_month(greg_year, month);

    if roc_year > 0
        && max_d > 0
        && day > 0
        && day <= max_d
        && serial > 0
        && serial <= 99
        && (greg_year, month, day) <= (ref_year, ref_month, ref_day)
    {
        return RocAccountCheck {
            valid: true,
            roc_year,
            greg_year,
            month,
            day,
            serial,
            error: None,
        };
    }

    RocAccountCheck {
        valid: true,
        roc_year: 0,
        greg_year: 0,
        month: 0,
        day: 0,
        serial: 0,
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
    fn validates_dev_accounts() {
        let ok = check_roc_account("80100301", 2026, 12, 2);
        assert!(ok.valid);
        assert_eq!(ok.roc_year, 80);
        assert_eq!(ok.greg_year, 1991);
        assert_eq!(ok.serial, 1);

        let young_member = check_roc_account("100051201", 2026, 12, 2);
        assert!(young_member.valid);
        assert_eq!(young_member.roc_year, 100);

        let arbitrary = check_roc_account("12345678", 2026, 12, 2);
        assert!(arbitrary.valid);
        assert_eq!(arbitrary.roc_year, 0);

        let arbitrary9 = check_roc_account("999999999", 2026, 12, 2);
        assert!(arbitrary9.valid);

        assert!(!check_roc_account("1234567", 2026, 12, 2).valid);
        assert!(!check_roc_account("1234567890", 2026, 12, 2).valid);
        assert!(!check_roc_account("8010030A", 2026, 12, 2).valid);
    }

    #[test]
    fn validates_4_digit_password() {
        assert!(check_password("4827"));
        assert!(check_password("0000"));
        assert!(!check_password("482"));
        assert!(!check_password("48271"));
        assert!(!check_password("48a7"));
    }
}
