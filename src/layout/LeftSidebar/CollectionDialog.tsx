//! Collection creation, renaming, and working-directory binding reuse the shared asynchronous form with URL-backed presentation drafts.

import { useRef, useState } from "react";
import { FormModal, type FieldDef } from "../../components/FormModal";
import Icons from "../../components/Icons";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { useT } from "../../i18n";
import { isTauri } from "../../ipc/transport";
import { cn } from "../../lib/utils";
import { env, platform } from "../../platform";
import { FolderPickerModal } from "../../remote/FolderPickerModal";
import { useTermStore } from "../../store/termStore";
import { collectionNameTaken, inheritedCollectionPath } from "../../types";
import {
  lockCollectionNavigation,
  navigateCollectionDialog,
  writeCollectionDraft,
  writeCollectionPathDraft,
  type CollectionDialogRoute,
} from "./collectionNavigation";

function WorkingDirInput({
  value,
  onChange,
  disabled,
  placeholder,
  hint,
  autoFocus,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  placeholder: string;
  hint: string;
  autoFocus?: boolean;
  ariaLabel: string;
}) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const native = isTauri || env.isElectron;
  const hasValue = value.length > 0;

  const browse = async () => {
    if (!native) {
      setPickerOpen(true);
      return;
    }
    const picked = await platform.dialog.pickDirectory();
    if (picked) onChange(picked);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Input
            ref={inputRef}
            className={cn("font-mono text-ui-sm", hasValue && "pr-7")}
            aria-label={ariaLabel}
            disabled={disabled}
            autoFocus={autoFocus}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          {hasValue && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={disabled}
              title={t("collection.clearWorkingDir")}
              aria-label={t("collection.clearWorkingDir")}
              className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => {
                onChange("");
                inputRef.current?.focus();
              }}
            >
              <Icons.x size={12} aria-hidden="true" />
            </Button>
          )}
        </div>
        <Button type="button" variant="outline" className="shrink-0" disabled={disabled} onClick={() => void browse()}>
          <Icons.folder size={14} aria-hidden="true" />
          {t("location.browse")}
        </Button>
      </div>
      <div className="text-ui-xs leading-relaxed text-muted-foreground break-words">{hint}</div>
      {pickerOpen && (
        <FolderPickerModal
          title={t("location.pickerTitle")}
          confirmLabel={t("dir.choose")}
          initialPath={value.trim() || undefined}
          zIndex={1250}
          onCancel={() => setPickerOpen(false)}
          onChoose={(path) => {
            onChange(path);
            setPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}

export function CollectionDialog({ route }: { route: CollectionDialogRoute }) {
  const t = useT();
  const projects = useTermStore(s => s.projects);
  const groups = useTermStore(s => s.groups);
  const treeLoaded = useTermStore(s => s.treeLoaded);
  const project = projects.find(p => p.id === route.id);
  const group = route.kind === "convert" ? groups.find(g => g.id === route.id) : undefined;
  if ((route.kind === "rename" || route.kind === "path" || route.kind === "convert") && !treeLoaded) return null;
  if (route.kind === "convert" && !group) return null;

  if (route.kind === "convert" && group) {
    return (
      <FormModal
        key={`convert:${route.id}:${route.draft ?? ""}`}
        title={t("collection.convertTitle")}
        description={t("collection.convertDesc")}
        width={400}
        fields={[
          {
            key: "name",
            label: t("collection.name"),
            placeholder: t("collection.namePlaceholder"),
            required: true,
            autoFocus: true,
          },
        ]}
        initial={{ name: route.draft ?? group.name }}
        submitLabel={t("collection.convertSubmit")}
        validate={values => collectionNameTaken(projects, values.name) ? t("collection.duplicateName") : null}
        formatSubmitError={error => {
          const message = error instanceof Error ? error.message : String(error);
          return message.includes("A collection with this name already exists") ? t("collection.duplicateName") : message;
        }}
        onValuesChange={values => writeCollectionDraft(values.name)}
        onCancel={() => navigateCollectionDialog(null)}
        onSubmit={async values => {
          lockCollectionNavigation(true);
          try {
            await useTermStore.getState().convertGroupToCollection(group.id, values.name.trim());
            lockCollectionNavigation(false);
            navigateCollectionDialog(null);
          } finally {
            lockCollectionNavigation(false);
          }
        }}
      />
    );
  }

  const inherited = inheritedCollectionPath(
    projects,
    route.kind === "create" ? route.parentId : project?.collectionId,
  );
  const workingDirHint = inherited
    ? t("collection.workingDirInheritHint", inherited.source.name, inherited.path)
    : t("collection.workingDirHint");

  if (route.kind === "path") {
    const fieldLabel = t("collection.workingDir");
    const fields: FieldDef[] = [
      {
        key: "workingDir",
        label: fieldLabel,
        renderContainer: "group",
        render: (value, onChange, ctx) => (
          <WorkingDirInput
            value={value}
            onChange={onChange}
            disabled={ctx.disabled}
            placeholder={t("collection.workingDirPlaceholder")}
            hint={workingDirHint}
            autoFocus
            ariaLabel={fieldLabel}
          />
        ),
      },
    ];
    return (
      <FormModal
        key={`path:${route.id}:${route.workingDirDraft ?? ""}`}
        title={t("collection.setWorkingDirTitle")}
        description={t("collection.workingDirDesc")}
        width={460}
        fields={fields}
        initial={{ workingDir: route.workingDirDraft ?? project?.workingDir ?? "" }}
        submitLabel={t("common.save")}
        onValuesChange={values => writeCollectionPathDraft(values.workingDir ?? "")}
        onCancel={() => navigateCollectionDialog(null)}
        onSubmit={async values => {
          lockCollectionNavigation(true);
          try {
            await useTermStore.getState().setCollectionWorkingDir(route.id!, values.workingDir?.trim() || null);
            lockCollectionNavigation(false);
            navigateCollectionDialog(null);
          } finally {
            lockCollectionNavigation(false);
          }
        }}
      />
    );
  }

  const workingDirLabel = t("collection.workingDirOptional");
  const fields: FieldDef[] = route.kind === "create"
    ? [
        { key: "name", label: t("collection.name"), placeholder: t("collection.namePlaceholder"), required: true, autoFocus: true },
        {
          key: "workingDir",
          label: workingDirLabel,
          renderContainer: "group",
          render: (value, onChange, ctx) => (
            <WorkingDirInput
              value={value}
              onChange={onChange}
              disabled={ctx.disabled}
              placeholder={t("collection.workingDirPlaceholder")}
              hint={workingDirHint}
              ariaLabel={workingDirLabel}
            />
          ),
        },
      ]
    : [{ key: "name", label: t("collection.name"), placeholder: t("collection.namePlaceholder"), required: true, autoFocus: true }];

  return <FormModal
    key={`${route.kind}:${route.id}:${route.parentId}:${route.draft}:${route.workingDirDraft}`}
    title={route.kind === "create" ? t("collection.title") : t("collection.renameTitle")}
    width={route.kind === "create" ? 440 : 380}
    fields={fields}
    initial={{
      name: route.draft ?? project?.name ?? "",
      ...(route.kind === "create" ? { workingDir: route.workingDirDraft ?? "" } : {}),
    }}
    submitLabel={route.kind === "create" ? t("collection.submit") : t("common.save")}
    validate={values => collectionNameTaken(projects, values.name, route.id ?? undefined) ? t("collection.duplicateName") : null}
    formatSubmitError={error => {
      const message = error instanceof Error ? error.message : String(error);
      return message.includes("A collection with this name already exists") ? t("collection.duplicateName") : message;
    }}
    onValuesChange={values => {
      writeCollectionDraft(values.name);
      if (route.kind === "create") writeCollectionPathDraft(values.workingDir ?? "");
    }}
    onCancel={() => navigateCollectionDialog(null)}
    onSubmit={async values => {
      lockCollectionNavigation(true);
      try {
        const state = useTermStore.getState();
        if (route.kind === "create") {
          const trimmedName = values.name.trim();
          const trimmedDir = values.workingDir?.trim() || "";
          if (trimmedDir) await state.addVirtualProject(trimmedName, route.parentId, trimmedDir);
          else if (route.parentId) await state.addVirtualProject(trimmedName, route.parentId);
          else await state.addVirtualProject(trimmedName);
        }
        else await state.renameNode("project", route.id!, values.name.trim());
        lockCollectionNavigation(false);
        navigateCollectionDialog(null);
      } finally { lockCollectionNavigation(false); }
    }}
  />;
}
