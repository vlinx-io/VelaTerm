//! Standard 5-field wall-clock cron parser and schedule next-fire calculator.
//!
//! Supports standard Unix 5-field expressions (`minute hour day-of-month month day-of-week`),
//! common `@hourly` / `@daily` / `@weekly` / `@monthly` shorthands, ranges, steps, lists,
//! and month / weekday names. All wall-clock matching uses the host's local offset (with UTC
//! fallback when local offset cannot be resolved).

use time::{Date, Duration, Month, OffsetDateTime, PrimitiveDateTime, Time, UtcOffset};

/// Parsed 5-field cron schedule using bitmasks for O(1) wall-clock matching.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CronSchedule {
    /// Bits 0..=59.
    minutes: u64,
    /// Bits 0..=23.
    hours: u32,
    /// Bits 1..=31.
    days: u32,
    /// Bits 1..=12.
    months: u16,
    /// Bits 0..=6 where 0 = Sunday, 6 = Saturday.
    weekdays: u8,
    /// True when the day-of-month field was an unrestricted wildcard (`*`).
    dom_any: bool,
    /// True when the day-of-week field was an unrestricted wildcard (`*`).
    dow_any: bool,
}

impl CronSchedule {
    /// Parse a 5-field cron expression or `@hourly`/`@daily`/`@weekly`/`@monthly` macro.
    pub fn parse(input: &str) -> Result<Self, String> {
        let trimmed = input.trim();
        if trimmed.is_empty() {
            return Err("Cron expression cannot be empty".to_string());
        }
        let expanded = match trimmed.to_ascii_lowercase().as_str() {
            "@hourly" => "0 * * * *",
            "@daily" | "@midnight" => "0 0 * * *",
            "@weekly" => "0 0 * * 0",
            "@monthly" => "0 0 1 * *",
            "@yearly" | "@annually" => "0 0 1 1 *",
            _ => trimmed,
        };
        let parts: Vec<&str> = expanded.split_whitespace().collect();
        if parts.len() != 5 {
            return Err(format!(
                "Cron expression must have 5 fields (minute hour day month weekday), got {}",
                parts.len()
            ));
        }

        let minutes = parse_field(parts[0], 0, 59, false, parse_num)?;
        let hours = parse_field(parts[1], 0, 23, false, parse_num)? as u32;
        let dom_any = parts[2] == "*";
        let days = parse_field(parts[2], 1, 31, false, parse_num)? as u32;
        let months = parse_field(parts[3], 1, 12, false, parse_month)? as u16;
        let dow_any = parts[4] == "*";
        let weekdays = parse_field(parts[4], 0, 7, true, parse_weekday)? as u8;

        Ok(Self {
            minutes,
            hours,
            days,
            months,
            weekdays,
            dom_any,
            dow_any,
        })
    }

    /// Return the next matching timestamp strictly after `after_unix` (in Unix seconds)
    /// using the host's current local timezone offset.
    pub fn next_after(&self, after_unix: i64) -> Option<i64> {
        let offset = local_offset();
        self.next_after_with_offset(after_unix, offset)
    }

    /// Return the next matching timestamp strictly after `after_unix` using an explicit offset.
    pub fn next_after_with_offset(&self, after_unix: i64, offset: UtcOffset) -> Option<i64> {
        // Advance to the start of the next whole minute strictly after `after_unix`.
        let next_min_unix = after_unix - after_unix.rem_euclid(60) + 60;
        let start = OffsetDateTime::from_unix_timestamp(next_min_unix).ok()?.to_offset(offset);

        let mut year = start.year();
        let mut month = start.month() as u8;
        let mut day = start.day();
        let mut hour = start.hour();
        let mut minute = start.minute();

        let max_year = year + 8;
        while year <= max_year {
            // Find matching month.
            if !has_bit16(self.months, month) {
                match next_set_u16(self.months, month + 1, 12) {
                    Some(m) => {
                        month = m;
                        day = 1;
                        hour = 0;
                        minute = 0;
                    }
                    None => {
                        year += 1;
                        month = next_set_u16(self.months, 1, 12)?;
                        day = 1;
                        hour = 0;
                        minute = 0;
                    }
                }
                continue;
            }

            let dim = days_in_month(year, month);
            if day > dim {
                month += 1;
                if month > 12 {
                    year += 1;
                    month = 1;
                }
                day = 1;
                hour = 0;
                minute = 0;
                continue;
            }

            // Check day-of-month / day-of-week according to standard Vixie cron semantics:
            // if both DOM and DOW are restricted, either matching satisfies the day.
            let date = Date::from_calendar_date(year, Month::try_from(month).ok()?, day).ok()?;
            let dow = date.weekday().number_days_from_sunday();
            let dom_ok = has_bit32(self.days, day);
            let dow_ok = has_bit8(self.weekdays, dow);
            let day_matches = match (self.dom_any, self.dow_any) {
                (true, true) => true,
                (false, true) => dom_ok,
                (true, false) => dow_ok,
                (false, false) => dom_ok || dow_ok,
            };
            if !day_matches {
                day += 1;
                hour = 0;
                minute = 0;
                continue;
            }

            // Find matching hour.
            if !has_bit32(self.hours, hour) {
                match next_set_u32(self.hours, hour + 1, 23) {
                    Some(h) => {
                        hour = h;
                        minute = 0;
                    }
                    None => {
                        day += 1;
                        hour = 0;
                        minute = 0;
                    }
                }
                continue;
            }

            // Find matching minute.
            if !has_bit64(self.minutes, minute) {
                match next_set_u64(self.minutes, minute + 1, 59) {
                    Some(m) => {
                        minute = m;
                    }
                    None => {
                        hour += 1;
                        minute = 0;
                        if hour > 23 {
                            day += 1;
                            hour = 0;
                        }
                    }
                }
                continue;
            }

            let time = Time::from_hms(hour, minute, 0).ok()?;
            let dt = PrimitiveDateTime::new(date, time).assume_offset(offset);
            return Some(dt.unix_timestamp());
        }
        None
    }

    /// Return up to `count` upcoming timestamps after `after_unix`.
    pub fn preview(&self, after_unix: i64, count: usize) -> Vec<i64> {
        let offset = local_offset();
        let mut out = Vec::with_capacity(count);
        let mut cursor = after_unix;
        for _ in 0..count {
            match self.next_after_with_offset(cursor, offset) {
                Some(ts) => {
                    out.push(ts);
                    cursor = ts;
                }
                None => break,
            }
        }
        out
    }
}

/// Compute the next fire timestamp for any supported schedule definition.
pub fn compute_next_run(
    schedule_kind: &str,
    cron_expr: Option<&str>,
    interval_secs: Option<i64>,
    once_at: Option<i64>,
    after_unix: i64,
) -> Result<Option<i64>, String> {
    match schedule_kind {
        "cron" => {
            let expr = cron_expr
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| "Cron expression is required".to_string())?;
            let parsed = CronSchedule::parse(expr)?;
            Ok(parsed.next_after(after_unix))
        }
        "interval" => {
            let secs = interval_secs.ok_or_else(|| "Interval duration is required".to_string())?;
            if secs < 10 {
                return Err("Interval must be at least 10 seconds".to_string());
            }
            if secs > 365 * 86_400 {
                return Err("Interval cannot exceed 365 days".to_string());
            }
            Ok(Some(after_unix + secs))
        }
        "once" => {
            let at = once_at.ok_or_else(|| "Run timestamp is required for a one-time schedule".to_string())?;
            if at <= after_unix {
                Ok(None)
            } else {
                Ok(Some(at))
            }
        }
        other => Err(format!("Unsupported schedule kind: {other}")),
    }
}

/// Validate schedule parameters without rejecting a future-only one-time timestamp.
pub fn validate_schedule(
    schedule_kind: &str,
    cron_expr: Option<&str>,
    interval_secs: Option<i64>,
    once_at: Option<i64>,
) -> Result<(), String> {
    match schedule_kind {
        "cron" => {
            let expr = cron_expr
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| "Cron expression is required".to_string())?;
            let parsed = CronSchedule::parse(expr)?;
            let now = now_unix();
            if parsed.next_after(now).is_none() {
                return Err("Cron expression never matches any valid calendar date".to_string());
            }
            Ok(())
        }
        "interval" => {
            let secs = interval_secs.ok_or_else(|| "Interval duration is required".to_string())?;
            if secs < 10 {
                return Err("Interval must be at least 10 seconds".to_string());
            }
            if secs > 365 * 86_400 {
                return Err("Interval cannot exceed 365 days".to_string());
            }
            Ok(())
        }
        "once" => {
            let at = once_at.ok_or_else(|| "Run timestamp is required for a one-time schedule".to_string())?;
            if at <= 0 {
                return Err("Run timestamp must be a valid Unix timestamp".to_string());
            }
            Ok(())
        }
        other => Err(format!("Unsupported schedule kind: {other}")),
    }
}

pub fn now_unix() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn local_offset() -> UtcOffset {
    OffsetDateTime::now_local()
        .map(|dt| dt.offset())
        .unwrap_or(UtcOffset::UTC)
}

fn days_in_month(year: i32, month: u8) -> u8 {
    let next_year = if month == 12 { year + 1 } else { year };
    let next_month = if month == 12 { 1 } else { month + 1 };
    let first_next = Date::from_calendar_date(
        next_year,
        Month::try_from(next_month).unwrap_or(Month::January),
        1,
    );
    match first_next {
        Ok(d) => (d - Duration::days(1)).day(),
        Err(_) => 31,
    }
}

fn has_bit64(mask: u64, bit: u8) -> bool {
    bit < 64 && ((mask >> bit) & 1) != 0
}
fn has_bit32(mask: u32, bit: u8) -> bool {
    bit < 32 && ((mask >> bit) & 1) != 0
}
fn has_bit16(mask: u16, bit: u8) -> bool {
    bit < 16 && ((mask >> bit) & 1) != 0
}
fn has_bit8(mask: u8, bit: u8) -> bool {
    bit < 8 && ((mask >> bit) & 1) != 0
}

fn next_set_u64(mask: u64, from: u8, max: u8) -> Option<u8> {
    (from..=max).find(|&b| has_bit64(mask, b))
}
fn next_set_u32(mask: u32, from: u8, max: u8) -> Option<u8> {
    (from..=max).find(|&b| has_bit32(mask, b))
}
fn next_set_u16(mask: u16, from: u8, max: u8) -> Option<u8> {
    (from..=max).find(|&b| has_bit16(mask, b))
}

fn parse_field(
    raw: &str,
    min: u8,
    max: u8,
    fold_sunday: bool,
    parse_atom: fn(&str) -> Option<u8>,
) -> Result<u64, String> {
    let mut mask = 0u64;
    for part in raw.split(',') {
        let part = part.trim();
        if part.is_empty() {
            return Err(format!("Empty segment in cron field '{raw}'"));
        }
        let (range_part, step) = match part.split_once('/') {
            Some((lhs, rhs)) => {
                let s = rhs
                    .parse::<u8>()
                    .ok()
                    .filter(|&v| v > 0)
                    .ok_or_else(|| format!("Invalid step '{rhs}' in cron field '{raw}'"))?;
                (lhs, s)
            }
            None => (part, 1u8),
        };

        let (start, end) = if range_part == "*" {
            (min, if fold_sunday { 6 } else { max })
        } else if let Some((a, b)) = range_part.split_once('-') {
            let start = parse_atom(a)
                .ok_or_else(|| format!("Invalid value '{a}' in cron field '{raw}'"))?;
            let end = parse_atom(b)
                .ok_or_else(|| format!("Invalid value '{b}' in cron field '{raw}'"))?;
            if start < min || start > max || end < min || end > max {
                return Err(format!(
                    "Value out of range ({min}-{max}) in cron field '{raw}'"
                ));
            }
            if start > end {
                return Err(format!("Range start exceeds end in cron field '{raw}'"));
            }
            (start, end)
        } else {
            let val = parse_atom(range_part)
                .ok_or_else(|| format!("Invalid value '{range_part}' in cron field '{raw}'"))?;
            if val < min || val > max {
                return Err(format!(
                    "Value '{val}' out of range ({min}-{max}) in cron field '{raw}'"
                ));
            }
            if part.contains('/') {
                (val, if fold_sunday { 6 } else { max })
            } else {
                (val, val)
            }
        };

        let mut v = start;
        while v <= end {
            let bit = if fold_sunday && v == 7 { 0 } else { v };
            mask |= 1u64 << bit;
            match v.checked_add(step) {
                Some(next) => v = next,
                None => break,
            }
        }
    }
    if mask == 0 {
        return Err(format!("Cron field '{raw}' matches no values"));
    }
    Ok(mask)
}

fn parse_num(raw: &str) -> Option<u8> {
    raw.parse::<u8>().ok()
}

fn parse_month(raw: &str) -> Option<u8> {
    if let Ok(n) = raw.parse::<u8>() {
        return Some(n);
    }
    match raw.to_ascii_lowercase().as_str() {
        "jan" => Some(1),
        "feb" => Some(2),
        "mar" => Some(3),
        "apr" => Some(4),
        "may" => Some(5),
        "jun" => Some(6),
        "jul" => Some(7),
        "aug" => Some(8),
        "sep" => Some(9),
        "oct" => Some(10),
        "nov" => Some(11),
        "dec" => Some(12),
        _ => None,
    }
}

fn parse_weekday(raw: &str) -> Option<u8> {
    if let Ok(n) = raw.parse::<u8>() {
        return Some(n);
    }
    match raw.to_ascii_lowercase().as_str() {
        "sun" => Some(0),
        "mon" => Some(1),
        "tue" => Some(2),
        "wed" => Some(3),
        "thu" => Some(4),
        "fri" => Some(5),
        "sat" => Some(6),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn utc_ts(y: i32, m: u8, d: u8, h: u8, min: u8, s: u8) -> i64 {
        let date = Date::from_calendar_date(y, Month::try_from(m).unwrap(), d).unwrap();
        let time = Time::from_hms(h, min, s).unwrap();
        PrimitiveDateTime::new(date, time).assume_utc().unix_timestamp()
    }

    #[test]
    fn parses_every_five_minutes() {
        let sched = CronSchedule::parse("*/5 * * * *").unwrap();
        let base = utc_ts(2026, 12, 6, 10, 2, 30);
        let next = sched.next_after_with_offset(base, UtcOffset::UTC).unwrap();
        assert_eq!(next, utc_ts(2026, 12, 6, 10, 5, 0));
    }

    #[test]
    fn parses_weekdays_and_named_days() {
        let sched = CronSchedule::parse("30 9 * * MON-FRI").unwrap();
        // 2026-12-05 is Saturday. Next weekday is Monday 2026-12-07 09:30.
        let sat = utc_ts(2026, 12, 5, 12, 0, 0);
        let next = sched.next_after_with_offset(sat, UtcOffset::UTC).unwrap();
        assert_eq!(next, utc_ts(2026, 12, 7, 9, 30, 0));
    }

    #[test]
    fn treats_weekday_7_as_sunday() {
        let sched = CronSchedule::parse("0 8 * * 7").unwrap();
        // 2026-12-05 is Saturday -> Sunday 2026-12-06 08:00.
        let sat = utc_ts(2026, 12, 5, 12, 0, 0);
        let next = sched.next_after_with_offset(sat, UtcOffset::UTC).unwrap();
        assert_eq!(next, utc_ts(2026, 12, 6, 8, 0, 0));
    }

    #[test]
    fn handles_leap_year_feb_29() {
        let sched = CronSchedule::parse("0 0 29 2 *").unwrap();
        let base = utc_ts(2026, 1, 1, 0, 0, 0);
        let next = sched.next_after_with_offset(base, UtcOffset::UTC).unwrap();
        assert_eq!(next, utc_ts(2028, 2, 29, 0, 0, 0));
    }

    #[test]
    fn supports_macros_and_rejects_invalid_expressions() {
        let daily = CronSchedule::parse("@daily").unwrap();
        let base = utc_ts(2026, 12, 6, 14, 0, 0);
        assert_eq!(
            daily.next_after_with_offset(base, UtcOffset::UTC).unwrap(),
            utc_ts(2026, 12, 7, 0, 0, 0)
        );
        assert!(CronSchedule::parse("60 * * * *").is_err());
        assert!(CronSchedule::parse("* * *").is_err());
        assert!(CronSchedule::parse("*/0 * * * *").is_err());
    }
}
