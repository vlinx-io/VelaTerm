//! Binding a group under a collection to a project reuses the shared asynchronous form with a URL-backed draft,
//! mirroring the collection working-directory dialog.

import { FormModal, type FieldDef } from "../../components/FormModal";
import { useT } from "../../i18n";
import { useTermStore } from "../../store/termStore";
import { groupBoundProject, isVirtualProject } from "../../types";
import {
  lockGroupNavigation,
  navigateGroupProject,
  writeGroupProjectDraft,
  type GroupProjectRoute,
} from "./groupNavigation";

export function GroupProjectDialog({ route }: { route: GroupProjectRoute }) {
  const t = useT();
  const projects = useTermStore((s) => s.projects);
  const groups = useTermStore((s) => s.groups);
  const treeLoaded = useTermStore((s) => s.treeLoaded);
  const group = groups.find((g) => g.id === route.groupId);
  if (!treeLoaded || !group) return null;

  // An ancestor's binding applies when the group has none of its own, so the empty choice names it.
  const parent = group.parentGroupId ? groups.find((g) => g.id === group.parentGroupId) : undefined;
  const inherited = groupBoundProject(groups, projects, group.parentGroupId);
  const choices = projects
    .filter((p) => !isVirtualProject(p))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({ value: p.id, label: p.name }));
  const fieldLabel = t("group.project");
  const fields: FieldDef[] = [
    {
      key: "projectId",
      label: fieldLabel,
      autoFocus: true,
      select: [
        {
          value: "",
          label: inherited && parent ? t("group.projectInherit", parent.name, inherited.name) : t("group.projectNone"),
        },
        ...choices,
      ],
    },
  ];

  return (
    <FormModal
      key={`group-project:${route.groupId}:${route.draft ?? ""}`}
      title={t("group.setProjectTitle")}
      description={t("group.projectDesc")}
      width={460}
      fields={fields}
      initial={{ projectId: route.draft ?? group.boundProjectId ?? "" }}
      submitLabel={t("common.save")}
      onValuesChange={(values) => writeGroupProjectDraft(values.projectId ?? "")}
      onCancel={() => navigateGroupProject(null)}
      onSubmit={async (values) => {
        // Picking the project an ancestor already supplies stores no binding of its own.
        const picked = values.projectId || null;
        lockGroupNavigation(true);
        try {
          await useTermStore.getState().setGroupProject(group.id, picked === inherited?.id ? null : picked);
          lockGroupNavigation(false);
          navigateGroupProject(null);
        } finally {
          lockGroupNavigation(false);
        }
      }}
    />
  );
}
