//! macOS App Nap opt-out via `NSProcessInfo` activity assertion.
//!
//! VelaTerm hosts live PTYs, agent RPC streams, local hook HTTP callbacks, and remote WebSocket
//! clients even when its window is occluded or the host display is asleep. Without an explicit
//! activity assertion, macOS App Nap demotes the process to background QoS (`PRI = 4`) and
//! coalesces timers; whenever child CLI workloads (builds, video encoding, browsers at `PRI = 31`)
//! saturate the CPU, VelaTerm gets starved for tens to hundreds of seconds, causing database lock
//! convoys, hook timeouts, and remote communication hangs.

use std::panic::AssertUnwindSafe;
use std::sync::OnceLock;

use objc2::rc::{autoreleasepool, Retained};
use objc2::runtime::AnyObject;
use objc2::{class, msg_send};
use objc2_foundation::NSString;

/// `NSActivityUserInitiatedAllowingIdleSystemSleep`:
/// `NSActivityUserInitiated (0x00FFFFFF) & ~NSActivityIdleSystemSleepDisabled (1 << 20)`.
///
/// Disables App Nap, timer coalescing, background I/O throttling, and sudden/automatic termination
/// while still allowing the host to enter normal system idle sleep when configured to do so.
const NS_ACTIVITY_USER_INITIATED_ALLOWING_IDLE_SYSTEM_SLEEP: u64 = 0x00FF_FFFF & !(1 << 20);

/// Process-lifetime activity token returned by `NSProcessInfo.beginActivityWithOptions:reason:`.
/// Apple documents these opaque tokens as thread-safe and valid until passed to `endActivity:`.
struct ActivityToken(#[allow(dead_code)] Retained<AnyObject>);

// SAFETY: `NSProcessInfo` activity tokens are opaque thread-safe Objective-C objects retained only
// for process lifetime and never mutated after creation.
unsafe impl Send for ActivityToken {}
unsafe impl Sync for ActivityToken {}

static APP_NAP_GUARD: OnceLock<ActivityToken> = OnceLock::new();

/// Acquire and retain a process-lifetime `NSProcessInfo` activity assertion disabling App Nap.
/// Safe to call repeatedly; returns `true` when the assertion is active.
pub(crate) fn disable_app_nap() -> bool {
    if APP_NAP_GUARD.get().is_some() {
        return true;
    }
    let acquired = objc2::exception::catch(AssertUnwindSafe(|| {
        autoreleasepool(|_| unsafe {
            let info: *mut AnyObject = msg_send![class!(NSProcessInfo), processInfo];
            if info.is_null() {
                return None;
            }
            let reason = NSString::from_str(
                "VelaTerm hosts active terminals, agents, and remote connections",
            );
            let token: *mut AnyObject = msg_send![
                info,
                beginActivityWithOptions: NS_ACTIVITY_USER_INITIATED_ALLOWING_IDLE_SYSTEM_SLEEP,
                reason: &*reason
            ];
            Retained::retain(token).map(ActivityToken)
        })
    }));
    match acquired {
        Ok(Some(token)) => {
            let _ = APP_NAP_GUARD.set(token);
            true
        }
        Ok(None) => {
            crate::diagnostic_warn!("failed to acquire macOS App Nap activity assertion");
            false
        }
        Err(_) => {
            crate::diagnostic_warn!("macOS App Nap activity assertion threw an Objective-C exception");
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn activity_option_matches_apple_sdk_constant() {
        assert_eq!(NS_ACTIVITY_USER_INITIATED_ALLOWING_IDLE_SYSTEM_SLEEP, 0x00EF_FFFF);
    }

    #[test]
    fn disable_app_nap_acquires_and_retains_token_idempotently() {
        assert!(disable_app_nap());
        assert!(disable_app_nap());
        assert!(APP_NAP_GUARD.get().is_some());
    }
}
