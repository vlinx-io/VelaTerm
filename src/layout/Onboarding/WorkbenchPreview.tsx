//! Live miniature VelaTerm workbench preview embedded in the onboarding wizard.
//!
//! Consumes the exact same CSS custom properties as the real application (`--bg-*`, `--accent*`,
//! `--font-ui`, `--font-mono`, `--chat-font`, `--chat-fs`, `--term-fs`), while restoring the user's
//! actual workbench `--ui-fs` inside `.onb-mini-window` so Step 2 typography changes show faithfully.

import type { CSSProperties } from "react";
import Icons from "../../components/Icons";
import { useT } from "../../i18n";
import { useTermStore } from "../../store/termStore";
import {
  DEFAULT_CONVERSATION_FONT_SIZE,
  DEFAULT_TERMINAL_FONT_SIZE,
  DEFAULT_UI_FONT_SIZE,
} from "../../theme";
import type { SessionKind } from "../../types";
import { kindIconEl } from "../sessionViewers/sessionMeta";
import type { OnboardingStep } from "./navigation";

export interface PreviewSessionItem {
  title: string;
  kind: SessionKind;
}

export interface PreviewProjectItem {
  name: string;
  agents: SessionKind[];
  sessionCount: number;
  sessions?: PreviewSessionItem[];
}

const SAMPLE_CODE = "const ready = projects.filter((p) => p.active); // 0O 1lI";

export function WorkbenchPreview({
  step,
  selectedProjects,
  installedAgents,
}: {
  step: OnboardingStep;
  selectedProjects: PreviewProjectItem[];
  installedAgents: SessionKind[];
}) {
  const t = useT();
  const density = useTermStore((s) => s.density);
  const uiFontSize = useTermStore((s) => s.uiFontSize);
  const chatFontSize = useTermStore((s) => s.chatFontSize);
  const termFontSize = useTermStore((s) => s.termFontSize);
  const workbenchUiFs = uiFontSize ?? DEFAULT_UI_FONT_SIZE[density];
  const workbenchChatFs = chatFontSize ?? DEFAULT_CONVERSATION_FONT_SIZE;
  const miniWindowStyle = {
    "--ui-fs": `${workbenchUiFs}px`,
    "--chat-fs": `${workbenchChatFs}px`,
    ...(termFontSize !== DEFAULT_TERMINAL_FONT_SIZE ? { "--term-fs": `${termFontSize}px` } : {}),
  } as CSSProperties;

  const displayProjects: PreviewProjectItem[] =
    selectedProjects.length > 0
      ? selectedProjects.slice(0, 4)
      : [
          { name: "web-platform", agents: ["claude", "codex"], sessionCount: 4 },
          { name: "api-gateway", agents: ["antigravity"], sessionCount: 2 },
        ];
  const primaryProject = displayProjects[0];
  const primaryAgent: SessionKind =
    primaryProject?.sessions?.[0]?.kind ??
    primaryProject?.agents[0] ??
    installedAgents[0] ??
    "claude";
  const secondaryAgent: SessionKind =
    primaryProject?.sessions?.[1]?.kind ??
    primaryProject?.agents[1] ??
    installedAgents.find((a) => a !== primaryAgent) ??
    "antigravity";
  const sessionOneTitle =
    primaryProject?.sessions?.[0]?.title || t("onboarding.previewSessionOne");
  const sessionTwoTitle =
    primaryProject?.sessions?.[1]?.title || t("onboarding.previewSessionTwo");

  return (
    <div className="onb-preview-shell" aria-label={t("onboarding.previewAria")}>
      <div className="onb-preview-caption">
        <span className="onb-preview-caption-left">
          <span className="onb-preview-dot" />
          <span>{t("onboarding.previewLabel")}</span>
        </span>
        <span className="onb-preview-caption-right">{displayProjects.length}</span>
      </div>

      <div
        className="onb-mini-window"
        style={miniWindowStyle}
      >
        {/* Miniature title bar */}
        <div className="onb-mini-titlebar">
          <div className="onb-mini-lights" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="onb-mini-search">
            <Icons.search size={12} />
            <span>{t("onboarding.previewSearch")}</span>
          </div>
          <div />
        </div>

        {/* Miniature 2-column workbench (sidebar + center pane) */}
        <div className="onb-mini-body">
          <aside className="onb-mini-sidebar">
            <div className="onb-mini-sidebar-head">
              <span>{t("onboarding.previewProjectsHeading")}</span>
              <span className="onb-mini-count">{displayProjects.length}</span>
            </div>
            <div className="onb-mini-tree">
              {displayProjects.map((proj, index) => (
                <div key={proj.name} className="onb-mini-project-group">
                  <div className={`onb-mini-row${index === 0 ? " is-active" : ""}`}>
                    <Icons.folder size={13} />
                    <span className="onb-mini-row-name">{proj.name}</span>
                    {proj.sessionCount > 0 && (
                      <span className="onb-mini-row-count">{proj.sessionCount}</span>
                    )}
                  </div>
                  {index === 0 && (
                    <div className="onb-mini-children">
                      <div className="onb-mini-session is-working">
                        <span className="onb-mini-status working" />
                        <span className="onb-mini-agent-icon">{kindIconEl(primaryAgent, 13)}</span>
                        <span className="onb-mini-row-name">{sessionOneTitle}</span>
                      </div>
                      <div className="onb-mini-session">
                        <span className="onb-mini-status waiting" />
                        <span className="onb-mini-agent-icon">{kindIconEl(secondaryAgent, 13)}</span>
                        <span className="onb-mini-row-name">{sessionTwoTitle}</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </aside>

          <div className="onb-mini-center">
            {/* Miniature tab strip with straight-line top indicator */}
            <div className="onb-mini-tabs">
              <div className="onb-mini-tab is-active">
                <span className="onb-mini-status working" />
                <span>{sessionOneTitle}</span>
              </div>
              <div className="onb-mini-tab">
                <Icons.terminal size={12} />
                <span>zsh</span>
              </div>
            </div>

            {/* Split stage: Conversation pane + Terminal pane */}
            <div className={`onb-mini-stage${step === "typography" ? " emphasize-type" : ""}`}>
              <div className="onb-mini-chat">
                <div className="onb-mini-bubble user">{t("onboarding.previewUserPrompt")}</div>
                <div className="onb-mini-bubble assistant">
                  <div className="onb-mini-chat-text">{t("onboarding.previewAssistantReply")}</div>
                  <pre className="onb-mini-code">{SAMPLE_CODE}</pre>
                </div>
              </div>

              <div className="onb-mini-terminal">
                <div className="onb-mini-term-line">
                  <span className="onb-ansi-green">➜</span>
                  <span className="onb-ansi-cyan">{primaryProject.name}</span>
                  <span className="onb-ansi-dim">git:(main)</span>
                  <span className="onb-ansi-fg">pnpm test</span>
                </div>
                <div className="onb-mini-term-line">
                  <span className="onb-ansi-green">✓</span>
                  <span className="onb-ansi-fg">24 passed</span>
                  <span className="onb-ansi-dim">(312ms)</span>
                </div>
                <div className="onb-mini-term-line">
                  <span className="onb-ansi-yellow">●</span>
                  <span className="onb-ansi-blue">ready</span>
                  <span className="onb-mini-cursor" aria-hidden="true" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Miniature status bar */}
        <div className="onb-mini-statusbar">
          <span className="onb-mini-sb-item">
            <span className="onb-mini-status working" />
            <span>1</span>
          </span>
          <span className="onb-mini-sb-item">
            <span className="onb-mini-status waiting" />
            <span>1</span>
          </span>
          <span className="onb-mini-sb-spacer" />
          <span className="onb-mini-sb-branch">main</span>
        </div>
      </div>

      <p className="onb-preview-footnote">{t("onboarding.previewFootnote")}</p>
    </div>
  );
}
