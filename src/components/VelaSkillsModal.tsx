//! Vela Skills details dialog, opened from the status-bar prompt. It lists what each bundled skill does
//! and offers install / later / don't-remind actions; see ipc/velaSkills.ts for the shared state.

import { useT } from "../i18n";
import {
  closeVelaSkillsModal,
  dismissVelaSkillsPrompt,
  installVelaSkills,
  useVelaSkillsState,
} from "../ipc/velaSkills";
import { Alert } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Separator } from "./ui/separator";

/** Skill names stay untranslated because users type them as commands. */
const SKILLS = [
  ["vspawn", "skills.vspawn"],
  ["vspawn-tree", "skills.vspawnTree"],
  ["vopen", "skills.vopen"],
  ["vartifact", "skills.vartifact"],
  ["vrefer", "skills.vrefer"],
  ["vask", "skills.vask"],
  ["vsearch", "skills.vsearch"],
  ["vstat", "skills.vstat"],
  ["vtell", "skills.vtell"],
  ["vkb", "skills.vkb"],
  ["vapp", "skills.vapp"],
] as const;

export function VelaSkillsModal() {
  const t = useT();
  const { modalOpen, installing, error } = useVelaSkillsState();

  return (
    <Dialog open={modalOpen} onOpenChange={(next) => { if (!next && !installing) closeVelaSkillsModal(); }}>
      <DialogContent className="max-w-[540px]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("skills.title")}</DialogTitle>
          <DialogDescription>{t("skills.subtitle")}</DialogDescription>
        </DialogHeader>

        <Separator />

        <div className="grid max-h-[320px] grid-cols-[max-content_1fr] items-baseline gap-x-3.5 gap-y-2 overflow-y-auto py-1 text-[12.5px] leading-relaxed">
          {SKILLS.map(([name, key]) => (
            <div key={name} className="contents">
              <Badge variant="accent" className="font-[family-name:var(--font-mono)] text-[11px]">
                {name}
              </Badge>
              <span className="text-muted-foreground">{t(key)}</span>
            </div>
          ))}
        </div>

        <Separator />

        <div className="text-[11.5px] text-muted-foreground">
          {t("skills.settingsHint")}
        </div>

        {error && (
          <Alert variant="warning" className="py-2 text-[12px]">
            {t("skills.installFailed", error)}
          </Alert>
        )}

        <DialogFooter className="w-full">
          <Button
            type="button"
            variant="ghost"
            onClick={dismissVelaSkillsPrompt}
            disabled={installing}
            className="mr-auto"
          >
            {t("skills.dontRemind")}
          </Button>
          <Button type="button" variant="outline" onClick={closeVelaSkillsModal} disabled={installing}>
            {t("skills.later")}
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={() => void installVelaSkills().catch(() => {})}
            disabled={installing}
          >
            {installing ? t("skills.installing") : t("skills.install")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
