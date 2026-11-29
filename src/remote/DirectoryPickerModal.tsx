//! Import-project folder picker for browser and remote windows, which have no native folder dialog. The chosen
//! folder on the server is imported as a project; desktop shells use the system dialog instead (store.importProject).
//! DirectoryPicker also selects a folder without importing it, such as opening another repository in the Git workbench.

import { useT } from "../i18n";
import { useMobileBackClaim } from "../mobile/backStack";
import { isMobileView } from "../mobile/detect";
import { useTermStore } from "../store/termStore";
import { FolderPickerModal } from "./FolderPickerModal";

export function DirectoryPickerModal() {
  const t = useT();
  const open = useTermStore((s) => s.dirPickerOpen);
  const setOpen = useTermStore((s) => s.setDirPickerOpen);
  const importProjectPath = useTermStore((s) => s.importProjectPath);
  useMobileBackClaim(() => {
    setOpen(false);
    return true;
  }, open && isMobileView());
  return <DirectoryPicker open={open} title={t("dir.title")} chooseLabel={t("dir.choose")} busyLabel={t("dir.importing")}
    onClose={() => setOpen(false)} onChoose={importProjectPath} />;
}

/** Shared folder selection with an optional navigation link and caller-owned validation. */
export function DirectoryPicker({ open, title, chooseLabel, busyLabel, onClose, onChoose, initialPath, href }: {
  open: boolean;
  title: string;
  chooseLabel: string;
  busyLabel?: string;
  onClose: () => void;
  onChoose: (path: string) => Promise<void>;
  initialPath?: string;
  href?: (path: string) => string;
}) {
  if (!open) return null;
  return (
    <FolderPickerModal
      title={title}
      confirmLabel={chooseLabel}
      busyLabel={busyLabel}
      initialPath={initialPath}
      href={href}
      onCancel={onClose}
      onChoose={onChoose}
    />
  );
}
