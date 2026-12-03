package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

var (
	ErrAccountFormat   = errors.New("帳號僅限輸入 8 或 9 位阿拉伯數字（民國年月日＋兩位數編號）")
	ErrAccountDate     = errors.New("帳號內的民國出生年月日格式無效，請確認後重試")
	ErrAccountSerial   = errors.New("帳號末兩位編號必須為 01 至 99")
	ErrUnderAge        = errors.New("未滿 18 歲，依規定限制級電子遊戲場僅限成年會員登入")
	ErrPasswordFormat  = errors.New("密碼僅限輸入 4 位阿拉伯數字（身分證末四碼）")
	ErrInvalidCreds    = errors.New("帳號或密碼錯誤，請確認會員帳號與身分證末四碼")
	ErrUnauthorized    = errors.New("登入憑證無效或已過期，請重新登入")
)

// ParsedAccount holds the decoded ROC birth date and daily registration serial.
type ParsedAccount struct {
	Raw          string `json:"account"`
	ROCYear      int    `json:"rocYear"`
	GregYear     int    `json:"gregYear"`
	Month        int    `json:"month"`
	Day          int    `json:"day"`
	Serial       int    `json:"serial"`
	Age          int    `json:"age"`
	BirthDateROC string `json:"birthDateRoc"`
}

// isASCIIDigits returns true iff every byte in s is between '0' and '9'.
func isASCIIDigits(s string) bool {
	if len(s) == 0 {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

// ValidateAccount parses and validates:
// - Strictly ASCII digits ('0'-'9')
// - Length strictly 8 or 9 digits: [ROC Year (2 or 3 digits)][MM (2)][DD (2)][Serial (2)]
// - Valid Gregorian calendar date (including leap years)
// - Serial in 01..99
// - Age >= 18 on `now` in Asia/Taipei (UTC+8)
func ValidateAccount(account string, now time.Time) (ParsedAccount, error) {
	if !isASCIIDigits(account) || (len(account) != 8 && len(account) != 9) {
		return ParsedAccount{}, ErrAccountFormat
	}

	n := len(account)
	yearStr := account[:n-6]
	monthStr := account[n-6 : n-4]
	dayStr := account[n-4 : n-2]
	serialStr := account[n-2:]

	rocYear, _ := strconv.Atoi(yearStr)
	month, _ := strconv.Atoi(monthStr)
	day, _ := strconv.Atoi(dayStr)
	serial, _ := strconv.Atoi(serialStr)

	if serial < 1 || serial > 99 {
		return ParsedAccount{}, ErrAccountSerial
	}

	gregYear := rocYear + 1911
	if rocYear < 1 || month < 1 || month > 12 || day < 1 || day > 31 {
		return ParsedAccount{}, ErrAccountDate
	}

	// Verify exact calendar date (catches e.g. Feb 30, non-leap Feb 29, Apr 31)
	taipei := time.FixedZone("CST", 8*3600)
	dob := time.Date(gregYear, time.Month(month), day, 0, 0, 0, 0, taipei)
	if dob.Year() != gregYear || int(dob.Month()) != month || dob.Day() != day {
		return ParsedAccount{}, ErrAccountDate
	}

	nowTaipei := now.In(taipei)
	if dob.After(nowTaipei) {
		return ParsedAccount{}, ErrAccountDate
	}

	age := nowTaipei.Year() - gregYear
	if nowTaipei.Month() < time.Month(month) || (nowTaipei.Month() == time.Month(month) && nowTaipei.Day() < day) {
		age--
	}

	if age < 18 {
		return ParsedAccount{}, ErrUnderAge
	}

	return ParsedAccount{
		Raw:          account,
		ROCYear:      rocYear,
		GregYear:     gregYear,
		Month:        month,
		Day:          day,
		Serial:       serial,
		Age:          age,
		BirthDateROC: fmt.Sprintf("民國 %d 年 %02d 月 %02d 日", rocYear, month, day),
	}, nil
}

// ValidatePassword checks that password is strictly 4 ASCII digits (身分證末四碼).
func ValidatePassword(password string) error {
	if !isASCIIDigits(password) || len(password) != 4 {
		return ErrPasswordFormat
	}
	return nil
}

// HashPassword computes a salted SHA-256 hash of account + 4-digit ID suffix.
func HashPassword(account, password, pepper string) string {
	h := sha256.Sum256([]byte(pepper + ":" + account + ":" + password))
	return hex.EncodeToString(h[:])
}

type TokenClaims struct {
	Account string `json:"sub"`
	Tier    string `json:"tier"`
	Exp     int64  `json:"exp"`
}

func SignToken(claims TokenClaims, secret []byte) (string, error) {
	payload, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}
	encoded := base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(encoded))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return encoded + "." + sig, nil
}

func VerifyToken(token string, secret []byte, now time.Time) (TokenClaims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return TokenClaims{}, ErrUnauthorized
	}
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(parts[0]))
	expectedSig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(parts[1]), []byte(expectedSig)) {
		return TokenClaims{}, ErrUnauthorized
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return TokenClaims{}, ErrUnauthorized
	}
	var claims TokenClaims
	if err := json.Unmarshal(raw, &claims); err != nil {
		return TokenClaims{}, ErrUnauthorized
	}
	if claims.Exp < now.Unix() {
		return TokenClaims{}, ErrUnauthorized
	}
	return claims, nil
}
