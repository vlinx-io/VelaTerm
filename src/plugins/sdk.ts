//! Public TypeScript SDK contract between VelaTerm's frontend host and external ESM plugins.

import type { ComponentType } from "react";
import type { AgentPermissionSelect } from "../components/AgentPermissionSelect";
import type { Backdrop } from "../components/Backdrop";
import type Combo from "../components/Combo";
import type { ContextMenu, MenuItem } from "../components/ContextMenu";
import type { Field, FieldStack } from "../components/Field";
import type { FormModal } from "../components/FormModal";
import type Icons from "../components/Icons";
import type { ModelEffortFields, useLaunchModels, useLaunchOptions } from "../components/LaunchFields";
import type { RepositoryMergeModal } from "../components/MergeModal";
import type { PasswordField } from "../components/PasswordField";
import type Select from "../components/Select";
import type { Splitter } from "../components/Splitter";
import type { useSuspendNativeViews } from "../hooks/nativeViewSuspend";
import type { FileBlob, FilePreview } from "../ipc/info";
import type { Transfer } from "../ipc/transfer";
import type { DirectoryPicker } from "../remote/DirectoryPickerModal";
import type { Locale } from "../i18n";
import type { cn } from "../lib/utils";
import type * as ShadcnUi from "../components/ui";
import type { ChatSessionView } from "./ChatSessionView";

export type VlxShadcnUi = typeof ShadcnUi;

export interface VlxPluginUiKit {
  Select: typeof Select;
  Combo: typeof Combo;
  Field: typeof Field;
  FieldStack: typeof FieldStack;
  PasswordField: typeof PasswordField;
  ContextMenu: typeof ContextMenu;
  Backdrop: typeof Backdrop;
  FormModal: typeof FormModal;
  Splitter: typeof Splitter;
  Icons: typeof Icons;
  DirectoryPicker: typeof DirectoryPicker;
  RepositoryMergeModal: typeof RepositoryMergeModal;
  ChatSessionView: typeof ChatSessionView;
  ModelEffortFields: typeof ModelEffortFields;
  AgentPermissionSelect: typeof AgentPermissionSelect;
  useLaunchOptions: typeof useLaunchOptions;
  useLaunchModels: typeof useLaunchModels;
  useSuspendNativeViews: typeof useSuspendNativeViews;
  /** Utility for merging shadcn/Tailwind class names. */
  cn: typeof cn;
  /** Full VelaTerm shadcn/ui primitive namespace (including Radix Select and ContextMenu). */
  shadcn: VlxShadcnUi;
  /** Non-colliding shadcn/ui primitives exposed directly for ergonomic plugin usage. */
  Alert: typeof ShadcnUi.Alert;
  AlertTitle: typeof ShadcnUi.AlertTitle;
  AlertDescription: typeof ShadcnUi.AlertDescription;
  AlertDialog: typeof ShadcnUi.AlertDialog;
  AlertDialogTrigger: typeof ShadcnUi.AlertDialogTrigger;
  AlertDialogContent: typeof ShadcnUi.AlertDialogContent;
  AlertDialogHeader: typeof ShadcnUi.AlertDialogHeader;
  AlertDialogTitle: typeof ShadcnUi.AlertDialogTitle;
  AlertDialogDescription: typeof ShadcnUi.AlertDialogDescription;
  AlertDialogFooter: typeof ShadcnUi.AlertDialogFooter;
  AlertDialogAction: typeof ShadcnUi.AlertDialogAction;
  AlertDialogCancel: typeof ShadcnUi.AlertDialogCancel;
  Badge: typeof ShadcnUi.Badge;
  Button: typeof ShadcnUi.Button;
  Card: typeof ShadcnUi.Card;
  CardHeader: typeof ShadcnUi.CardHeader;
  CardTitle: typeof ShadcnUi.CardTitle;
  CardDescription: typeof ShadcnUi.CardDescription;
  CardContent: typeof ShadcnUi.CardContent;
  CardFooter: typeof ShadcnUi.CardFooter;
  Checkbox: typeof ShadcnUi.Checkbox;
  Collapsible: typeof ShadcnUi.Collapsible;
  CollapsibleTrigger: typeof ShadcnUi.CollapsibleTrigger;
  CollapsibleContent: typeof ShadcnUi.CollapsibleContent;
  Dialog: typeof ShadcnUi.Dialog;
  DialogTrigger: typeof ShadcnUi.DialogTrigger;
  DialogContent: typeof ShadcnUi.DialogContent;
  DialogHeader: typeof ShadcnUi.DialogHeader;
  DialogTitle: typeof ShadcnUi.DialogTitle;
  DialogDescription: typeof ShadcnUi.DialogDescription;
  DialogFooter: typeof ShadcnUi.DialogFooter;
  DialogClose: typeof ShadcnUi.DialogClose;
  DropdownMenu: typeof ShadcnUi.DropdownMenu;
  DropdownMenuTrigger: typeof ShadcnUi.DropdownMenuTrigger;
  DropdownMenuContent: typeof ShadcnUi.DropdownMenuContent;
  DropdownMenuItem: typeof ShadcnUi.DropdownMenuItem;
  DropdownMenuCheckboxItem: typeof ShadcnUi.DropdownMenuCheckboxItem;
  DropdownMenuSeparator: typeof ShadcnUi.DropdownMenuSeparator;
  DropdownMenuLabel: typeof ShadcnUi.DropdownMenuLabel;
  Input: typeof ShadcnUi.Input;
  Kbd: typeof ShadcnUi.Kbd;
  Label: typeof ShadcnUi.Label;
  Popover: typeof ShadcnUi.Popover;
  PopoverTrigger: typeof ShadcnUi.PopoverTrigger;
  PopoverContent: typeof ShadcnUi.PopoverContent;
  Progress: typeof ShadcnUi.Progress;
  RadioGroup: typeof ShadcnUi.RadioGroup;
  RadioGroupItem: typeof ShadcnUi.RadioGroupItem;
  ScrollArea: typeof ShadcnUi.ScrollArea;
  ScrollBar: typeof ShadcnUi.ScrollBar;
  Separator: typeof ShadcnUi.Separator;
  Skeleton: typeof ShadcnUi.Skeleton;
  Switch: typeof ShadcnUi.Switch;
  Table: typeof ShadcnUi.Table;
  TableHeader: typeof ShadcnUi.TableHeader;
  TableBody: typeof ShadcnUi.TableBody;
  TableRow: typeof ShadcnUi.TableRow;
  TableHead: typeof ShadcnUi.TableHead;
  TableCell: typeof ShadcnUi.TableCell;
  Tabs: typeof ShadcnUi.Tabs;
  TabsList: typeof ShadcnUi.TabsList;
  TabsTrigger: typeof ShadcnUi.TabsTrigger;
  TabsContent: typeof ShadcnUi.TabsContent;
  Textarea: typeof ShadcnUi.Textarea;
  Toggle: typeof ShadcnUi.Toggle;
  ToggleGroup: typeof ShadcnUi.ToggleGroup;
  ToggleGroupItem: typeof ShadcnUi.ToggleGroupItem;
  Tooltip: typeof ShadcnUi.Tooltip;
  TooltipProvider: typeof ShadcnUi.TooltipProvider;
  TooltipTrigger: typeof ShadcnUi.TooltipTrigger;
  TooltipContent: typeof ShadcnUi.TooltipContent;
}

export interface VlxPluginTabDescriptor {
  id: string;
  label: string;
  tooltip?: string;
  active: boolean;
  href: string;
  icon?: "folder" | "trash" | "plugin";
  dirty?: boolean;
  onActivate: () => void;
  onClose: () => void;
  contextMenu?: MenuItem[];
}

export interface VlxPluginOpenTabOptions {
  subKey?: string;
  label?: string;
  tooltip?: string;
  route?: string;
  params?: Record<string, string>;
  icon?: "folder" | "trash" | "plugin";
  dirty?: boolean;
  contextMenu?: MenuItem[];
  activate?: boolean;
}

export interface VlxPluginTabPatch {
  label?: string;
  tooltip?: string;
  route?: string;
  params?: Record<string, string>;
  icon?: "folder" | "trash" | "plugin";
  dirty?: boolean;
  contextMenu?: MenuItem[];
}

export interface VlxPluginTabContext {
  tabId: string | null;
  subKey: string | null;
  route: string;
  params: Record<string, string>;
  active: boolean;
}

export interface VlxPluginRunningSession {
  id: string;
  name: string;
  kind: string;
  cwd: string;
  working: boolean;
}

export interface VlxPluginTransfers {
  getTransfers: () => Transfer[];
  subscribeTransfers: (cb: () => void) => () => void;
  startUpload: (file: File, destinationDir: string) => Promise<boolean>;
  startDownload: (absPath: string) => Promise<void>;
  cancelTransfer: (id: string) => void;
}

export interface VlxPluginEnv {
  readonly isMac: boolean;
  readonly isBrowser: boolean;
  readonly isRemoteWindow: boolean;
  readonly hasNativeHost: boolean;
  readonly isShareSurface: boolean;
  droppedPaths: (transfer: DataTransfer) => Promise<Array<{ path: string }>>;
}

export interface VlxPluginWorkspaceProject {
  id: string;
  name: string;
  rootPath: string;
  collectionId?: string | null;
}

export interface VlxPluginWorkspaceState {
  projects: VlxPluginWorkspaceProject[];
  activeProjectRoot: string;
  selectProject: (rootPath: string) => void;
  importProject: () => void;
  createProject: () => void;
  cloneProject: () => void;
}

export type PluginTranslateFn = (key: string, ...args: Array<string | number>) => string;

export interface VlxPluginHost {
  readonly pluginId: string;
  /** Invoke a backend RPC command on this plugin's sidecar process. */
  invoke: <T = unknown>(command: string, args?: Record<string, unknown>) => Promise<T>;
  /** Invoke an allowlisted host command on VelaTerm's core backend (e.g. AI commit draft, session changes). */
  callHost: <T = unknown>(command: string, args?: Record<string, unknown>) => Promise<T>;
  /** Subscribe to an event emitted by this plugin's sidecar process. */
  listen: <T = unknown>(eventName: string, handler: (payload: T) => void) => () => void;
  /** Open a terminal tab backed by a virtual PTY shell URI (e.g. `colab://<name>`) or a working directory. */
  openTerminal: (opts: { shell?: string; cwd?: string; name?: string; title?: string }) => void;
  /** Open an existing host session tab in CenterPane (e.g. a spawned Worker worktree session). */
  openSession: (sessionId: string) => void;
  /** Open a local file in VelaTerm's built-in document editor tab (`DocView`). */
  openDoc: (absPath: string) => void;
  /** Open a local file or folder with the operating system's default application. */
  openPath: (absPath: string) => Promise<void>;
  /** Open the native OS directory picker on local desktop shells; returns null on cancel or in browser/remote windows. */
  pickDirectory: (opts?: { title?: string; defaultPath?: string }) => Promise<string | null>;
  /** Copy plain text to the host clipboard. */
  copyText: (text: string) => Promise<void>;
  /** Read a bounded text preview for a local file. */
  readFilePreview: (absPath: string) => Promise<FilePreview>;
  /** Load a binary file blob (image/media/PDF) in chunks for previewing. */
  loadFileBlob: (absPath: string, isCancelled?: () => boolean) => Promise<FileBlob | null>;
  /** Expand VelaTerm's right panel if it is currently collapsed. */
  openRightPanel: () => void;
  /** Publish multi-tab entries into VelaTerm's unified TabBar (replaces the single default PluginTab). */
  setTabs: (tabs: VlxPluginTabDescriptor[]) => void;
  /** Open or focus a host-managed center-pane tab owned by termStore without maintaining active flags manually. */
  openTab?: (opts?: VlxPluginOpenTabOptions) => string;
  /** Update title, dirty indicator, route, or context menu on an open host-managed tab for this plugin. */
  updateTab?: (subKey: string, patch: VlxPluginTabPatch) => void;
  /** Close a specific sub-tab (default `"main"`) of this plugin and let the host restore the prior tab. */
  closeTab?: (subKey?: string) => void;
  /** Read the current tab's scoped route, parameters, and visibility inside a keep-alive CenterPage. */
  useTabContext?: () => VlxPluginTabContext | null;
  /** Reactively read running terminal and agent sessions with their working directories. */
  useRunningSessions: () => VlxPluginRunningSession[];
  /** Update the unread/pending counter badge shown on this plugin's SidebarRail icon. */
  setBadgeCount: (count: number) => void;
  /** Open an external URL in the user's system browser. */
  openExternal: (url: string) => Promise<void>;
  /** Navigate this plugin's center page to a sub-route (e.g. `"overview"`, `"tasks"`). */
  navigate: (subRoute: string | null) => void;
  /** Build a full `url.href` preserving `?plugin=<id>` and updating plugin query parameters. */
  buildUrl: (params: Record<string, string | number | null | undefined>, subRoute?: string | null) => string;
  /** Navigate within this plugin by updating query parameters (preserving full `url.href`). */
  navigateParams: (params: Record<string, string | number | null | undefined>, replace?: boolean) => void;
  /** Read the current sub-route of this plugin (or null when inactive). */
  useRoute: () => string | null;
  /** Reactively read `window.location.search` whenever navigation occurs. */
  useLocationSearch: () => string;
  /** Reactively read VelaTerm's imported workspace projects and trigger project import/create/clone dialogs. */
  useWorkspaceProjects: () => VlxPluginWorkspaceState;
  /** Translate a plugin-scoped i18n key reactively as the user changes interface language. */
  useT: () => PluginTranslateFn;
  /** Fallback to VelaTerm's core `t(...)` dictionary for shared common/git strings. */
  useHostT: () => PluginTranslateFn;
  /** Synchronously translate a plugin-scoped i18n key outside React hooks (e.g. context menu builders). */
  t?: PluginTranslateFn;
  /** Synchronously translate a host core i18n key outside React hooks. */
  hostT?: PluginTranslateFn;
  /** Current interface locale code (e.g. `"en"`, `"zh-CN"`). */
  getLocale: () => Locale;
  /** File upload/download transfer queue integration for browser and remote windows. */
  readonly transfers: VlxPluginTransfers;
  /** Runtime environment flags and native drag-and-drop path resolution. */
  readonly env: VlxPluginEnv;
  /** Shared Vlinx UI components so plugins match the native interface. */
  readonly ui: VlxPluginUiKit;
}

export interface VlxPluginRegistration {
  /** Component rendered inside LeftSidebar when the plugin's rail icon is selected. */
  Sidebar?: ComponentType;
  /** Optional header action buttons rendered inside LeftSidebar's `.col-head` when this plugin's sidebar is shown. */
  SidebarHeaderActions?: ComponentType;
  /** Component rendered inside CenterPane when `?plugin=<id>` is active. */
  CenterPage?: ComponentType<{ route: string }>;
  /** Optional component rendered inside RightPanel when `?plugin=<id>` is active. */
  RightPanel?: ComponentType;
  /** Optional handler invoked when clicking the TabBar `+` button while this plugin is active. */
  onNewTab?: () => void;
  /** Optional cleanup hook invoked before unloading or reloading the plugin. */
  dispose?: () => void;
}

export interface VlxPluginModule {
  activate: (host: VlxPluginHost) => VlxPluginRegistration | Promise<VlxPluginRegistration>;
}
