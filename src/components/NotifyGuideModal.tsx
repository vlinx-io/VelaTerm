//! Notification-enablement guide shown when system permission is denied and the OS will no longer display its
//! authorization prompt. It directs users to enable notifications manually in system settings; macOS also gets
//! an Open System Settings button linked directly to Notifications. Controlled by notifyGuideOpen in the store
//! and mounted at the App root like other modals.

import { useT } from "../i18n";
import type { I18nKey } from "../i18n";
import { platform } from "../platform";
import { useTermStore } from "../store/termStore";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

/** Select the instruction text key for the current operating system. */
function notifyStepsKey(): I18nKey {
  const ua = navigator.userAgent;
  if (/Mac/i.test(ua)) return "settings.notifyStepsMac";
  if (/Win/i.test(ua)) return "settings.notifyStepsWin";
  if (/Linux/i.test(ua)) return "settings.notifyStepsLinux";
  return "settings.notifyStepsBrowser";
}

function isMac(): boolean {
  return /Mac/i.test(navigator.userAgent);
}

export function NotifyGuideModal() {
  const t = useT();
  const open = useTermStore((s) => s.notifyGuideOpen);
  const setOpen = useTermStore((s) => s.setNotifyGuideOpen);

  // macOS: open the Notifications settings page directly; capability core grants opener:allow-open-url.
  const openSystemSettings = () => {
    void platform.opener
      .openExternal("x-apple.systempreferences:com.apple.preference.notifications")
      .catch(() => {});
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-[390px]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("settings.notify")}</DialogTitle>
          <DialogDescription>
            {t("settings.notifyDeniedHint")} {t(notifyStepsKey())}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          {isMac() && (
            <Button type="button" variant="default" onClick={openSystemSettings}>
              {t("settings.notifyOpenSettings")}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {t("common.gotIt")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
