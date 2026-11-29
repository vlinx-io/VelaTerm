//! Exposes the host's single React runtime and Vlinx UI kit on `globalThis.__VLX_SHARED__`
//! so external ESM plugin bundles share the exact same React instance (avoiding duplicate-hook
//! errors) and native Vlinx components without bundling copies of React.

import * as CmCommands from "@codemirror/commands";
import * as CmLanguage from "@codemirror/language";
import * as CmMerge from "@codemirror/merge";
import * as CmState from "@codemirror/state";
import * as CmView from "@codemirror/view";
import * as LezerHighlight from "@lezer/highlight";
import * as React from "react";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import * as ReactJsxRuntime from "react/jsx-runtime";
import { AgentPermissionSelect } from "../components/AgentPermissionSelect";
import { Backdrop } from "../components/Backdrop";
import Combo from "../components/Combo";
import { ContextMenu } from "../components/ContextMenu";
import * as CodeMirrorTheme from "../components/diff/codeMirrorTheme";
import { Field, FieldStack } from "../components/Field";
import { FormModal } from "../components/FormModal";
import Icons from "../components/Icons";
import { ModelEffortFields, useLaunchModels, useLaunchOptions } from "../components/LaunchFields";
import { RepositoryMergeModal } from "../components/MergeModal";
import { PasswordField } from "../components/PasswordField";
import Select from "../components/Select";
import { Splitter } from "../components/Splitter";
import { useSuspendNativeViews } from "../hooks/nativeViewSuspend";
import { onTransportDisconnect, onTransportReconnect } from "../ipc/transport";
import { cn } from "../lib/utils";
import * as ShadcnUi from "../components/ui";
import { DirectoryPicker } from "../remote/DirectoryPickerModal";
import { ChatSessionView } from "./ChatSessionView";
import type { VlxPluginUiKit } from "./sdk";

export interface VlxSharedRuntime {
  react: typeof React;
  reactDom: typeof ReactDOM;
  reactDomClient: typeof ReactDOMClient;
  reactJsxRuntime: typeof ReactJsxRuntime;
  cmView: typeof CmView;
  cmState: typeof CmState;
  cmCommands: typeof CmCommands;
  cmLanguage: typeof CmLanguage;
  cmMerge: typeof CmMerge;
  lezerHighlight: typeof LezerHighlight;
  codeMirrorTheme: typeof CodeMirrorTheme;
  transport: {
    onTransportDisconnect: typeof onTransportDisconnect;
    onTransportReconnect: typeof onTransportReconnect;
  };
  ui: VlxPluginUiKit;
}

const SHARED_UI: VlxPluginUiKit = {
  Select,
  Combo,
  Field,
  FieldStack,
  PasswordField,
  ContextMenu,
  Backdrop,
  FormModal,
  Splitter,
  Icons,
  DirectoryPicker,
  RepositoryMergeModal,
  ChatSessionView,
  ModelEffortFields,
  AgentPermissionSelect,
  useLaunchOptions,
  useLaunchModels,
  useSuspendNativeViews,
  cn,
  shadcn: ShadcnUi,
  Alert: ShadcnUi.Alert,
  AlertTitle: ShadcnUi.AlertTitle,
  AlertDescription: ShadcnUi.AlertDescription,
  AlertDialog: ShadcnUi.AlertDialog,
  AlertDialogTrigger: ShadcnUi.AlertDialogTrigger,
  AlertDialogContent: ShadcnUi.AlertDialogContent,
  AlertDialogHeader: ShadcnUi.AlertDialogHeader,
  AlertDialogTitle: ShadcnUi.AlertDialogTitle,
  AlertDialogDescription: ShadcnUi.AlertDialogDescription,
  AlertDialogFooter: ShadcnUi.AlertDialogFooter,
  AlertDialogAction: ShadcnUi.AlertDialogAction,
  AlertDialogCancel: ShadcnUi.AlertDialogCancel,
  Badge: ShadcnUi.Badge,
  Button: ShadcnUi.Button,
  Card: ShadcnUi.Card,
  CardHeader: ShadcnUi.CardHeader,
  CardTitle: ShadcnUi.CardTitle,
  CardDescription: ShadcnUi.CardDescription,
  CardContent: ShadcnUi.CardContent,
  CardFooter: ShadcnUi.CardFooter,
  Checkbox: ShadcnUi.Checkbox,
  Collapsible: ShadcnUi.Collapsible,
  CollapsibleTrigger: ShadcnUi.CollapsibleTrigger,
  CollapsibleContent: ShadcnUi.CollapsibleContent,
  Dialog: ShadcnUi.Dialog,
  DialogTrigger: ShadcnUi.DialogTrigger,
  DialogContent: ShadcnUi.DialogContent,
  DialogHeader: ShadcnUi.DialogHeader,
  DialogTitle: ShadcnUi.DialogTitle,
  DialogDescription: ShadcnUi.DialogDescription,
  DialogFooter: ShadcnUi.DialogFooter,
  DialogClose: ShadcnUi.DialogClose,
  DropdownMenu: ShadcnUi.DropdownMenu,
  DropdownMenuTrigger: ShadcnUi.DropdownMenuTrigger,
  DropdownMenuContent: ShadcnUi.DropdownMenuContent,
  DropdownMenuItem: ShadcnUi.DropdownMenuItem,
  DropdownMenuCheckboxItem: ShadcnUi.DropdownMenuCheckboxItem,
  DropdownMenuSeparator: ShadcnUi.DropdownMenuSeparator,
  DropdownMenuLabel: ShadcnUi.DropdownMenuLabel,
  Input: ShadcnUi.Input,
  Kbd: ShadcnUi.Kbd,
  Label: ShadcnUi.Label,
  Popover: ShadcnUi.Popover,
  PopoverTrigger: ShadcnUi.PopoverTrigger,
  PopoverContent: ShadcnUi.PopoverContent,
  Progress: ShadcnUi.Progress,
  RadioGroup: ShadcnUi.RadioGroup,
  RadioGroupItem: ShadcnUi.RadioGroupItem,
  ScrollArea: ShadcnUi.ScrollArea,
  ScrollBar: ShadcnUi.ScrollBar,
  Separator: ShadcnUi.Separator,
  Skeleton: ShadcnUi.Skeleton,
  Switch: ShadcnUi.Switch,
  Table: ShadcnUi.Table,
  TableHeader: ShadcnUi.TableHeader,
  TableBody: ShadcnUi.TableBody,
  TableRow: ShadcnUi.TableRow,
  TableHead: ShadcnUi.TableHead,
  TableCell: ShadcnUi.TableCell,
  Tabs: ShadcnUi.Tabs,
  TabsList: ShadcnUi.TabsList,
  TabsTrigger: ShadcnUi.TabsTrigger,
  TabsContent: ShadcnUi.TabsContent,
  Textarea: ShadcnUi.Textarea,
  Toggle: ShadcnUi.Toggle,
  ToggleGroup: ShadcnUi.ToggleGroup,
  ToggleGroupItem: ShadcnUi.ToggleGroupItem,
  Tooltip: ShadcnUi.Tooltip,
  TooltipProvider: ShadcnUi.TooltipProvider,
  TooltipTrigger: ShadcnUi.TooltipTrigger,
  TooltipContent: ShadcnUi.TooltipContent,
};

let installed = false;

export function getPluginUiKit(): VlxPluginUiKit {
  return SHARED_UI;
}

export function initPluginSharedGlobals(): void {
  if (installed || typeof globalThis === "undefined") return;
  installed = true;
  (globalThis as unknown as { __VLX_SHARED__?: VlxSharedRuntime }).__VLX_SHARED__ = {
    react: React,
    reactDom: ReactDOM,
    reactDomClient: ReactDOMClient,
    reactJsxRuntime: ReactJsxRuntime,
    cmView: CmView,
    cmState: CmState,
    cmCommands: CmCommands,
    cmLanguage: CmLanguage,
    cmMerge: CmMerge,
    lezerHighlight: LezerHighlight,
    codeMirrorTheme: CodeMirrorTheme,
    transport: { onTransportDisconnect, onTransportReconnect },
    ui: SHARED_UI,
  };
}
