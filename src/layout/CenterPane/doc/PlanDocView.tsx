import { useT } from "../../../i18n";
import { useTermStore, type DocTab } from "../../../store/termStore";
import { SessionLinkDirectory } from "../session/links";
import { Markdown } from "../session/markdown";
import "../session/session-view.css";
import "./docTheme.css";

/** A proposal is a snapshot of what the agent presented, not an editable file. */
export function PlanDocView({ tab, hidden }: { tab: DocTab; hidden: boolean }) {
  const t = useT();
  const setMode = useTermStore((s) => s.setDocTabMode);
  if (!tab.plan) return null;
  return (
    <div className="docview" style={hidden ? { display: "none" } : undefined}>
      <div className="docview-head">
        <span className="title">{tab.title}</span>
        <span className="path" />
        <div className="docview-seg">
          {(["visual", "source"] as const).map(mode => (
            <button type="button" key={mode} className={tab.mode === mode ? "on" : ""}
              aria-pressed={tab.mode === mode} onClick={() => setMode(tab.id, mode)}>
              {t(mode === "visual" ? "doc.visual" : "doc.source")}
            </button>
          ))}
        </div>
      </div>
      <div className="docview-plan-scroll">
        <article className="docview-plan">
          {tab.mode === "source" ? <pre className="docview-plan-source">{tab.plan.text}</pre> :
            <SessionLinkDirectory.Provider value={tab.plan.cwd}>
              <Markdown text={tab.plan.text} />
            </SessionLinkDirectory.Provider>}
        </article>
      </div>
    </div>
  );
}
