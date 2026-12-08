import { useContext, useState } from "react";
import Icons from "../../../components/Icons";
import { useT } from "../../../i18n";
import { useTermStore } from "../../../store/termStore";
import { SessionLinkDirectory } from "./links";
import { formatSubmissionError } from "../../../ipc/backendError";

export function OpenPlanButton({ text, load }: { text?: string; load?: () => Promise<string | null> }) {
  const t = useT();
  const cwd = useContext(SessionLinkDirectory);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    setError(null);
    setLoading(true);
    try {
      const plan = load ? await load() : text;
      if (!plan?.trim()) throw new Error(t("chat.history.unavailable"));
      useTermStore.getState().openPlanTab(plan, t("chat.plan.tab"), cwd);
    } catch (cause) {
      setError(formatSubmissionError(String(cause)));
    } finally {
      setLoading(false);
    }
  };
  return (
    <span className="sv-open-plan">
      <button type="button" className="vlx-btn" disabled={loading} onClick={() => void open()}>
        <Icons.external size={13} />
        {t(loading ? "common.loading" : "chat.plan.openTab")}
      </button>
      {error && <span role="alert" className="sv-plan-error">{error}</span>}
    </span>
  );
}
