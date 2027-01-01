use chrono::{DateTime, Duration, Utc};
use serde::Serialize;

pub const ALGORITHM_VERSION: &str = "fsrs-5-lite";

#[derive(Debug, Clone)]
pub struct FsrsCardState {
    pub stability: f64,
    pub difficulty: f64,
    pub reps: i32,
    pub lapses: i32,
    #[allow(dead_code)]
    pub state: String,
    pub correct_count: i32,
    pub wrong_count: i32,
    pub last_review_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize)]
pub struct FsrsScheduleResult {
    pub stability: f64,
    pub difficulty: f64,
    pub reps: i32,
    pub lapses: i32,
    pub state: String,
    pub correct_count: i32,
    pub wrong_count: i32,
    pub elapsed_days: f64,
    pub scheduled_days: f64,
    pub next_review_at: DateTime<Utc>,
    pub algorithm_version: &'static str,
}

/// Deterministic FSRS-5-lite scheduler:
/// rating: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy
pub fn schedule_next(
    current: &FsrsCardState,
    rating: i32,
    now: DateTime<Utc>,
) -> FsrsScheduleResult {
    let rating = rating.clamp(1, 4);
    let elapsed_days = current
        .last_review_at
        .map(|last| (now - last).num_seconds().max(0) as f64 / 86_400.0)
        .unwrap_or(0.0);

    let mut stability = current.stability.max(0.0);
    let mut difficulty = current.difficulty.clamp(1.0, 10.0);
    let mut reps = current.reps.max(0);
    let mut lapses = current.lapses.max(0);
    let mut correct_count = current.correct_count.max(0);
    let mut wrong_count = current.wrong_count.max(0);

    // Update difficulty smoothly toward target based on rating
    let delta_d = match rating {
        1 => 0.8,
        2 => 0.35,
        3 => -0.1,
        4 => -0.45,
        _ => 0.0,
    };
    difficulty = (difficulty + delta_d).clamp(1.0, 10.0);

    let (scheduled_days, next_state) = if reps == 0 {
        reps = 1;
        match rating {
            1 => {
                lapses += 1;
                wrong_count += 1;
                stability = 0.4;
                (0.007, "learning") // ~10 minutes
            }
            2 => {
                correct_count += 1;
                stability = 1.0;
                (1.0, "learning")
            }
            3 => {
                correct_count += 1;
                stability = 2.5;
                (2.5, "review")
            }
            _ => {
                correct_count += 1;
                stability = 5.0;
                (5.0, "review")
            }
        }
    } else {
        reps += 1;
        let base_s = stability.max(0.5);
        match rating {
            1 => {
                lapses += 1;
                wrong_count += 1;
                stability = (base_s * 0.35).max(0.4);
                (0.007, "relearning") // ~10 minutes
            }
            2 => {
                correct_count += 1;
                stability = (base_s * 1.25).max(1.0);
                (stability.round().max(1.0), "review")
            }
            3 => {
                correct_count += 1;
                let df = (11.0 - difficulty) / 6.0;
                stability = (base_s * (1.8 + 0.3 * df)).max(1.0);
                (stability.round().max(1.0), "review")
            }
            _ => {
                correct_count += 1;
                let df = (11.0 - difficulty) / 5.0;
                stability = (base_s * (2.6 + 0.4 * df)).max(2.0);
                (stability.round().max(2.0), "review")
            }
        }
    };

    let next_secs = (scheduled_days * 86_400.0).round() as i64;
    let next_review_at = now + Duration::seconds(next_secs.max(60));

    FsrsScheduleResult {
        stability,
        difficulty,
        reps,
        lapses,
        state: next_state.to_string(),
        correct_count,
        wrong_count,
        elapsed_days,
        scheduled_days,
        next_review_at,
        algorithm_version: ALGORITHM_VERSION,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fsrs_increases_interval_on_good_and_resets_on_again() {
        let now = Utc::now();
        let initial = FsrsCardState {
            stability: 0.0,
            difficulty: 5.0,
            reps: 0,
            lapses: 0,
            state: "new".into(),
            correct_count: 0,
            wrong_count: 0,
            last_review_at: None,
        };
        let r1 = schedule_next(&initial, 3, now);
        assert!(r1.scheduled_days >= 2.0);
        assert_eq!(r1.state, "review");
        assert_eq!(r1.correct_count, 1);

        let after_r1 = FsrsCardState {
            stability: r1.stability,
            difficulty: r1.difficulty,
            reps: r1.reps,
            lapses: r1.lapses,
            state: r1.state,
            correct_count: r1.correct_count,
            wrong_count: r1.wrong_count,
            last_review_at: Some(now),
        };
        let r2 = schedule_next(&after_r1, 3, now + Duration::days(3));
        assert!(r2.scheduled_days > r1.scheduled_days);

        let lapse = schedule_next(&after_r1, 1, now + Duration::days(1));
        assert_eq!(lapse.state, "relearning");
        assert_eq!(lapse.lapses, 1);
        assert!(lapse.scheduled_days < 0.1);
    }
}
