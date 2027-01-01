# Changelog

> Created: 2026-07-09 16:10 · Updated: 2027-01-01

All notable changes to VelaTerm are documented here, newest first.
v0.1.91 is the first public release; earlier version numbers were internal iterations and are not covered.

---

## v0.3.13 — 2027-01-01

- ⏪ Added conversation rewind (`/rewind`) and edit-and-resend support for Antigravity conversations (`agy` 1.5.28 and later), preserving rewound history cleanly when reopening tabs.
- 🔕 Added a session Mute toggle in single- and multi-select context menus and the mobile action sheet to suppress Pending indicators, desktop notifications, and mobile push alerts across restarts.
- 🤖 Added interactive cards for asynchronous Codex questions and support for reading compressed `.jsonl.zst` Codex session history, search records, and settings.
- 🗂️ Added a sidebar Viewed filter with a Settings option to hide Viewed indicators, an option when deleting sessions to also archive Codex threads or delete native Claude and Antigravity conversations, and improved mobile terminal touch selection, font sizing, and link actions.
- 🔤 Added an inline font and font-size popover directly in terminal and conversation pane headers, streamlined the sidebar header and agent picker, and fixed hover action buttons appearing reliably on unselected sidebar rows on macOS.
- 🌐 Made remote workspaces faster and more responsive, isolated SSH close-confirmation dialogs per window with accurate running-session counts and instant window hiding, and synced updated `vela-server` passwords automatically after tunnel reconnects.
- ⚡ Loaded startup history in non-blocking pages so large conversations open quickly without stalling the interface.
- 🧩 Expanded the plugin SDK and host API with local project import, session lookup and creation, ICU plural formatting, reliable plugin tab pinning on page refresh, unclipped context menus, localized mobile plugin titles, and availability checks for Assist file and Git actions.
- 🧭 Strictly enforced disabled independent review in v2 Plan/Execute workflows and fixed file permissions in Fedora RPM packages.

## v0.3.12 — 2026-12-26

- 🌐 Overhauled remote workspaces across SSH, URL, and same-account Remote access with stable ports, native SSH and URL windows on Linux desktop, independent local appearance and zoom preferences without repeating onboarding, `ProxyJump` and recursive `~/.ssh/config` `Include` support, automatic port-forwarding recovery and `localhost` link forwarding, and a close-window confirmation dialog for active remote sessions.
- 📂 Added recursive folder drag-and-drop upload, streaming ZIP directory downloads, automatic upload when dropping non-image files into remote conversations, incremental terminal reconnects, passwordless `#pair=` link detection, and remote plugin management via Settings and `vela-server plugin`.
- 📱 Upgraded the Mobile App to v0.1.4 with signed incremental OTA updates, background keep-alive and persistent iOS storage, Mainland China (`velaterm.cn`) support, in-app Ed25519 SSH key generation and import, camera and photo attachments with draft preservation, mobile task and global search sheets, foldable and tablet split layouts, unified diffs, and touch terminal pinch-to-zoom and find.
- 🐧 Added official signed APT (Debian/Ubuntu) and YUM/DNF (RHEL/Fedora) repositories alongside `.deb` and `.rpm` desktop packages for both `velaterm` and `vela-server`, with `vela-server update` and `doctor` recognizing package-manager installs automatically.
- 🗂️ Added a chronological session list view to each sidebar pane with Pending sessions pinned at the top and two-step archive/delete confirmation, freed title space from hidden row actions while keeping status badges aligned, and stopped the first click in Projects from scrolling back to the active session.
- ✨ Added Claude Code prompt suggestions in both plain and Markdown conversation editors with a toggle in Settings, and surfaced newly released local Claude Code CLI models in the model picker right away with deduplicated snapshots and live refresh.
- 🔗 Added Open in VelaTerm to the right-click menu on conversation links so files open directly in built-in document and media tabs (matching `vopen`) and web URLs open in the built-in browser tab on desktop.
- 💬 Added one-click stop-and-retry when a conversation message fails due to a lingering agent process, synced Codex conversation read state with the Codex app server, and improved streaming performance on long replies with incremental text updates.
- 🧩 Expanded the plugin host API with agent catalog, model listing, and session stop controls alongside a unified read-only security audit permission policy across Antigravity, Claude, Codex, OpenCode, and ZCode.
- 🧭 Replaced the orchestration standing-by hourglass with a clean pause icon, added fast localized hover tooltips to status indicators across the sidebar and tab bar, and removed the Game Center entry from the activity bar.

## v0.3.11 — 2026-12-20

- 🌏 Mainland China (`velaterm.cn`) now supports account sign-in, authorization codes, Remote sharing, and mobile push notifications with automatic tunnel reconnection when switching regions, plus offline status guidance and local sign-out recovery.
- 🌐 Added configurable HTTP/HTTPS proxy and bypass rules in Settings ▸ General for updates, managed agent downloads, model catalogs, and translation, while always keeping local loopback connections direct.
- 🖥️ You can now launch `vela-server` with a single `npx @velaterm/server` command and pair browsers or mobile devices directly through zero-prompt, passwordless end-to-end encrypted links and QR codes.
- 💬 Added `/resume` in Claude conversations to search and resume earlier conversations in the same directory, along with `/rename` to rename the tab and `/color` to tint the session tab.
- 🌿 Folder projects in the sidebar now display existing Git worktrees as interactive rows where you can create new agent or terminal sessions directly inside a worktree and run branch, sync, merge, and removal actions from the context menu.
- ⚙️ Added per-agent and per-session custom environment variables (with blank values to unset inherited variables and masked remote viewing) across all chat and terminal agents, plus a Settings ▸ Agents toggle to hide unused agents from the sidebar `+` menu.
- 📎 You can now drag files or folders—including multi-selections—from the Files panel directly into the conversation input to insert `@file` mentions (hold `Shift` for absolute paths).
- 🧭 Redesigned orchestration wait indicators into three distinct borderless icons (waiting on children, reported, and standing by for parent), added a Collapse agent steps by default option in Settings ▸ Conversation, and displayed running background tasks on locked executor sessions.
- ⚡ Improved ZCode conversations to preserve visible history when sending a message immediately after reopening, fall back automatically if a remote runtime config is incompatible, and surface one-click updates for earlier VelaTerm installs.
- ⌨️ Anchored terminal IME composition previews directly to the cursor position, completed Markdown code fences cleanly after IME composition in the conversation editor, and added session-level app approval memory for Codex Computer Use.
- 🛠️ Allowed viewed idle tabs to recycle at the background tab limit, made dragging sessions into projects or groups honor New Session on Top, prevented managed Claude runtimes from self-updating out of band, and enabled Thin LTO to shrink release binaries.

## v0.3.10 — 2026-12-13

- ⏰ Added built-in Scheduled Tasks with a dedicated activity bar workbench and `vcron` CLI to run shell commands or native AI agent sessions (including Antigravity, Claude, Codex, and all chat-capable agents) on cron, interval, or one-time schedules with missed-run catch-up.
- 🖥️ Added standalone `vela-server` distribution with one-line install scripts, background service management, device pairing, and built-in self-update commands.
- 🤖 Added Factory Droid (terminal and conversation views with credit and token usage) and Amp (conversation view with remaining credit and session billing in the Info panel) as supported AI agents.
- 🧭 Upgraded orchestration workflows with centralized coordinator routing, delegated permission prompts surfacing to the coordinator, an Orchestration Details modal, and up to 12 concurrent execution slots.
- 💬 Enhanced conversation view with an optional Markdown composer, inline and block LaTeX math formula rendering with copyable source, and one-click viewing of plan proposals in a dedicated tab.
- 🎬 Added built-in video, audio, and PDF viewing directly in document tabs (including via `vopen`) with smooth seeking and a desktop Open with default app fallback.
- 🔀 Added a sidebar Git submenu for projects, groups, and sessions—covering branch switching and creation, Fetch/Pull/Push, merging, and worktrees—and streamlined the New Agent Session dialog with collapsible Advanced options.
- 🗂️ You can now convert top-level collection groups into sub-collections, bind groups to a project directory so sessions inherit its workspace and Knowledge Base, keep collections focused as containers while preserving existing sessions, and access the same sort options from the sidebar filter and footer menus.
- ⚡ Upgraded ZCode with instant first-message display, official MCP and inline sign-in support, workspace hook review approvals, full-text history search, history images and subagent expansion, one-click updates, and Plan/Execute orchestration.
- 🔑 Added 12-character one-time authorization codes in the Account panel to link desktop apps, `vela-server link`, and mobile devices without re-entering credentials, alongside Mobile App v0.1.3.
- ✨ Enabled inline `/skill` autocomplete anywhere inside conversation prompts across all chat agents, added `vapp session create` for creating and chaining sessions directly, and added Antigravity support to the archived-session Knowledge Organizer.
- 🍎 Bundled macOS Hardened Runtime entitlements and system privacy descriptions so terminal subprocesses request permissions smoothly, exposed native directory picker options to plugins, and refined CJK heading typography and dark composer contrast.
- 🪟 Windows: fixed opening files and `vopen` paths with a leading slash before drive letters, and fixed `vela --help` and `--version` printing output reliably in Command Prompt and GUI consoles.
- 🛠️ Preserved open terminal tabs when launching another session, skipped non-message Claude data-flow records during history indexing, and fixed Smart Rename cleanly extracting titles from nested responses.

## v0.3.9 — 2026-12-04

- 🚀 Added a 4-step Setup Wizard for new workspaces to pick themes and accents, adjust fonts and sizes, auto-discover and batch-import projects and sessions from existing AI agents, and launch right into work (reopen anytime in Settings ▸ General), with dark mode as the new default theme.
- 🔀 Added one-click AI Create PR/MR in the Git panel—staging, drafting commit messages and PR details from repository templates, pushing, and opening pull requests with optional confirmation—with Antigravity joining Claude and Codex for drafting, while Git helper actions now open in dedicated sibling sessions.
- 📁 You can now attach and remove multiple extra root folders in the Files panel for projects and standalone sessions, toggle hidden files directly from the sidebar project file tree, and let file-tree plugins choose single-click or double-click file opening.
- 📑 Added a searchable open-tabs dropdown menu on the right side of the tab bar with keyboard navigation and inline close, unified `Cmd+W` pane and tab closing across desktop shells, and preserved Markdown document scroll positions when switching tabs.
- 🎨 Unified typography scaling across the entire interface and refined default proportions across menus, checkboxes, sidebars, and panels, kept Compact/Regular/Comfy density independent from font sizes alongside status-bar zoom, and centered spawn and orchestration dialogs.
- 🗂️ Added sidebar options to place new sessions at the top and limit visible sessions per project while keeping worktree groups intact, moved Sort by activity to the sidebar footer for one-click toggling, and made dragging a parent session carry all of its child sessions along.
- 🖼️ Sped up copying and pasting screenshots and images into terminals, conversations, and saved Markdown documents on desktop, and added pending attachment placeholders in the conversation input to prevent sending before images finish attaching.
- 🔎 In-session and global search now reflect newly completed turns right away (including Antigravity), prioritize recently active sessions, and highlight and scroll directly to matches inside Markdown table cells.
- ⚡ Added live connection, sync, and history indexing progress indicators in conversations with cleaner error messages, and kept New Session controls mounted and stable without flicker when switching between Project, Task, and Chat.
- ⌨️ Added independent left and right macOS Option key settings in Settings ▸ Terminal, fixed Cyrillic font spacing and IME `Enter`/`Escape` composition handling in search bars and dialogs, and prevented Linux Electron fcitx4 candidate digits from leaking into terminals.
- 🪟 Windows: Claude Code sessions now automatically locate bundled Git Bash without requiring a separate Git for Windows install, CLI discovery covers Scoop, WinGet, Cargo, and Node paths, and Settings ▸ Terminal offers one-click Full Git Bash download.
- 🛡️ Fixed Antigravity sessions getting stuck in Working after background tasks and kept Smart Rename resilient to retired models, isolated per-session engine restarts with accurate Kill Process state, opted macOS builds out of App Nap, and improved responsiveness under heavy multi-session load.
- ✨ Removed the duplicate cursor in the visual Markdown editor, hid Codex memory citation blocks in conversations and archived transcripts, moved archived session titles back to the Knowledge breadcrumb bar, stopped Code Graph from selecting folders that left a project, and auto-dismissed floating popovers on tab switches.

## v0.3.8 — 2026-11-29

- 🎨 Refreshed the desktop interface with a cleaner component system, an integrated title bar with a centered search bar, independent light and dark accent colors in Settings ▸ Appearance, and improved contrast across light and dark themes.
- 🔎 Upgraded global search (`Cmd/Ctrl+Shift+F`) into a unified Spotlight command overlay that works even when the sidebar is collapsed, adding instant session switching, project/collection and agent filters, pending and recent highlights, recent knowledge browsing, and live side-by-side preview.
- 📦 Added built-in managed installation for 10 AI agents with checksum verification, automatic private Node runtime setup, disk and version checks, in-place install progress from empty conversations, and a unified Settings ▸ Agents catalog overview.
- 💬 Expanded conversation view with Cline integration, structured tool cards, context usage rings, and interactive prompts for Pi and OMP, cross-agent local `SKILL.md` discovery, one-click message quoting, Grok background task and subagent tracking, Cursor fast-mode and parameterized model support, and native Kimi permission syncing.
- 📱 Added a Mobile App workspace in the activity bar with live preview, download QR code, and pairing guides, alongside a major mobile update bringing direct notification deep-linking, native back navigation, a session action sheet, quick switcher, fullscreen file viewer, archived session management, pull-to-refresh, and native haptics.
- 🧩 Expanded the external plugin system (with File Manager and Rebased Git Workbench now running as modular plugins), made Settings ▸ Plugins always visible, added a lazy-loaded project file tree sidebar mode for plugins, and enabled drag-and-drop activity bar reordering with custom dividers.
- 🗂️ Collections can now bind an optional working directory that nested collections, new sessions, spawned sessions, orchestrations, and worktrees inherit automatically.
- 📑 Added optional Sort by activity ordering in the sidebar, smooth horizontal tab bar scrolling with mouse-wheel support and a floating thumb indicator, and Pending count badges on the Terminals activity bar icon.
- 🔌 SSH remote port detection now supports macOS and Windows hosts in addition to Linux, and the Ports panel lets you pick detected ports from a searchable dropdown for one-click forwarding.
- 📂 Added Open with default app to file links and the Files panel on desktop, showed concrete default and auto-resolved values for fonts, sizes, language, and shell in Settings, and refined interface zoom stepping to 5% increments.
- 🧭 Added `vapp session orchestrate` so agents can bind existing conversations into orchestration workflows, and refined workflow notifications so direct user messages in child sessions trigger Pending while routine handoffs stay quiet.
- ⚡ Improved conversation history paging so long collapsed turns stay intact and short viewports auto-fill smoothly, preserved arrow-key navigation in wrapped drafts, scaled New Session and right-panel typography with interface size, and kept Artifact dock controls accessible on narrow panels.
- 🛡️ Fixed Antigravity startup prompt races and auth-failure stalls, added macOS 12 compatibility safeguards, and made split panes fall back to your configured default shell when no explicit shell is set.

## v0.3.7 — 2026-11-26

- 🧩 You can now bind existing conversation sessions into an orchestration workflow as command and execution sessions—or append execution sessions to an active workflow—with optional sidebar tree grouping and unified Orchestration wording.
- 🪐 Antigravity now works as a first-class agent for command, execution, and review roles in orchestration workflows, handling background-task pauses without false stalls.
- 🏷️ You can now batch-rename multiple selected agent sessions or all sessions in a group with AI at once, with item selection, live progress, cancellation, and one-click retry for failed items.
- 🛑 Selecting multiple sessions in the sidebar now offers Kill Processes in the context menu to stop all selected running sessions at once, automatically skipping stopped or browser sessions and letting you retry any failed items.
- 🔔 Sidebar filter counts now match only the active view (Projects, Terminals, Tasks, or Chat), and the activity bar now shows Pending count badges on each section icon.
- 🧭 Orchestration workflows now distinguish Waiting for parent session and Waiting for child sessions states without triggering noisy Pending alerts or push notifications for routine handoffs, while permission prompts still notify as usual.
- 📋 Pasting non-image files or folders copied from Finder or File Explorer into terminals, conversations, or the source editor now inserts their paths instead of pasting file icons as images, while screenshots and image files still attach normally.
- 🤖 `vapp session list` now marks running sessions, and `vapp session kill` lets agents stop a running session's process while keeping its conversation history and files intact.
- ⚡ Antigravity conversations now start concurrently without blocking one another, keep existing conversation history intact on transient reopen errors, and preserve all messages even when conversation steps reset.
- 📚 `vkb` now works from temporary terminals and across imported project directories, connects locally without proxy interference, and reports clear error messages.
- 📁 On macOS, terminals in folders with non-ASCII names now open split panes and the Files panel in the right directory, and the Files panel automatically falls back to the project root when a session's folder is deleted.
- 🛡️ Improved desktop stability on Windows and macOS, preventing crashes during heavy multi-session activity and macOS Dock or built-in browser interactions.
- ⌨️ Pressing arrow keys in text fields, tab renames, and screenshot text annotations on macOS no longer inserts stray control characters.
- ⚠️ In the Electron app, a dismissible notice banner now alerts you after an unexpected background service restart so you know earlier running sessions were stopped.

## v0.3.6 — 2026-11-24

- 📝 File diff views now support inline review comments on selected lines, with a review summary bar to edit, copy, or send all comments directly to an active agent session.
- 🔀 Branch comparison in the Git panel now lets you create pull or merge requests (including drafts) on GitHub, GitLab, and Gitea with prefilled details, view PR status and CI checks, and clean up the worktree and branch after merge.
- 🔌 SSH remote windows now include a Ports tab in the right panel and a forwarded-port counter in the status bar, detecting listening ports on Linux hosts and letting you forward ports, open them in your browser, or stop them directly.
- 🎨 Settings ▸ Appearance now lets you choose separate named themes for dark mode (Tokyo Night, Dracula, Nord, Gruvbox Dark, Adventure Time, and Campbell PowerShell) and light mode (One Half Light and Solarized Light) alongside Classic, keeping your selection when switching between dark and light.
- ⌨️ The sidebar session tree now supports full keyboard navigation with arrow keys, `Home`/`End`, `Enter`, and `Escape` to return focus to the active terminal or conversation input, along with a configurable Focus sidebar shortcut (`Cmd+Shift+E` on macOS, `Ctrl+Alt+S` on Windows and Linux).
- 🔎 Searching in the sidebar while a status filter is active now lists matching projects excluded by the filter in a separate Other projects section below the filtered results.
- ⚡ Antigravity conversations now reopen faster and send messages immediately without stalling on cold starts or background checks.
- 🪐 Antigravity conversations now start cleanly even when no default model is selected, recover automatically from silent stalls, network hiccups, and corrupted session state, keep interactive choice prompts usable under Bypass permissions, and automatically resume after quota resets.
- 🔑 ZCode sessions now automatically pick up newly released cloud models and support ZCode 4.0 encrypted credentials, including system keychain sign-ins.
- 🤖 New Grok conversations now start cleanly without falsely warning that an earlier conversation could not be reopened, and Grok, Copilot, Cursor, Kimi, and Antigravity conversations whose earlier conversation can no longer be reopened recover cleanly into a fresh conversation instead of stopping.
- 🪟 On macOS, the window title bar now matches your selected dark or light theme even when it differs from the system appearance, and switches back cleanly when returning to System mode.
- 💬 Dismissing the conversation view hint is now remembered across restarts and across desktop, Electron, and browser windows without briefly reappearing on startup.
- 🧩 Switching away from or closing a plugin view in the desktop app now works normally without snapping back, and plugin rendering errors stay contained with a Retry option.
- 🔧 Switching between regular tabs and views without a right panel, such as the Knowledge Base, no longer crashes the interface.

## v0.3.5 — 2026-11-23

- 🔎 Global session search now lets you filter results by a specific project or collection, including nested collections and projects.
- 🪐 Opening multiple Antigravity conversations at once no longer triggers credential conflicts or duplicate sign-in prompts, and idle sessions automatically renew expired credentials instead of failing mid-turn.
- 🔄 Antigravity conversations now automatically recover from cold-start model errors and transient upstream errors without interrupting the turn or losing completed tool results.
- 🤖 `vapp` now accepts `--yes` (`-y` / `--no-confirm`) to run actions directly without a confirmation card, and knowledge base changes made through `vapp` refresh the knowledge base view automatically.
- 💬 `vtell` can now send messages to any conversation-view agent session—including Antigravity, ZCode, DeepSeek, Copilot, Cursor, Kimi and Grok—with Antigravity also supporting `--steer` interjections.
- ✉️ Sending a message while viewing earlier conversation history or after a missed live update no longer leaves the message stuck on Sent.

## v0.3.4 — 2026-11-22

- 🪐 Antigravity conversations now ship with a built-in model list including Gemini 4 Neon and Orchestrator (Neon), refresh available models in the background when opened, and seamlessly switch long-running sessions to newly released models.
- 🔑 Antigravity conversations now let you sign in with Google and sign out directly from the conversation view.
- 🛡️ Antigravity conversations now keep Bypass permissions reliably on startup, wait for the model list on cold starts instead of failing on the first message, and no longer freeze the app when opening a session.
- 📁 The Files panel now supports multi-select, batch delete, and cutting, copying and pasting files with Finder and File Explorer, including conflict resolution.
- 🔎 Filtering in the Files panel now searches recursively across collapsed folders and expands matching paths automatically.
- 🖼️ Oversized images pasted or dropped into conversations are now automatically resized and compressed instead of rejected, with a 1, 2 or 4 MB limit option in Settings.
- 🔔 Main and remote windows now show their own pending count in the window title, and the Dock or taskbar badge shows the total across all open windows.
- 🔍 SSH, WSL and paired URL remote windows now include the interface zoom control in the status bar.
- 🧱 SSH host-key probing and trust now honor aliases, hostnames and custom ports in `~/.ssh/config`.
- 🪟 On macOS, clicking the Dock icon while only remote windows are open raises them instead of opening a new main window, and the Dock context menu adds New Window.
- 💬 Conversation errors now strip raw terminal escape codes, show a clear message when another Codex process is holding the same conversation, and no longer duplicate startup errors.
- 🔧 Cancelling a project drag in the sidebar clears the drop indicator immediately, and conversation-view sessions no longer receive conflicting status updates from terminal hooks.

## v0.3.3 — 2026-11-17

- 🌐 Remote access can now listen on all networks, a single IPv4 address such as a Tailscale address, or this computer only for use behind a tunnel or reverse proxy; `vela-server --serve` takes the same choice with `--bind`.
- 🔒 The access password for `vela-server --serve` is no longer inherited by terminals, agents and other child processes, and `--password-file` reads it from a file only its owner can read.
- 🪐 New Antigravity sessions open in the conversation view, while sessions created before the update keep the view they had.
- 🧭 Right-click a section on the activity bar to make it the default view; without one, the sidebar now opens on Projects instead of the section you last viewed.
- 🤖 Grok conversations offer every model the account can use and each model's own reasoning levels, with `none` shown below the ladder.
- 💬 Grok's plan approvals, questions and MCP forms now appear as the usual cards and can be answered, and a conversation Grok can no longer reopen starts a fresh one instead of blocking every message.
- 🏷️ Grok sessions follow the title Grok gives their conversation, and long conversations or ones filed under a deleted project start normally again.
- 🧱 SSH connections on Windows now honor `~/.ssh/config` for host aliases, ports, users, identity files and preferred authentication.
- 🗂️ Projects can be reordered by dragging one project row onto the upper or lower half of another.
- ⚙️ Settings reopens on the section you last viewed.
- 💡 Behavior settings that are hard to infer from their labels now explain themselves through an info icon.
- 📁 Files gains Collapse All to close every open folder below the root at once.
- ⌨️ `Cmd/Ctrl+Tab` and `Cmd/Ctrl+Shift+Tab` move to the next and previous tab and wrap around.
- ⌨️ Typing `/` in the terminal no longer sends it twice.
- ⌨️ Terminal input after moving the cursor and then using an IME is no longer corrupted.
- 🖥️ A mirrored window that missed a size change now matches the terminal's size instead of drawing a garbled prompt.
- 🧩 Chips switched off in the Composer toolbar settings no longer appear behind More.

## v0.3.2 — 2026-11-16

- 🤖 OpenCode v2 sessions can use AI rename and translation again, and a failed AI rename now reports the failure instead of saying the agent is unavailable.
- 🪐 In Antigravity conversations, Load earlier messages now keeps working after an agent wakes up, instead of doing nothing.

## v0.3.1 — 2026-11-16

- 🪐 Antigravity conversation view now supports model and reasoning effort switching, subagent and background task tracking, interactive `ask_question` prompts, five-level permissions, AI rename, and turn stats, output speed, and quota usage in the Info panel.
- 🐋 DeepSeek sessions now support background tasks, model-level image input, context usage, AI rename, API URL and key configuration next to the input box, and read-only viewing of earlier `dsh` history.
- 🤖 Agents can now propose VelaTerm app actions with `vapp` (including organizing sidebar trees with `$name` references), with each action or batch shown as a confirmation card in conversation view.
- 📁 Tasks and Chats in the left sidebar support creating groups, adding items from the empty-area context menu, and dragging items out to the top level.
- 📦 Windows releases now include portable zip packages for both full and minimal builds, and portable copies update from the download page.
- 🇨🇳 Settings can switch the update and download server to the China mainland mirror `velaterm.cn`.
- 🔍 Status bar adds interface zoom controls with direct percentage input, and Settings lets you pick separate searchable fonts for the interface and conversations.
- 📎 Files dragged from Finder or File Explorer can now be dropped directly into terminals, conversations, and the project file tree.
- 🍴 ZCode sessions support forking from the latest reply without modifying the workspace, reverting from the latest message, and AI rename, while Pi and OMP sessions support slash-command completion.
- 📋 Conversation messages have Copy full message in their context menu, the input box has a native Cut/Copy/Paste/Select All context menu with shortcut labels, and in-conversation search scans full transcripts first.
- 📊 The Info panel Usage section displays quota bars grouped by reset window with a 20-tick scale and separate reset times, and collapses non-Gemini Antigravity quotas by default.
- 🏷️ Sessions have Set Status (Viewed / Pending) in their context menu, newly created sessions stay visible under status filters, and `vspawn --title` sets custom titles for spawned and planning sessions.
- 🪟 `vartifact` docks files even when opened from background tabs, the background tab limit dropdown goes up to 512, and public share viewers can expand or collapse the left tree locally.
- ⌨️ Confirming an IME composition with Enter on macOS no longer submits answers or searches prematurely, remote terminal input hides Zsh inline history suggestions, and synchronized terminal updates no longer flash the viewport.
- 🔔 Clicking a remote window notification on macOS raises that window directly without flashing the main window first, and reopening the app restores the main window even when only remote windows are open.
- 🔧 Switching projects clears the file tree filter, permission selectors save defaults immediately with Set as default, AI rename works on very long sessions, and the first message in a new session no longer flashes before the session starts.

## v0.3.0 — 2026-11-08

- 🔏 macOS builds are now signed with the Vlinx Software, Inc. certificate instead of the previous one, so after updating you may need to grant some macOS permissions again, and items saved in the keychain, such as remote connection passwords, need your approval once more: enter your login password when asked and choose Always Allow.
- 🗂️ Sessions now come in three types, Task, Project and Chat, chosen at the top of the New Session page, and the left sidebar is organized into fixed Projects, Terminals, Tasks and Chats collections, with Terminals listing every running terminal and the agents detected in them.
- 🧭 A new activity bar along the left edge switches between Projects, Terminals, Tasks, Chats, Archived Sessions and Knowledge Base, and holds Settings, Account, Feedback, Share and Game Center at the bottom.
- 📦 Collections can be archived as a whole with Archive Collection in their context menu, and restoring any of their sessions brings the collection back.
- 🆕 The New Session page picks the project, agent, model, reasoning effort and permissions in a settings card above the input box, and the project list can create, import or clone a project without leaving the page.
- 🩺 Opening a conversation checks whether its agent is installed and signed in: if not, an install prompt or a sign-in panel appears and Send stays disabled until the agent is ready.
- 🔧 An agent counts as installed only when it actually runs, so a half-finished install or a broken upgrade shows the install guide, one-click installs finish only once the agent starts, and an update that leaves the agent unable to start is reported as incomplete.
- 🪟 The new `vartifact <file|URL>` command opens a file in a panel beside the conversation, with live preview for HTML and editable views for Markdown, images and code that ⌘S saves, while `vopen` now always opens a tab.
- 💤 Dimmed inline suggestions in the terminal are now off by default, so completion is back to Tab only, and this update switches an existing Inline + Tab setting to Tab only once; you can turn suggestions back on in Settings.
- ⌨️ In Inline + Tab completion mode, a new Tab key setting lets Tab accept the dimmed suggestion, with a second Tab undoing it and listing the matches, and the terminal title bar shows which keys are available while a suggestion is visible.
- 🎨 Editing a Zsh command line no longer turns already typed text gray, and the completion mode description in Settings matches the selected mode.
- 📡 Tab completion over remote connections responds in a single round trip.
- 💬 ZCode sessions support interjecting with Option/Alt+Enter, so the message joins the running turn after its next tool call.
- 🔑 ZCode 3.15 and later can sign in with OAuth, and a purchased GLM Coding Plan is no longer reported as missing or used up.
- 📥 Sessions from Pi, OMP, ZCode and DeepSeek Harness can be imported, and the Import Sessions dialog can filter by agent.
- 🔤 The interface uses Inter throughout, while code, tool output, paths and terminals stay in JetBrains Mono, and the interface font setting has been removed.
- 📚 The knowledge base reads entries in a centered column, lists archived sessions as a tree of projects, groups and parent sessions with a by-date view, and lets the local knowledge base switch between cards and a list.
- 🔔 On macOS and Windows, clicking a notification brings its own window to the front, so a notification from a remote window no longer raises the main window over it.
- 📋 On macOS, pasting no longer freezes the app when the clipboard's source app stops responding: VelaTerm gives up after 5 seconds and tells you.
- 📝 Select All from the macOS menu or the context menu in the source editor selects the whole file, so copying no longer drops lines that were off screen.
- 📏 The input box no longer grows and then shrinks again after you send a message.
- 📂 Terminals, Tasks and Chats show their contents expanded, regardless of what is folded in Projects.
- 🔄 New sessions no longer fail to synchronize with `cursor_expired` after you have opened a subtask's conversation.
- 🧯 Reconnecting after a long disconnection with a large backlog no longer leaves the conversation stuck with Send disabled.
- 🪞 Remote connections to Windows hosts with a Cygwin or Git Bash shell use the VelaTerm desktop app already running there, so sending a message no longer fails while that app is running the session.
- ⚡ Indexing long Codex conversations takes about half as much CPU time.
- 🔗 Links to Claude artifacts open in your default browser.
- 🗄️ The Archived Sessions button has moved from the tab bar to the activity bar.

## v0.2.15 — 2026-11-03

- 🆕 A New Session tab lets you pick the project, agent, model, reasoning effort, permissions, view and an isolated worktree around a centered input box, then starts the session with your first task; open it from New Session… in the new-session menus, the star button in the tab bar, or the empty center pane.
- 🐋 DeepSeek Harness (`dsh`) joins as a conversation-view agent, with tool cards, reasoning, permission prompts, model and effort switching, context usage, and history that resumes after reopening.
- 🧩 Copilot, Cursor, Kimi and Grok can now run in conversation view.
- 🤖 Zhipu ZCode joins as a conversation-view agent: it uses the ZCode desktop app's built-in agent when that app is installed, and you can sign in with Z.ai or Zhipu BigModel, or switch between them, without leaving the conversation.
- 📊 ZCode sessions show this turn's tokens, cache hit rate and generation speed, context usage, and GLM Coding Plan 5-hour and weekly usage in the Info panel.
- 📦 ZCode (on macOS and Windows) and DeepSeek Harness can be installed from the conversation with Install now, and the message that failed is sent again once installation finishes.
- ⬆️ Clicking Update on an agent's version badge opens a dialog that runs the agent's own update command with live output, and offers Restart agent so the conversation continues on the new version.
- 🔌 Remote connections with many busy terminals no longer disconnect over and over after reconnecting.
- 🔄 After a remote server restarts, sessions no longer stay stuck synchronizing while their terminals start.
- 🔁 When a conversation fails to synchronize, it retries automatically, and the area below the input box shows the status with a Retry button.
- 🐢 SSH connections to a heavily loaded remote host no longer time out while waiting for the server to respond.
- 🔗 Reconnect now in a remote window rebuilds the SSH tunnel immediately instead of waiting for the next automatic retry.
- 🪟 On macOS and Windows, closing the main window asks for confirmation and leaves remote windows open; on macOS the app stays in the Dock, and reopening the main window restores your saved workspace.
- 🧾 Changed files in the This turn list and the Git panel open their diffs in a tab instead of a dialog.
- ⌨️ Terminal command suggestions no longer pop up while you type: Zsh shows the latest matching command from history as gray inline text that → or End accepts, and the list appears only when you press Tab; choose Inline + Tab, Tab only or Off in Settings.
- 💬 In Artifact previews, you can click page elements to leave comments for the session, and options marked on the page are listed above the preview so you can jump between them and choose one.
- 🔍 Find in a conversation uses full-text search, matching all of your words in any order, and shows No results instead of Loading conversation… when nothing matches.
- 🧰 Bundled skills such as vspawn and vrefer now install to the shared `~/.agents/skills` folder, so Pi, ZCode and DeepSeek Harness can use them, and Codex no longer lists each skill twice.
- 📋 `/code-review` results in conversation view appear as a list of findings with clickable file locations.
- 🌐 When reply translation is off for a session, question cards offer a Translation button that translates just that card.
- ✂️ Questions and options on question cards can be selected and copied.
- 🌳 The session tree places groups and parent sessions that belong to a worktree, including sessions started directly in a worktree folder, under that worktree's row.
- 🌲 Nested groups use the worktree of their nearest parent group that has one, for new sessions, Git actions and merges.
- 🔎 Renaming an item while the session tree is filtered no longer makes it disappear from the results.
- ⏳ When OpenCode reaches a usage limit, a single error line names the limit, and the conversation continues automatically after the reset when OpenCode reports the reset time.
- 📸 The screenshot overlay appears faster after you press the shortcut.
- 🚀 Windows show an outline of the layout as soon as they open and load less than half as much code at startup.
- ⚡ `vspawn --yes` creates the child session directly, without showing the launch card.
- 🛡️ Code audits use Codex Security 0.8.2 and can run with DeepSeek, and the audit and Add to Knowledge Base forms use the same agent, model and effort fields as new sessions, accepting models that are not in the list.
- 🌗 On macOS, when the theme follows the system, the title bar turns dark together with the rest of the window.
- 📥 One-click installs report completion only after the install command has finished, and an incomplete Zoo Code installation is treated as not installed instead of crashing at startup.
- 🖥️ Switching a session to terminal view no longer fails with The initial task was already claimed.
- 🧟 Sessions no longer report The previous agent is still running after the old agent's process ID has been reused by another program.
- 🧯 After the browser reconnects, conversations no longer keep a TransportError line from the disconnection.
- 🪞 With mirroring on, opening and closing tabs no longer turns conversation sessions into Restored from your saved workspace placeholders.
- 📜 Claude conversations that contain a discarded reply load their history normally again.
- 🧠 Built-in Claude models that are missing from the website's model catalog still appear in new-session and launch forms.

## v0.2.14 — 2026-10-23

- 🔌 Remote connections no longer drop and reconnect every second while several long conversations are open, so those conversations open normally again.
- ⏹️ SSH and WSL connections show a Stop button while connecting, so you can stop at any stage, including while the server is being prepared; Cancel in the password dialog also stops a connection in progress.
- 🌿 The session tree and branch labels no longer pile up Git processes in large repositories, and background Git reads stop after 30 seconds instead of hanging.
- 🧩 The Git panel refreshes much faster in repositories with submodules: edits inside a submodule no longer list it in the parent repository, while a submodule that points to a new commit is still listed.
- 📁 Groups can be dragged into other projects, taking their nested groups and sessions along, and those sessions then start in the new project's folder.
- ⏳ Opening a long conversation shows a small Loading conversation… indicator instead of History is still being indexed.
- 🖱️ The session context menu shows Kill Process whenever the session's process is running, including processes started from another client, and hides it once the process has exited.

## v0.2.13 — 2026-10-22

- 📱 On phones, agents running in terminal view open straight to the terminal, with a floating input box for writing or dictating whole messages; small Transcript and Terminal buttons in the header switch between the two, and the transcript no longer suggests switching to conversation view.
- 🔑 On shared connections, the host's owner can open and type in the terminals of agents running in terminal view, and the session list also shows agents without a conversation view, such as Kiro; invited accounts still see a read-only transcript.
- 🌐 Manually translating a reply in an idle session shows the translation instead of Translation is unavailable.
- 📜 While you scroll up in a long conversation, new replies are no longer held back behind Load newer messages, and scrolling down from earlier history loads newer messages automatically.
- 🧭 The phone view no longer offers Switch to desktop, and phones that switched earlier return to the phone view automatically.
- 🧹 `vrun` run records are deleted automatically 24 hours after the task ends.

## v0.2.12 — 2026-10-20

- 🛑 Stopping a Claude turn in conversation view takes effect immediately, and your next message is sent right away, even when the computer is under heavy load.
- 🪟 Menu shortcuts such as Cmd+D and notification clicks act only in the window they belong to, so remote windows no longer split along with the main window.
- 🔎 Global search returns results while indexing is still in progress and shows how many sessions are still being indexed.
- ⚡ Global search indexes Claude, Codex, Pi and OMP conversations directly from their files, which is much faster and no longer fills the conversation history cache, and opening a result jumps to the exact message.
- 🧠 Conversation history is read straight from the agents' original records instead of a separate on-disk copy, so the `chat-index` and `chat-spool` folders are removed at startup to free disk space.
- 📱 On phones, sessions running in terminal view suggest switching to conversation view; after you confirm, the desktop app switches the session too.
- 👀 Shared connections list sessions running in terminal view as read-only, and only the host's owner can switch them to conversation view.
- 🌐 Translation settings add Enable translation by default, which sets the initial translation state for sessions without a saved choice.
- 🌳 The session tree groups sessions that use the same worktree under a single worktree row.
- 📄 Short replies in conversation view, including messages with images, no longer show a Read complete content link.
- 🔕 The button that clears all notification badges moves to the left end of the session tree's bottom bar.
- 🤖 The new session and resume session dialogs show agent icons in the agent type list, and the permission list opens upward when there isn't enough space below.
- 🩹 Conversation view no longer reports history as containing malformed records while storage is busy, and continues loading shortly afterward.
- 📝 In the Markdown editor, Backspace and Shift-Tab remove the numbering from an empty list item or from an unnumbered paragraph inside a list.
- 🔵 The Tasks chip in conversation view turns cyan, the color the session tree uses for background work, while background tasks are still running, and running tasks in the Tasks list are shown in cyan with a Running label.
- 🗑️ Deleting a session no longer offers to remove git worktrees; use Delete worktree… to remove one.
- 🔁 Translation status updates when it changes instead of every 10 seconds, and translation settings check installed agents again each time they open.
- 💤 The Info panel pauses process resource sampling while the window is hidden.
- ⏱️ The working indicator and turn timer in conversation view no longer go missing or linger when a turn starts or ends while you switch sessions.
- 🔗 `vrefer` numbers messages the same way as `vsearch`, and `vrefer` and global search include the parent conversation's history for forked Codex sessions.

## v0.2.11 — 2026-10-18

- 🧪 Experimental HTML previews open beside conversations or in tabs, refresh as files change, and offer source, console and version controls; native and cross-platform acceptance testing is pending.
- 📜 Large conversations load older messages in pages and expand long content on demand, while Claude and Codex live conversations avoid duplicate messages and tools.
- 🔎 Global search refreshes changed conversations faster, resumes indexing after interruptions, and skips unreadable conversations while their files remain unchanged.
- 📊 The Info panel's files changed count opens a list of this turn's edited files with available added and removed line counts.
- 🗂️ Archived conversations follow their original projects, groups and parent sessions in compact rows, with collapsible projects and Expand all / Collapse all controls.
- 🧩 Codex account plugin skills appear in completion suggestions, and completion menus support arrow-key selection.
- ⌨️ Windows and Linux: Ctrl+Shift+C copies selected terminal text, with a configurable shortcut in Settings ▸ Shortcuts.
- 🧹 Claude terminal sessions no longer reopen the cleared conversation after `/clear` or when switching to conversation view.
- 📏 The Info panel shows the model's context limit for OpenCode conversations.
- 🌐 Translation adds key-free Bing Translator, compact language settings, and translation before resending edited Claude and Codex messages.
- 🔤 Existing translations remain visible after changing the translation engine or model and can be translated again.
- ⏱️ `vrun` reports progress every 180 seconds with exit code 75, supports continued waiting with `--wait`, and protects running tasks from reuse of the same label.
- 🧵 Claude replies triggered by completed background tasks have their own task summary and conversation boundary, including in history.
- ⚠️ Switching between terminal and conversation views asks for confirmation while background tasks are running.
- 🏠 Sessions with no working directory or a missing directory start in your home directory in both views.
- 🪟 Windows: opening VelaTerm or the connection panel no longer prompts to install WSL when no distributions are registered.
- 🔐 Failed remote logins count toward the retry limit even when the connection closes during password verification.
- 🏷️ Agent version badges show an explicit `Update: vX` link when a newer CLI version is available.
- 🔵 Background task indicators stay steadily cyan, and pane headers leave status dots to tabs and the sidebar.
- ✍️ Conversation input borders are clearer, with an outer focus outline, and dark-theme Info panel values match their labels' brightness.
- 🌿 Clone project buttons use a branch icon with a project marker.

## v0.2.10 — 2026-10-13

- 🧩 OpenCode v2 is supported alongside v1, and the model list loads correctly with OpenCode v2.0.26.
- 🏷️ The session header shows the agent CLI's version; when a newer release is available, the version links to the official upgrade instructions.
- 🗂️ The Git panel shows up to 1,000 changed files and offers to add large folders such as `node_modules` to `.gitignore`.
- 🔤 The Git panel displays non-ASCII file names correctly, stages, unstages, and discards exactly the files you choose, and lists conflicts in their own group.
- 📜 Git history keeps its loaded range, expanded items, and scroll position when it refreshes.
- 🌿 The branch shown in the right panel, status bar, terminal title, and sidebar updates as soon as you switch branches, without restarting.
- 📁 The Files tree refreshes open folders automatically and marks folders that contain Git changes.
- 🧹 Windows: self-updates no longer leave installers in the Temp folder, and leftovers from earlier updates are removed.
- 🪝 Windows: Codex, Crush, Kiro, Cursor, Kimi, Antigravity, Copilot, and Grok report session status directly to VelaTerm without PowerShell scripts.
- 🖱️ Windows: full-screen terminal programs such as vim receive mouse clicks and scrolling; the mouse wheel no longer turns into arrow keys.
- 🕘 zsh terminals read and write your own `~/.zsh_history` again, so `history` and the Up arrow show commands from other terminals too.
- 🖥️ New Claude and Codex sessions open in conversation view; other agents open in the terminal by default.
- 🚀 `vspawn` accepts `--pi` and `--agent <name>`, so it can start any agent that accepts tasks.
- ⏱️ If the model list hasn't loaded after 30 seconds, it shows an error with Retry.
- 🗑️ Saved presets can be deleted in Settings ▸ Agents.
- ⌨️ The screenshot button's tooltip shows its current shortcut, and its icon is easier to tell apart from Share.
- 🧭 The right panel switches back from Knowledge to Info and other tabs again.
- ✍️ macOS: typing `/` in the terminal with an input method no longer enters it twice.

## v0.2.9 — 2026-10-07

- ✨ Rename with AI remembers your selected model and reasoning effort for each agent.
- ⛔ AI title generation can be cancelled with Cancel, Esc, or a click outside the dialog, and you can try again afterwards.
- 🧭 New Plan/Execute workflows have independent Review turned off by default; enable it in the launch dialog or with `--review` when needed.
- 🤖 The Chat model selector shows loading, error, and empty states with Retry, and Codex model choices reflect the current session's account and configuration.
- 📊 The Info panel shows an estimate of average output speed, including reported reasoning tokens, and displays a dash when the estimate is unavailable.
- 🩺 Advanced settings offer optional input latency diagnostics with an adjustable threshold, without recording the text you type.
- ✂️ The experimental screenshot tool has a title bar button on supported Tauri desktop platforms, even when its keyboard shortcut is disabled.
- 🌬️ Cyan background-task indicators use a consistent breathing animation in the session tree, status filters, and status bar.
- 📁 Groups created while a status filter is active remain visible until you refresh the status or change the filter, provided they match any name search.
- 🎨 Background command logs display colors and text styles with the final progress line, and the run strip leaves the pane's focus indicator visible.

## v0.2.8 — 2026-10-06

- 🪟 Windows: returning to the window leaves keyboard focus where it is when it is already inside the page.

- 🛡️ Windows: Huorong antivirus no longer flags VelaTerm and vela-server as `Trojan/MSIL.ShellLoader.q`. This was a false positive: to run shell commands from the conversation view, VelaTerm created each process in a suspended state and then resumed it, a sequence of calls that malware also uses to inject code. Processes are now started normally, and the code that triggered the detection has been removed.

- 🔕 Windows: new sessions and model list refreshes no longer run PowerShell in the background, and Cursor session status is now detected from terminal output, which can be less precise.

- ⛔ Windows: input starting with `!` in the conversation view is no longer run as a shell command; a notice appears and the input is kept, while earlier commands in the history still display.

- 🔐 SSH connections to Windows hosts running the built-in OpenSSH server no longer start PowerShell with `-EncodedCommand`.

- 🚀 TUI agent sessions start correctly when PATH is long, without a truncated launch command in the terminal.

- ⬇️ TUI agent sessions scroll to the bottom when a turn ends or the agent asks for approval, unless you are reading earlier output.

- 💾 The experimental conversation recovery from v0.2.7 is removed: Chat no longer shows duplicate Saved submission messages or interruption notices, and unsent queued messages are not kept after a restart.

- 🔁 Plan-and-execute workflows add an optional independent Review role, on by default for new workflows, with its own agent, model and reasoning effort; `vspawn --plan-execute` accepts `--review`, `--no-review`, `--review-agent`, `--review-model` and `--review-effort`.

- 🏷️ Rename with AI… asks for confirmation first and lets you choose the agent, model and reasoning effort for that rename, with the dialog shown centered while options load.

- 🔍 Sessions, groups and projects can be dragged while a name search, status filter or mark filter is active.

- ➕ With a status filter active, a new session stays under its group or parent session until you refresh status or change the filter.

- 🪟 App windows open larger by default, sized to the display's available area, and connection windows open centered on the display of the main window.

- 🎨 Collections have a new stacked icon, dark title bar icons are slightly dimmer, the four buttons in the empty sidebar share one width, and form dialogs use a single label style.

---

## v0.2.7 — 2026-10-05

- 🪐 Antigravity joins the conversation view as an experimental agent with text, tools, queued messages and native history; images, steering during a reply, interactive approvals, fork and rewind remain unavailable, and full cross-platform recovery testing is pending.

- 🗂️ Collections support nested collections, projects and session groups, with creation and import from the workspace; deleting a collection preserves its projects and archived sessions.

- ⚠️ Earlier versions must not use a database migrated from folders to collections; downgrading requires restoring a backup taken before migration.

- 🏷️ Smart Rename names a session from its conversation using the current agent's settings, with an agent picker when those settings cannot be used.

- 🌱 New sessions pick up the latest shell environment and newly installed agents without restarting VelaTerm.

- 💾 Experimental conversation recovery restores saved messages, images and queued input after a restart and pauses interrupted work for explicit resumption; full native and cross-platform acceptance testing is pending.

- 📸 Experimental screenshot capture in the macOS and Windows Tauri desktop apps lets you select a region, annotate it, copy it or save the original PNG; native desktop acceptance testing is pending, and Electron, browser and remote views do not support it.

- 🧵 Claude background task tabs show their full native conversation history, including parallel tool calls.

- 🖼️ A conversation message can contain up to 20 images, with a 5 MiB limit per image.

- 📍 Conversation message markers offer previews and jump directly to earlier user messages.

- 🧭 Directory pickers for projects, cloning and Save As share editable paths and location completion.

- 🪪 `vself` reads saved session settings and parent-child relationships, while `vflow list` lists related planning and execution workflows without changing them.

- ⌨️ Select All in the terminal is configurable in Shortcuts, defaults to Cmd+A on macOS and Ctrl+Shift+A elsewhere, and applies only when the terminal has focus.

- 🐚 Bash completion handles paths beginning with `~`, and older Bash versions open sessions without PS0 errors.

- 🛑 Child task hooks no longer change their parent's conversation status, and closing a conversation tab stops its active chat process.

- 🪟 Windows restores terminal keyboard focus when returning to the window and removes the blue line during Chinese text composition.

- 🎨 Classic Dark has clearer contrast, desktop icons follow the system theme, project icons are blue, and collection rows omit project counts.

- 📚 Conversation and collection menus use a clearer Add to Knowledge Base label for organizing knowledge.

- 🌐 Browser access to VelaTerm over plain HTTP on a local network opens correctly.

- 🌍 Update checks carry the interface language so release notes can match it, and the update service accepts the Linux Electron updater.

- 🧰 Kimi Code and Grok Build appear without model version numbers in agent names.

---

## v0.2.6 — 2026-09-30

- 🐧 The Linux version is now built on Electron. The AppImage keeps its file name and your data, no longer requires WebKitGTK or libfuse2, and existing installations update to it through the built-in updater.

- 🛰️ Machines that cannot be reached over SSH, such as WSL on another computer or a Docker container, can join your account after installing `vela-server` with a single command, and then appear in the Remote list for AI chat. Once the owner grants full access on the host, the desktop app can also use its terminal, files, and Git panel.

- 📂 Folders dragged onto the sidebar from Finder, File Explorer, or a Linux file manager are added as projects.

- 📝 The Markdown editor adds Typora-style shortcuts for headings, lists, code blocks, and tables, automatic pairing of brackets and quotes, Cmd/Ctrl+click to follow links, focus and typewriter modes, and word and character counts in the status bar. YAML front matter appears in a separate box above the document and stays unchanged unless you edit it.

- 🗃️ When a folder is not a Git repository itself but contains several, the Git panel offers a repository selector and works on the selected repository.

- ⏳ In the conversation view, a session whose reply has finished while background tasks are still running shows the new "Tasks running" status with a cyan dot instead of staying on "Working". Sessions running long tasks with `vrun` show the same status.

- 🍴 In the conversation view, a forked session starts a conversation of its own the first time it runs, and the source session no longer receives its messages.

- 🛡️ In the conversation view, the mode label of a Claude session follows the permission mode Claude actually uses, for example after it enters Plan mode, and permission cards show the reason Claude gives for asking.

- 📏 The input box in the conversation view can be resized by dragging its top edge, and double-clicking the edge restores the default height. The height applies to all panes and is kept after a restart.

- 🗂️ When several folders are selected in the sidebar, the context menu can archive them together with their sessions.

- 📚 Collections always appear above projects in the sidebar.

- 🧠 When a knowledge base processing record created a single entry, its title opens that entry directly, and entry buttons show entry titles instead of numbers.

- 📊 The Info panel shows the correct context limit for newer Claude models such as Opus 5.5 instead of 200k.

- 🎨 Smaller changes: the three split options in the session context menu are grouped under an "Open in Split" submenu, the quit confirmation notes that open remote windows will also close, and dropdowns in forms close as soon as an option is selected.

---

## v0.2.5 — 2026-09-28

- 🐧 The Windows desktop app can open separate workspaces in WSL1 and WSL2, using the agents, files, and session history inside the selected Linux distribution.

- 🔄 WSL workspaces can reconnect after the server stops, and closing a workspace lets you stop its server or keep its sessions running.

- 🌐 Claude sessions have a Chrome option in the composer that turns Claude in Chrome on or off without restarting the conversation. Each session keeps its own choice, and sessions without one use the default.

- 📟 The tab of a background shell task shows the command it runs and its latest output, refreshed while the task is running.

- 🧩 When the Vela Skills are not installed, the status bar offers to install them. The dialog describes each skill, installs them directly, and can be told not to remind you again.

- 🪪 Child sessions created with `vspawn` receive their parent's ID in `VLX_PARENT_SESSION_ID`, so an agent can reach the parent with `vrefer` and `vtell`. The new `vself` command shows the current session and the sessions above it.

- 🖥️ The Linux AppImage no longer opens a blank window on newer distributions such as Fedora 44.

- 🎨 Smaller changes: "Background tasks" appears below the input box by default and stays in the "More" menu if you move it back there, and a link that cannot be opened shows a message suggesting you right-click it to copy the address.

---

## v0.2.4 — 2026-09-26

- 📋 Copying from a conversation gives you the text as it appears on screen: no backticks around inline code, no asterisks around emphasis, links as their text, code blocks without fences, table cells separated by tabs, and lists keeping the markers you see. Rich formatting is still placed on the clipboard alongside it, and the right-click menu gains "Copy as Markdown" for the Markdown source of the selection.

- ⏳ Continuing automatically after a usage limit resets is now on by default. If you changed the setting yourself, your choice is kept.

- ↩️ Rolling back a conversation is no longer blocked by a task that has already finished: a foreground task counts as finished when its turn ends, and progress arriving afterwards no longer marks it as running again. When a background task really is still running, the message names it.

- 🧹 Codex subagent threads no longer appear in the session history list, the same as Claude's sidechains.

- ⌨️ Terminal completion: after moving through the candidates with the arrow keys, Enter accepts the highlighted one just as Tab does. Enter still goes to the shell if you have not moved the selection, if you kept typing after selecting, or if a modifier key is held.

- 📱 Android is built in two channels. The default build carries the Getui, Huawei, Xiaomi, OPPO, vivo, Meizu and Honor push channels; the Play build ships without them and reports task notifications as having no push channel configured.

- 🎨 Smaller interface changes: task lists no longer repeat the checkbox, the notification bar and the auto-continue notice sit between the conversation and the composer at the same width as the message text, and on the phone the send button stays beside the input when the options are collapsed.

---

## v0.2.3 — 2026-09-24

- 🪟 Existing sessions can be moved into splits. The sidebar's context menu opens a session in a right split, a bottom split or the focused pane; dragging a session onto the edge of a pane splits in that direction, and dropping it in the middle replaces what that pane shows. Two to four selected sessions can be tiled into one evenly divided tab, and sessions shown in the current tab's other panes are marked in the sidebar.

- 🗂️ Background tasks started by an agent open in their own tabs next to the conversation, with status, elapsed time, tokens, tool calls, the last reported tool and each agent's phases. A task has its own address, and leaving it returns to the pane it was opened from.

- 💬 In the conversation view, a message that begins with `!` runs in the session's shell. Output streams in as it arrives, the exit code is shown, the command can be cancelled while it runs, and it stays in the reading history of Claude, Codex, OpenCode, Pi and OMP sessions.

- ⏱️ The new `vrun` command starts a long-running command and waits for it in a single call, so an agent finds out when the work has actually finished. Commands started this way are listed above the terminal with their running time, a log window and a stop button that asks for confirmation.

- ⌨️ New agent sessions have their own page and keyboard shortcut: search agents and presets, reuse the one you used last, and choose whether the session is created next to the current one or under it.

- 🧰 The composer toolbar is configurable in Settings — choose which items sit beside the message and in which order. Items you switch off, and items that do not fit the width, remain available from the More menu.

- 📥 Downloading a file in a URL or SSH connection window starts with a save dialog on this machine and then shows the download's progress, with a button to cancel it.

- 🗃️ Kiro sessions can be imported into a project and read: import matches sessions by working directory, and each one opens in a read-only history view with search. Text-only records are supported for now.

- 🧠 Organizing the knowledge base works with Grok, OpenCode, Pi and OMP in addition to Claude and Codex, and the agent is chosen from the same kind of dropdown used elsewhere in the app.

- 📱 iOS and Android: the start page keeps your SSH and URL connections, signs in to a VelaTerm account and lists the devices sharing with it. A host fingerprint is confirmed once and remembered, a QR code fills in the service address, and every native screen and system prompt is translated into all 11 interface languages.

- 🔐 Claude sessions start in the permission mode you chose: additional launch arguments keep their intended precedence, the mode is reconciled with what the CLI reports at startup, and a session started with confirmations skipped stays marked that way.

- 🧩 The model menu lists Opus 5.5 and adds the extra models the selected CLI reports while keeping the built-in order; a model that arrives with a CLI update appears without restarting the app.

- 🌱 Child-session requests survive interruptions: a request whose answer was lost can be recovered after reconnecting, a launch that was already confirmed reuses the same session and settings when it is retried, and a worktree that could not be created is rolled back without touching anything that existed before.

- ⚡ The app starts faster — the code loaded at startup is roughly half its previous size, and the knowledge base, security audit, session import and shared-projects pages load when you open them.

- 🖼️ Images pasted or dropped into a message are scaled down to 1568 pixels on the long side before they are sent.

- 🐚 Bash sessions load shell completion from a startup file, so a new Bash session no longer opens with a command already typed into it. Login profiles are still read in Bash's own order.

- ✍️ Markdown: a single tilde no longer strikes through the rest of the line, so a pasted shell prompt stays readable, and bold or italic text that ends next to Chinese, Japanese or Korean characters closes properly instead of leaving asterisks on screen.

- 📨 `vtell --steer` delivers a message into the turn the recipient is currently running instead of waiting for that turn to end. A recipient stopped on a question is reported as blocked, because the message is only read once that question has been answered.

- 🔁 In the conversation view a session's status ends as soon as its turn does, the unread mark clears when work really starts, and a session whose background work is still running stays marked as running.

- 🪟 Windows: Cursor hooks start correctly, and the window layer has been updated for the keyboard input problems reported after an RDP reconnection or a virtual-desktop switch.

- 🛡️ Security audit: the model list and the agent names come from the same launch catalogue as the rest of the app, so earlier runs show each agent's current name.

- 🩹 Smaller fixes: error messages in the conversation line up with the centre column, both launch dialogs can always be closed and a confirmed launch that failed can be cancelled, messages and queued messages show who sent them, a long queue scrolls within a fixed height, empty HTML anchors no longer show a marker while editing a document, and the phone's status filter picks up sessions that start matching it later.

---

## v0.2.2 — 2026-09-15

- ⏳ Auto-continue after usage limits, off by default in Settings: when Claude or Codex stops at a 5-hour or weekly limit, the session resumes on its own once the limit resets. A banner above the composer shows the reset time with a Cancel button, the wait survives an app restart, and sending a message, rolling back, clearing the session or turning the setting off ends it.

- 🪟 Windows: one-click installs for OpenCode, Grok and Crush pass `--allow-scripts` so npm produces the executable, Cursor, OMP and Antigravity are found in their real install folders under `%LOCALAPPDATA%`, and OMP also honors `PI_INSTALL_DIR`.

- 🪟 Windows: files still being downloaded or copied no longer count as installed, the install card waits for the install to finish before reporting success, and a stale saved path is replaced with the newly located one.

- 🧩 Conversation view: a turn's thinking, tool calls and interim replies can be hidden with "Hide steps" to leave only the final reply, and the toolbar hides or shows every turn at once; search expands a hidden turn to locate a match.

- 🔐 The permission button now shows the mode a session was started with instead of "Current permissions unconfirmed", the duplicate launch-setting line is gone, and a session started with permissions already skipped highlights in the status bar.

- 🔐 A session without its own permission setting follows the global default for its agent type in both views, and editing a session no longer turns the inherited value into a fixed choice.

- ↩️ Knowledge base pages gain an "Up one level" button: an entry goes back to its session, then its project, then the home page, and archived sessions, notes and folders walk up the same way.

- 🌱 A child session opens in the same view as its parent: from a conversation-view session the task arrives as the first message with images as attachments, and from a terminal session it starts in the terminal with the task passed as a launch argument.

- 🎨 macOS: the window and title bar strip take on the theme colors before the window appears, and switching themes while running redraws them immediately.

- 🗜️ Claude sessions keep the turns from before a compaction in the reading history, while a rollback still drops the branch it abandons.

- 🔎 Conversation search keeps the selected match in place while earlier history loads; Enter moves to the previous match and Shift+Enter to the next.

- 🩹 Returning to a conversation parked in the middle of its history restores the reading position instead of showing a blank pane.

- 🧭 Model catalog diagnostics appear only when the model menu is opened with Option held down; error lines align with the message text, and the English knowledge base shows "Archived Sessions".

---

## v0.2.1 — 2026-09-14

- 🔎 The knowledge base home page gains a search box: one query searches session knowledge and local notes together and groups the results by source. Exact matches come first; a fuzzy pass covering abbreviations, subsequences and typos runs only when nothing matches exactly, while Chinese queries stay substring-based.

- 🗂️ Archived sessions move into the knowledge base. The sidebar button jumps there instead of opening its own panel, the tree gains an "Archived sessions" root grouped by the project they came from, and the main area lists every archived session with restore, reorganize, export and delete available in place.

- 🔍 Archived sessions have their own full-text search: results group by session with a hit count, and the preview pane steps through each hit with the same highlighting as global search. An open session switches between its conversation and its knowledge entries.

- 🤖 Conversation view: when an agent's executable is missing, an install guide appears under the message instead of a raw startup error, and "Install now" hands off to the terminal view to run the recommended command. If the agent is installed outside PATH, the guide accepts an executable path directly, with a system file picker on desktop.

- 🩹 Installs that look present but are broken are now detected: a global npm wrapper whose target was removed or replaced counts as not installed, and a configured path that points at such a wrapper opens the install guide without rewriting your setting.

- 🔐 The permission mode entry shows the mode you picked, and its menu marks each row with whether the choice is already running or waits for the next turn.

- 🔽 Every dropdown now uses the built-in Select component instead of the native control, so they look the same on macOS 15 and 26 without the stacked system appearance.

- ℹ️ Projects and collections have an Info dialog in their right-click menus.

- 🪟 Windows: subprocesses started by the conversation view (agents, model catalog and git checks) no longer flash console windows.

- 💡 The feedback button in the title bar moves after the share button.

---

## v0.2.0 — 2026-09-13

- 📱 VelaTerm for iOS and Android (early build): connect to a machine over SSH or a URL after confirming its fingerprint, load the full remote interface inside the app, fill in connection details by scanning a QR code, and sign in to a remote account.

- 🛡️ Experimental code audit: run a whole-repository, directory or file, or working-tree audit with Codex or Claude Code, review findings against the source, and export a Markdown or JSON report.

- 📓 Local knowledge base: open a folder of Markdown notes beside Files, Info and Git, edit notes in the WYSIWYG editor, search paths and full text, organize tags and favorites, and restore deleted notes from the trash. Agents can query notes with `vkb`; folder imports run in the background and keep a record you can expand, revisit or cancel.

- 🤖 Plan-and-execute sessions: `vspawn --plan-execute` opens a planner session that splits the task into execution sessions; `vflow` proposes the split, `vtell --report` returns each executor's result for acceptance, and rework reuses the original executor. Worktrees can be shared by every role or created per session.

- 🔗 Shared projects and sessions now load the host's real interface behind the shared URL, forwarded over an outbound tunnel and limited to the granted project or session. Devices and grants can be managed from the account pages.

- 🧠 Session knowledge adds project, session and entry groups with drag-and-drop, renaming and deletion; a new reorganization of the same session replaces the queued one.

- 💬 Conversation view: long histories load page by page back to the first message, every chat-capable agent (including OMP) opens in the conversation view by default, and consecutive turns from the same agent share one author row.

- ⌨️ Terminal: shell-native suggestions offer Tab completion for zsh, bash, fish and PowerShell on macOS and Linux, the arrow keys keep recalling previous commands while suggestions are open, and the terminal core moves to xterm 6.

- 📊 Info shows per-turn stats for Claude, Codex, Grok, OpenCode, Pi and OMP: input and output tokens, cache hit rate, generation speed, tool calls and recorded file edits. Less-used composer controls move under More.

- 🔐 The composer shows the configured, effective and pending permission mode, and asks for confirmation when a restart is required to apply a change.

- 🔔 Notifications show the session name and a short preview, clicking one opens the session, and the mobile app can receive them through the system push service.

- 🌐 Claude's model list now comes from the published model catalog, cached locally and refreshed every six hours, merged with the models the CLI reports.

- 🧵 Up and down arrows in the composer recall your earlier messages, including queued and pending ones, and restore the unsent draft at the end.

- ↩️ Rolling back a message returns its images to the composer so they can be sent again.

- 🔑 Agents started on macOS inherit the full login-shell environment, so tools installed outside the default PATH are found.

- 💡 A feedback entry in the title bar opens the feedback page.

- 🕹️ A game center entry in the tab bar opens the website's Game Center (PIXEL WING); desktop clicks open the game in the built-in browser.

---

## v0.1.108 — 2026-09-08

- 💬 Experimental conversation view for Claude, Codex and OpenCode, with streaming replies, thinking, tool details, permissions and question forms. New configurations still default to the terminal view.

- 🎛️ Conversation controls now support model settings, queued messages, steering, file completion and image attachments, according to each engine’s capabilities.

- 🔎 Conversation search, file links, image actions and separate conversation fonts make long sessions easier to read. Remote history loads progressively, with tool details fetched on demand.

- 📨 Message submission receipts help reconcile interrupted connections. Uncertain submissions stay pending instead of being retried automatically.

- 🤝 New `vrefer` and `vsearch` commands read and search other sessions; `vrefer --ask` delegates reading to an agent. `vorch` and `vstat` add multi-agent coordination and status inspection.

- 🧠 Memory entries support tags and direct text editing, with unsaved-change protection and configurable organization settings. History import gains filtering and selection improvements; graph navigation is improved.

- 🌐 Public sharing client support adds account/device binding, scoped AI-session access and encrypted relay connections. Guest image uploads and complex MCP forms remain unsupported.

- 🔄 Codex resume IDs are checked against persisted history. Confirmed missing history now produces an explicit error instead of silently starting an empty session; existing running terminals can still be reattached.

- ↩️ Rollback follows engine capabilities: Codex restores conversation state only, without restoring files. OpenCode rollback range handling and directory prechecks remain known limitations.

- 📦 Release version bumps preserve locked dependency versions. Cross-platform installation/upgrade checks and live AI integration acceptance remain pending; automated checks do not replace them.

---

## v0.1.107 — 2026-09-05

- 🧠 Global Memory (experimental): Claude or Codex turns your conversations into a shared wiki organized by topic
- 🕸️ Code Graph (experimental): index a working directory, browse symbol relationships, and link them to memories
- 🔎 Agents can look up code and memory during a session with `vknowledge`
- 🖥️ SSH can mirror the remote desktop app: same tabs, splits, and active session on both machines
- 🪟 SSH remote machines can now be Windows
- 📥 Import existing Codex, Claude, and OpenCode sessions from a project folder
- 🤖 New agent: OMP
- 🎚️ `vspawn` can pick the model and reasoning effort for a child session
- 🌿 `vspawn-tree` works in collections, and running worktree sessions show a branch icon
- 🔤 Search matches whole words first and highlights exactly what it matched
- 🖱️ Middle-click a tab to close it
- ⌨️ macOS browsers: ⌘D and ⌘⇧D split panes
- 💬 IME composition no longer shifts the view, and the caret stays visible while composing
- 🪓 A split from the menu only affects the focused window, and every split is written to `logs/split.log`
- 📁 The remote folder picker keeps the path you type
- ℹ️ Info panel: start time and uptime share one row, and macOS shows load average
- 🔑 Password fields no longer show the browser's own reveal button

---

## v0.1.106 — 2026-09-02

### Workspace

- **The sidebar has collections: top-level containers that are not tied to a folder on disk.** Some sessions never belonged to a repository — such as remote sessions, browser pages, or a terminal opened just to try something. Until now, the only place to put them was inside a project, where they felt out of place. A collection is a standalone row with a name and no backing folder on disk. Because there is no project root, irrelevant actions are hidden upfront rather than failing after the fact: "New Worktree Session", "Move to Worktree…", and the worktree picker in the new-session dialog are all hidden for collections instead of throwing an error when clicked. In their place, the new-session dialog includes a Working directory field that defaults to your home directory, complete with a native folder picker on desktop. Sessions started without a specified directory now begin in your home directory instead of inheriting the app's launch path (which was `/` on macOS).

- **The Resources panel shows the whole machine, not just the current session.** Previously, the panel only reported CPU and memory for the session's own process tree, making it impossible to tell whether the session was consuming all your resources or the machine was already overloaded. The panel is now split into THIS SESSION and SYSTEM. The SYSTEM section displays progress bars for CPU, memory, and swap (turning amber above 70% and red above 90%), along with a platform-specific line: memory pressure on macOS, load averages normalised by core count on Linux, and neither on Windows (which has no equivalent metric). If you only care about your own session, uncheck "system" in the panel header — the system rows disappear and background sampling stops entirely. This preference is remembered and applies to every session's panel.

- **Windows and Linux have a menu bar, accessed with the Alt key.** macOS features native system menus, but on Windows and Linux, settings, update checks, and split panes were previously reachable only behind the title bar icon. Pressing and releasing the Alt key alone now toggles a menu bar. Key combinations with Alt remain untouched — since Alt serves as the Meta prefix in terminals, shortcuts like Alt+B and Alt+F continue to pass through to the shell; only a bare Alt press, which sends nothing to the terminal, triggers the menu. The bar includes File (settings, check for updates), Terminal (new terminal, split right, split down), and Help (website, feedback, share), showing shortcut hints based on your custom keybindings. It supports both mouse and keyboard navigation: pressing Esc closes the open menu, then hides the bar, and returns focus to the terminal.

- **"Clear notification badges" in the menu clears a badge that nothing else could.** The dock badge counts unread sessions plus unanswered spawn confirmation cards. However, the sidebar's clear button only appeared when unread sessions were present and only cleared those sessions. If an unanswered prompt card was left over — such as from a closed window or a deleted session where the card could no longer be drawn — the dock badge showed 1 with no way to dismiss it. The new menu item marks all sessions as read, resolves all pending spawn requests as declined, and directly resets the OS badge count to zero. This is especially important on macOS, which persists dock badge counts across app restarts.

- **The window no longer freezes while commands read files or wait on the system.** Synchronous Tauri commands execute on the main thread, freezing the user interface for their entire duration. An audit of all 43 commands revealed 13 performing main-thread I/O: requesting macOS notification permissions could block for up to a minute waiting for user confirmation; reading session recordings from long-running sessions walked tens of megabytes in 64 KB chunks; pasting screenshots wrote directly to disk; and fetching a session's working directory spawned `lsof`. All 13 now run off the main thread. Keystroke handling remains on the fast path, unchanged.

### Remote access

- **Hosts now show which remote clients are connected.** Because session mirroring is bidirectional, a remote client can rearrange the host's layout — yet the host previously had no way to know anyone was connected, let alone who. The title bar now displays a "Mirrored by N" badge; clicking it reveals a list of connected clients with their names, IP addresses, and connection timestamps. The client name is reported during the encrypted handshake (falling back to "Unnamed" if none is provided).

### AI agents

- **Account usage is fetched once per machine instead of once per session.** Usage limits belong to the account, but every session's Info panel previously fetched them independently. Having ten open sessions resulted in ten duplicate requests for the same numbers — often triggering Claude's strict rate limits and blanking out the panel. A centralized backend poller now maintains a single snapshot that all sessions read from, broadcasting updates whenever the data changes. It only polls providers you actively use — detected by the presence of `~/.claude`, `~/.codex`, or `~/.grok/auth.json` — without touching the system keychain to avoid unnecessary permission prompts. Snapshots are saved to disk so the panel displays cached numbers immediately upon restart without waiting for the initial poll. Waking a laptop from sleep also refreshes the data right away instead of waiting for the next scheduled interval. Consecutive poll failures back off up to 8x. In Settings, the refresh interval now features an explicit on/off toggle alongside the interval input, replacing the ambiguous 0-second setting.

- **Failed usage refreshes are clearly marked as stale instead of appearing up to date.** Previously, when a refresh request failed, the client silently returned its cached copy while recording a successful refresh — advancing the timestamp, clearing errors, and resetting the backoff timer. When hitting rate limits, this made the panel appear healthy even as it continued polling every five minutes. Failed requests now retain cached values but display an amber `stale` badge next to the provider. Hovering over the badge shows a tooltip with the failure time, the error reason, and the age of the displayed reading. The "Updated" timestamp reflects the last successful sync, and retry-after requests from rate-limited servers are respected, though manual refreshes will still trigger immediately.

- **Per-model weekly quotas appear in the usage panel.** In addition to account-wide 5-hour and 7-day limits, the usage endpoint reports model-specific weekly quotas. These were previously ignored, meaning users working with models like Fable could only see total account usage rather than their remaining model-specific allowance. These breakdown rows are now displayed below the totals, categorized by model family.

- **Reopening an OpenCode session restores its chat history.** The app previously checked whether a session still existed using `opencode session list`, which only queries sessions under the current working directory. Because the desktop app runs from its launch directory (`/` on macOS), existing session IDs were never found, causing resume attempts to silently open blank sessions. Session checks now query the specific session ID directly and only consider it deleted if the command explicitly confirms it. Other errors are treated as indeterminate and the app proceeds with resuming, avoiding accidental loss of session history.

### Interface

- **Typing with an Input Method Editor (IME) now displays composition text.** Text composed using an IME (such as Pinyin or Kana) was previously invisible until submitted with Enter across all three platforms. This was caused by a custom CSS rule: xterm renders composition text inside an unconstrained overlay container, where our added `right` constraint (intended to wrap long terminal lines) resolved to zero width, while `overflow: hidden` clipped the text entirely. That rule is gone, and the only thing still overridden is the overlay's default black-on-white colour scheme, which matches no theme. A related problem was fixed at the same time: xterm expanded its hidden textarea to match the overlay size for IME candidate positioning but never shrank it back, leaving an invisible overlay that blocked mouse clicks and text selection on that line.

- **On macOS, Ctrl shortcuts no longer trigger Command keybindings.** Modifier key checks previously treated Cmd and Ctrl as interchangeable on macOS. As a result, standard terminal shortcuts conflicted with app keybindings: Ctrl+D (EOF) split panes, Ctrl+W (delete word) closed panes, and shortcuts like Ctrl+F, Ctrl+T, and Ctrl+O were intercepted by the app. Because new panes spawn silently, it often seemed like split panes appeared out of nowhere. The macOS desktop app now exclusively uses Cmd for shortcuts, while other platforms (as well as web browsers connected to a Mac) exclusively use Ctrl.

- **Dropdown menus no longer reopen immediately upon selecting an option.** A wrapping `<label>` element was propagating clicks across the row back to the trigger button, causing the dropdown menu to reopen as soon as an item was selected.

### Fixed

- **Linux: the AppImage starts again.** The 0.1.105 AppImage crashed on Ubuntu 22.04 before a window appeared, unable to spawn WebKit's helper processes. AppImage packaging tools rewrite literal `/usr` paths in binaries to `././` (preserving string length for in-place patching), requiring the launcher script to change working directory into `$APPDIR/usr` so those paths resolve. In 0.1.105, our custom launcher script — introduced to prevent environment variable leakage into child shells — forwarded environment variables but missed this directory change. The launcher now correctly changes directories, backed by a build-time assertion to prevent regressions. Versions 0.1.104 and earlier were not affected.

- **Windows: notifications play a sound again, and clicking one jumps to its session.** Windows notifications previously sent a macOS sound identifier to the notification plugin. Because the name couldn't be parsed, it was turned into silence — meaning Windows notifications never played sound regardless of settings. Windows notifications had been routed through the plugin two releases ago as a workaround for an issue resolved in that same release. That detour is now undone: notifications go back through the native channel, which restores both the sound and click-to-jump session navigation.

- **Windows: box-drawing and block characters line up.** Terminal frames were previously rendered with a proportional fallback font, causing visual smearing. Even after addressing that, block characters (used in progress bars and the Claude Code mascot) still showed a hairline vertical gap along the right edge of each cell because the fallback font was slightly narrower than the primary terminal font. Both character ranges are now served by a bundled subset of JetBrains Mono, ensuring exact glyph width matching.

- **Windows: `git` works in the full Git Bash variant.** Although full Git Bash installations succeeded, running `git` in the terminal reported "command not found", repeatedly prompting users to install full Git Bash. Git Bash only adds `mingw64/bin` to `PATH` when told which directory tree it is running in. Because our shell launcher omitted this parameter, binaries located exclusively in that directory — such as `git` and `curl` — could not be found. In addition, the download prompt now selects the installer matching the host system's architecture rather than defaulting to 64-bit.

- **Windows: removing a worktree works, and reinstalling Kiro hooks stops duplicating them.** Worktree removal commands were previously executed from within the target worktree directory. Because Windows prevents deleting the current working directory of an active process, the operation consistently failed with a permission error; Git commands now execute from the main repository root. Additionally, the hook detection logic compared forward-slash paths against Windows backslash paths, causing the check to fail and append duplicate hook entries upon every reinstallation.

---

## v0.1.105 — 2026-08-26

### Workspace

- **Session status, unread marks and whether a session is still running are now decided by the backend, and every client sees the same answer.** Each client used to work these out from whatever it happened to observe, so "unread" really meant "not read in this window": reading a session in the browser left the desktop copy unread, and the dynamic status filter kept pushing that row back into the shared list, where even "Refresh status" could not remove it. Status events were also registered only once a client had spawned a session itself, so a browser that had just connected showed dots for the sessions it had opened and nothing for the rest. The backend now keeps one authoritative record per session — the agent, its state, whether its process is alive, and the unread flag — answers a bulk query when a client connects or reconnects, and broadcasts every change to everyone. Clients report what they observe; the backend draws the conclusions. Reading a session on a phone clears the mark on the desktop, a browser that has just connected shows the right dots for sessions it has never opened, and the arbitration rules that used to live in the frontend moved across with their reasons and their tests: a hook that has reported once locks out anything inferred from raw output, continuous output only implies busy for a session that has an agent, is not Codex and has no authoritative report yet, and a 1200ms hold keeps a task that has just started from being cancelled by a finish event arriving right behind it. Screen reading is the exception, because it needs the rendered grid and that only exists in a client: the client that owns the terminal size reports what it read, and the backend decides whether to accept it — a report from any other client is refused. If any of this goes wrong, setting `vlx-arbitration` to `frontend` in localStorage hands arbitration back to the old frontend chain.

- **Restarting a session no longer closes its tab on the other client.** `pty://killed` carried no payload, so the other side could not tell a restart from a close: it treated everything as a close, removed the pane, and then mirrored that layout back. The event now says which client killed the process and why, so a restart keeps the pane and waits for the new process to arrive. A missing or unrecognised reason still counts as a close — leaving a pane open for a session that is never coming back puts a dead terminal on screen, which is worse than closing one that was about to restart.

- **A browser connecting to a desktop that has just restored its workspace no longer starts every session for real.** Restoring a workspace renders placeholder cards instead of launching processes, but that decision only existed on the desktop; the browser followed the mirrored layout, could not tell "not running" from "running, just never opened here", and mounted the terminals — and mounting one is launching it. A leaf that arrives with someone else's layout now renders a placeholder when the backend says there is no process behind it. Opening a session yourself is still an intent to start it, and a terminal you are currently looking at is never replaced by a card when its process exits, because you may still want to read what it printed.

- **A settings change reaches the other clients immediately.** The backend has always held the authoritative settings, but it changed them without telling anyone, so the other client found out at its next launch. Over a remote connection that is more than a display mismatch: turning off "grow status filter dynamically" on one client did nothing while another one kept adding rows to the shared list, and the client with the smaller live-tab limit evicted background tabs out from under everyone else. Writing a setting now broadcasts which key changed, and each client re-reads it through the same path it uses at startup, so the rules that hide protected values from remote callers still apply — the broadcast carries key names only, never values. Phones, which previously neither sent nor received settings, now take part as well.

- **A browser waits for the mirrored layout before restoring its own.** A remote window has two sources of layout — the one in its own localStorage and the one the host pushes under mirror mode — and whichever arrived first was overwritten by the other. Putting the local one up first cost more than a flicker: mounting a terminal leaf launches a real process, and for a session whose process was already gone that meant starting a shell nobody would ever look at, which then stayed, because a browser detaches its terminals instead of killing them. The browser now waits for the first alignment to settle before restoring anything, for at most two seconds; if the backend is slow or unreachable it falls back to the local layout rather than sitting on an empty window. Phones, and any client with mirroring off, are let through immediately.

### Remote access

- **An SSH connection can turn mirror mode on for the service it starts.** The switch lives in the Remote access panel, but SSH starts a headless service on the far machine and there is no panel there to click. Hold Option while clicking "Connect remote" and the SSH form now offers a "Mirror UI across clients" checkbox, off by default. The value travels with the connection and is held in the service's memory rather than written to the far machine's database: when you also reuse the remote desktop's own database, one SSH connection should not quietly flip a switch on somebody's panel. The choice is remembered per host, so picking the same machine out of the history brings it back. Reusing a service that is already running now requires the version, the data mode and the mirror mode to all match — if any of the three differs the old service is replaced, which ends the sessions running on it, so this option sits behind Option alongside the database switch.

- **A client that is being mirrored says so.** Tabs and splits on a following client used to rearrange themselves with nothing on screen to explain where the change came from. The title bar now carries a Mirrored badge, with an explanation on hover. The host does not show one — it has the switch.

- **Files can be moved between your machine and the one running the terminal.** Remote access showed you the far machine's files but gave you no way to take one home or put one there — the only route was a shell command in a terminal. The Files panel now offers Download on a file's context menu and Upload in its header, and dragging files from your desktop onto a folder row sends them there. Both directions ride the same authenticated connection everything else uses, so this works from a browser on the local network, from a phone, and from a remote-connection window alike. Transfers move in chunks with a progress queue below the tree, and they keep running while you look at another panel. Download is an ordinary download link, so your browser's own download manager handles it: it streams to disk, shows speed and time remaining, and can be paused and resumed, at any file size and in every browser including a phone. The link carries a ticket minted for that one file and valid for a few minutes, because this server keeps credentials in a header and a browser fetching a link sends none. An upload writes to a temporary name and is renamed into place only once it is complete, so an interrupted transfer never leaves a half-written file where a whole one should be; a name that is already taken is refused before anything moves rather than after. Uploads show their speed and time remaining, and they survive the connection dropping: a failed chunk backs off and retries for about a minute, asking the server how far its temporary file actually got rather than resending a chunk that may already have landed. Giving up keeps those bytes — drop the same file on the same folder again and it continues from where it stopped, even after a reload, because only cancelling throws the partial file away.

### AI agents

- **Antigravity and Copilot sessions are named after their first message.** Both were missing from automatic renaming, which left rows of "Antigravity 1, 2, 3" in the sidebar. Antigravity's hook events carry no user text at all, only a conversation id and a transcript path, so the first message is read out of the transcript instead; the metadata block that follows it is left out of the title. Copilot's events carry no event name either, and are told apart by shape, so a body with a prompt and no tool name is now taken as a submission — which leaves the prompt a session is started with, and tool calls, correctly out of it.

- **An Antigravity session reopens with its history.** Resuming needs the conversation id, and the parser that pulls a session id out of the launch arguments did not recognise Antigravity's spelling of it, so `--conversation=<id>` never had an anchor to point at and every reopened session came up empty.

- **`vspawn --yes` spawns without the confirmation card.** Anyone who keeps "confirm before spawning" on had to click through a card for every child session in a run. The flag — also spelled `-y` or `--no-confirm` — skips the card for that one call and starts the session with the default settings. It does not change the setting itself, so the next spawn without it asks again.

- **The model field on the spawn card takes anything you type.** It was a plain dropdown, so only the models in the list could be chosen — and an agent understands far more identifiers than that: dated names like `claude-opus-4-6`, vendor-prefixed names, aliases configured locally. It is now a text field with the known models hanging off a dropdown beside it as shortcuts. The list is a suggestion, not a whitelist: whatever you type is what gets passed, an empty field means no `--model` at all, and the list filters as you type and folds away when a custom identifier matches nothing.

### Interface

- **One dropdown, used everywhere.** The dropdowns around the app had been copied from the same code more than a dozen times and then drifted apart: three panel backgrounds, four shadows, three hover colours, trigger heights of 26, 28 and 32 pixels, and ticks on selected rows that only a multi-select list needs. A single component now backs the branch pickers on merge, the language, default shell and font pickers in settings, the agent picker, the worktree dialogs, the agent type on new and restored sessions, and the last native select in the form modal. It also brings keyboard control, which none of them had: arrow keys to move, Enter to choose, Escape to close without closing the dialog behind it, Home and End to jump. The two menus in the status bar behave as they did, and the status filter in the sidebar keeps its ticks, because it really is multi-select.

- **The password field in the Remote access panel can be revealed.** It was a bare password input, so you could not see what you had typed; the eye button existed, but only inside the connect panel's own file. Both now share one component, and the revealed state resets when the panel closes.

- **The IP picker no longer looks like a system control.** It was a native select, which WKWebView dresses in system chrome that sits badly on a dark panel — the same complaint as the dropdowns replaced above. It now uses the shared component, and its label is shortened to "IP", since the text beside it already says what it is for.

### Fixed

- **Checking for updates asks the server every time.** A client left running was pinned to the first version it ever saw: having found 0.1.101 it went on offering 0.1.101 after 0.1.104 shipped, and "Check for updates" only reopened the same dialog, because the old code returned early whenever a notice was already pending. Every check is now a real request. A newer version replaces the notice on screen, the same version or a download in progress leaves it alone, and a server that reports no update at all takes down a notice that has gone stale — the version was pulled, or you installed it yourself in the meantime. The "Download manually" button now opens the download page on the website; it used to hand over the updater's own package, which unpacks in place and cannot be installed by hand.

- **A full-screen error overlay no longer appears when terminals are torn down quickly.** xterm's viewport schedules a scroll-area sync when it is constructed and another when it resets, and cancels neither on dispose, so a terminal opened and closed within the same task — which is exactly what rebuilding the session tree during a remote connection does — still ran those callbacks, found a renderer that had already been cleared, and threw. The throw comes from a timer, where neither try/catch nor an error boundary can reach it, so it is caught globally and matched narrowly: only a stack or message naming that sync, together with a mention of the renderer or its dimensions, is swallowed as harmless and written to the request log. Real crashes still raise the overlay.

---

## v0.1.104 — 2026-08-25

### AI agents

- **The child-task card now offers each agent's real models, and the effort flag that agent actually understands.** The card built its launch arguments with `--model` and `--effort` for everything, but only Claude, Kiro and Antigravity spell reasoning effort that way — Grok and Zoo call it `--reasoning-effort`, Cline calls it `--thinking`. Picking an effort level for any of the others handed the CLI a flag it had never heard of, and the session failed to start. Every agent now contributes its own flag names and its own values. The model control follows what each CLI can tell us: the ones that can list their catalogue (OpenCode, Grok, Crush, Antigravity, Cursor, pi, Kiro) are asked for it and offer the real list, the ones with a fixed set (Claude, Codex, Kimi Code) offer that set, and the rest give you a text field with an example of the shape they expect. An agent that is not installed or not signed in says so instead of spinning forever. Choosing "Default" now clears an inherited override rather than leaving the old value in place, and picking an effort level no longer drops the model inherited from the parent session.

- **A child task spawned from a Kimi Code session stays Kimi Code.** Kimi Code was missing from the list the spawn path uses to inherit the parent's agent, so its child sessions quietly came back as the default agent instead.

### Workspace

- **A group can be moved to a worktree after it was created.** The worktree was chosen when the group was created and fixed from then on; changing your mind meant deleting the group and building it again. Right-click a group and pick "Move to Worktree…" to create a new worktree, bind an existing one, or re-point a group that is already bound. Only the group itself changes: sessions already inside keep the directory they were created with — a running session cannot be moved to another directory underneath itself — while sessions created afterwards start in the worktree.

- **Mirror mode now covers the whole sidebar tree.** It shared the selection and the collapsed panels; the search box and the status and marker filters stayed local, on the theory that syncing them interrupts whoever is looking something up. That reasoning was backwards: mirroring means both windows hold the same state, not that one replays the other's keystrokes — a filter that is on here is on there. What actually interrupts people is the two sides showing different trees. Every sidebar projection now travels: the split layout, each projection's name, its search text, its status and marker filters, and its own collapse state. The snapshot format moved to version 2, and a client running an older version stops mirroring rather than applying half of a frame, so reload any window you left open through the upgrade.

### Interface

- **Closing the window on macOS asks the same question as quitting.** ⌘Q and the menu item went through the app's own confirmation, but the red close button destroyed the window outright — and that window holds the webview the confirmation dialog lives in. You either got no confirmation at all or the stripped-down native fallback, with no "save workspace" checkbox and untranslated text. All three platforms now hold the window open until you answer.

- **"Save workspace" is on by default, and it stays where you put it.** Losing a layout costs more than an unwanted snapshot, so the box starts checked. It also used to forget: the setting was written to the database through a 400ms debounce, and quitting killed the process inside that window, so the next launch reconciled against the old value and put your change back. The write is now flushed before exit, with a 600ms ceiling so a stalled backend cannot leave the confirm button spinning. (Contributed by FarhadGSRX.)

- **Passwords in the remote-connection panel can be revealed.** Both the URL password and the SSH password have an eye button that switches between masked and plain text. The revealed state is local to the field and resets when the panel closes, so a password is never left sitting on screen.

- **The sidebar filter badge counts every filter that is on.** A marker filter only lit the button up without saying anything, so the badge could read 1 while two filters were active. It now counts statuses and markers together and matches the ticks in the dropdown; a single status filter keeps its coloured dot.

### Fixed

- **Automatic updates on macOS work again.** The v0.1.103 packages carried AppleDouble companion entries (`._VelaTerm.app`), which the updater strips the first path component from — leaving an empty path — and it then refused to unpack the archive at all. Both architectures were affected, so every macOS user on v0.1.103 was stuck there. Packaging no longer writes those entries.

- **Native controls follow the app's theme when it differs from the system's.** Applying a theme set the app's own colours but never updated `color-scheme`, which was seeded once at startup from the system preference and never changed again, so checkboxes, dropdowns and scrollbars stayed dark under a light app on a dark system. (Contributed by FarhadGSRX.)

- **A fresh clone builds again.** The Rust crate embeds `../dist` at compile time, and the dev command does not produce it, so a newly cloned repository failed to compile before it could run. The build script now creates the directory when it is missing. (Contributed by FarhadGSRX.)

---

## v0.1.103 — 2026-08-24

### Fixed

- **Codex sessions on Windows no longer refuse to start.** Every Codex session failed immediately with `unexpected argument '--codex-hook'` because the lifecycle-hook TOML table passed on the command line contains spaces and double quotes, and npm-installed `codex.cmd` re-parses that through cmd.exe, which strips the quotes and splits the value into separate arguments. Hook injection is now skipped on Windows; status detection falls back to the existing notify / screen / busy heuristics, which still report idle and busy states — just less precisely than hooks. macOS and Linux are unaffected and continue to use hooks.

- **Rolled back the Windows IME pre-edit fix from v0.1.102.** The fix that restored the composition overlay for Chinese, Japanese and Korean input also gave it a visible background, border and rounded corners, which drew a small box around the pre-edit text inside the terminal — something that should not appear there. Because the overlay sizing, the helper-container geometry and the textarea cleanup were all interdependent, the entire change had to be reverted together. The underlying issue — typing CJK blind on Windows — remains open and tracked in issue #6.

---

## v0.1.102 — 2026-08-23

### AI agents

- **Agent presets: run several compatible CLIs side by side.** Every agent kind was hard-wired to one executable, so a fork, a nightly build or a second CLI that speaks the same protocol had no way in — you edited the launch arguments of an existing kind and lost the original. A preset now names its own executable, icon and launch arguments, and appears in the new-session menu next to the built-in kinds. Sessions record which preset created them, so forking one keeps the same executable, and a preset created on the desktop shows up on paired browsers and remote clients as well, icon included, because the icon travels as data rather than as a path on one machine. Existing sessions are untouched: a database from an earlier version starts exactly as it did before.

- **The child-task card picks the model and the effort level, and one answer settles it everywhere.** When an agent asks to spawn a child task, the confirmation card now offers the model and — where the agent supports it — the reasoning effort, prefilled from the parent's own launch arguments so the common case is a single click. Switching the card to a different agent re-derives both, so a model name from one CLI can no longer end up on another's command line. The card appears on every connected client, and answering it on one now dismisses it on the others; the first answer also claims the task on the server, so confirming on a phone and a desktop within the same second creates one worktree and one child session instead of two.

### Workspace

- **Mirror mode: one shared layout across every client.** The terminal stream was always shared — one PTY, one byte stream — but the arrangement around it lived only in each client's browser storage, so a browser opened over the LAN showed its own tabs and splits and rearranging one screen did nothing to the other. With mirror mode on, tabs, splits, the active session, the sidebar selection and the collapsed panels are published to every client and followed by all of them. The host controls the switch from the remote-access panel. Rearranging on either side takes effect on the other; a session that leaves this window's layout is detached rather than killed, so following a peer never ends someone's process; and applying a peer's layout does not steal the keyboard from whoever is typing locally. Phones stay out of it — the two-level phone navigation is a different shape of UI, and copying a desktop split tree onto it helps nobody.

- **The Git tab in the right sidebar became a usable Git client.** It only listed changed files before. It now stages and unstages individual files or whole groups, discards changes, writes a commit (with amend), and shows the commit history with each commit's files and diffs — grouped into staged, changed, untracked and committed sections that fold away. Paths are handled from the repository root, so a session opened in a subdirectory operates on the files it says it does, and a detached HEAD is labelled as such instead of showing a branch called HEAD.

### Interface

- **⌘Q now asks the same question closing the window does.** The Quit item in the application menu was the system's own, which terminates the process outright: pressing ⌘Q skipped the "save workspace" confirmation that the close button shows, so the same intent behaved differently depending on how you expressed it. Both paths now go through one confirmation. If the window that shows it has reloaded or crashed in the meantime, pressing ⌘Q again re-asks and falls back to a native dialog rather than leaving the app unquittable.

- **Shortcut hints show the keys that actually work.** The defaults differ per platform, and a browser reserves ⌘/Ctrl letter combinations for itself — ⌘D bookmarks, ⌘T opens a tab — so on macOS the app's own ⌘ shortcuts never reached the page when VelaTerm was opened as a URL. Plain browser tabs now use the Ctrl+Alt bindings on every operating system, while desktop apps and remote-connection windows keep ⌘. Tooltips and the empty-tab hint render whatever binding is in effect, including one you rebound yourself, instead of a hardcoded ⌘ combination; and the terminal blocks exactly the combinations the app has claimed, so rebinding an action moves that key with it.

- **Font presets cover Nerd Fonts and CJK, and a custom font that is not installed says so.** The preset list gained the common Nerd Font and CJK families, and a font typed in by hand is echoed back and checked: if the system does not have it, the settings page says so instead of silently falling back to a default that looks nothing like what you asked for.

- **Text fields on macOS no longer capitalise or correct what you type.** The system's automatic capitalisation, autocorrect and spellcheck applied to every input in the app, including session names and command fields, where "npm" became "Npm". They are off everywhere now.

### Windows

- **Typing Chinese, Japanese or Korean shows the pre-edit text and the candidate window again.** Both were invisible — you typed blind and only saw the result after pressing Enter. Two of our own CSS rules were responsible: the container holding the pre-edit overlay collapsed to zero width, and the overlay's `right` offset resolved inside it to nothing at all. The candidate window followed, because the operating system positions it from the overlay's rectangle. The overlay is drawn again and themed with the app's colours, and the invisible input element it sits on releases its geometry once composing ends, so clicking and dragging over that patch reaches the terminal rather than an empty element that used to keep covering it.

- **The native title bar follows the light/dark setting.** The app keeps the system title bar, and Windows paints it light until told otherwise, so a dark interface carried a white strip above it. It now matches the app, including windows opened later such as SSH and remote-connection windows. Choosing "follow system" hands control back to the OS instead of pinning a value.

- **The stray square on cold start is gone.** The single-instance plugin creates a hidden message window and never gave it the transparency its own style promised, so Windows occasionally grew the zero-sized window to its minimum and painted a small square during startup. It is properly transparent now; single-instance behaviour is unchanged.

### Performance

- **Remote access loads far less on first paint.** Static assets are now compressed on demand and served with cache validators, so a second visit revalidates instead of re-downloading, and the language packs and the terminal's optional renderers load only when something needs them rather than being part of the first payload. Together the initial transfer drops to roughly a fifth of what it was.

### Fixed

- **A spawned child now starts like the session that asked for it.** Children inherited neither the parent's permission mode nor its launch arguments, so a child of a session running with confirmations skipped came up asking for them, and a model pinned on the parent was dropped. Both are inherited now, falling back to the agent kind's global defaults — the same ones the "new agent session" menu applies.

- **Reconnecting a remote window no longer reports a false "authentication failed".** When the window reconnected, the new WebSocket and the one it replaced raced each other; the loser's teardown was reported as an authentication failure, and the banner accused a perfectly valid pairing of being rejected.

- **A group can no longer be dragged into its own subtree.** Dropping a group onto one of its own descendants detached that whole branch from the tree, and the sessions inside it disappeared from the sidebar until the database was repaired by hand. The move is now rejected.

- **Agent output keeps its colours when VelaTerm is launched from another tool.** A terminal inherits the environment of whatever started it, so launching from an IDE or an agent harness that exports `NO_COLOR`, `CI` or `FORCE_COLOR=0` made every agent TUI render monochrome inside VelaTerm, even though the terminal advertises full colour. Those inherited values are dropped when a session starts; the same variables exported from your own shell profile still apply, because that profile runs inside the session.

---

## v0.1.101 — 2026-08-15

### Remote access

- **Pick which address the share link uses — Tailscale addresses now show up.** The address list only accepted the classic private IPv4 ranges, so VPN meshes such as Tailscale, which assign addresses from the carrier-grade NAT range (100.64.0.0/10), were silently dropped from the remote-access panel and the pairing link — even though the server was already reachable through them. These addresses are now listed, with VPN tunnels ranked last so they never become the default. A new IP selector in the panel — shown before starting and while running — lists every candidate with its interface name and marks VPN tunnels; choosing one moves its URL to the front and regenerates the pairing link with exactly that host, so the link you copy works on a device that can only reach this machine over the VPN, without editing the URL by hand. A QR code under the pairing link lets a phone scan it directly. The choice is remembered; if the chosen interface disappears, the panel falls back to automatic without forgetting it. The server itself is unchanged and keeps listening on all interfaces. Choosing an address that only appeared after the server started — a VPN that connected later, say — now also updates the copied URL and the QR code immediately, instead of only the pairing link until the next restart; VPN tunnels are ranked behind LAN addresses on every platform, an address picked while the server is stopped drives the very first pairing link after it starts, and overlapping link regenerations can no longer overwrite a newer link with an older one.

- **Sharing survives a restart.** The pairing token used to be regenerated every time the server started, so quitting and reopening VelaTerm silently invalidated every shared link, and every phone had to be paired again. The token, the paired devices and the device blocklist are now saved to an owner-only file in the data directory: a previously paired device reconnects with its saved URL after a restart — the access password stays a required second factor — and a revoked device stays revoked. VelaTerm also remembers that sharing was on: quit while the server is running and the next launch brings it back on the same port, in the desktop app and on a headless `--serve` server alike; stop it yourself and nothing starts automatically. If the automatic start fails, because the port is taken for example, the app starts normally and the remote-access panel shows the reason. The port field now remembers the port you actually used instead of resetting to the default, and "Regenerate link" remains the explicit kill switch: it issues a new token at once, invalidates every old link, and overwrites the saved state. The access password itself is never written to disk — only a memory-hard hash (Argon2id) is stored.

### Security

- **A paired device can no longer manage the sharing itself.** Any paired browser could invoke the same management commands as the desktop app — create a new pairing link (which also clears the device blocklist), list and revoke other devices, or stop and reconfigure the server — and the settings store handed every client the complete settings map, including the memory-hard hash of the access password and the autostart settings the next launch reads. Management commands are now reserved for the desktop app and the Electron shell; the settings API filters the remote-access keys and the Gitea token out of every read from a paired device and rejects writes to them. A paired device keeps what pairing is for — its terminal sessions with full shell access — but it can no longer read the password verifier, invite or evict other devices, or redirect the port the next start uses. Commands that read, write or delete stored secrets — the Gitea token and remembered host passwords — are refused for a paired device as well, and the path-taking commands — reading, previewing, writing, creating, renaming and deleting, and likewise showing a file's git diff or picking the folder a repository is cloned into — resolve symbolic links first and reject paths inside VelaTerm's own data directory, where the pairing state and keys live, while every other path keeps working so remote file browsing and editing stay intact. A test enumerates every remote command that accepts a path, so a new command cannot slip past this check unnoticed. When one of these protections rejects a request, the browser now shows a properly translated message instead of a raw English error.

- **Revoking a device or regenerating the link now also survives the dual-instance setup.** On a headless `--serve` server with automatic start enabled, two server instances each held their own copy of the saved pairing state and wrote it back whole: a revocation or a fresh pairing link made through one could be silently undone by the other. All instances in one process now share a single pairing state per data directory: revocation and rotation take effect everywhere immediately, and exactly one writer persists the file, which remains the source of truth across real restarts.

- **Repeated failed logins are throttled.** Checking the access password uses Argon2id, deliberately expensive — and anyone who can reach the port can try. After five failed attempts from one address, further attempts are rejected for a minute before any hashing work happens, and the hashing itself now runs outside the server's event loop with a hard cap on concurrent verifications: a flood of wrong passwords can no longer saturate the server with memory-hard hashing or slow it down for devices that are already connected. The throttle lives in memory and resets with the server; the pairing token and the password remain the actual barrier. The limit is now shared by every server instance using the same data directory, so the dual-instance `--serve` setup no longer doubles the attempt budget, and an attempt is reserved before the password check starts, so parallel requests from one address cannot slip under the limit. A throttled browser now sees a dedicated rate-limit message on the login screen instead of being told the password was wrong, and being throttled is no longer remembered like a wrong password: once the pause is over, the next attempt goes through again without reloading the page. An attempt abandoned midway — the tab closed while the password was still being checked — now frees its reserved slot immediately instead of counting against the address for the rest of the minute, and a successful login releases only its own reservation instead of clearing the address's whole record: behind a shared network address, one person signing in correctly no longer resets an attacker's attempt budget, and recorded failures expire only with their minute.

- **Secrets on disk and in logs are handled more carefully.** The file with the pairing state and the end-to-end encryption key are now created owner-only readable from the start instead of being restricted after the first write, and the session database — which holds the password hash — is restricted to the owner as well. A headless `--serve` no longer prints the pairing link's long-lived secret into logs: when output is not a terminal the link is withheld and a hint is printed instead; `--print-pairing` explicitly opts back in. The device registry is capped at 32 entries with length-limited names so a paired client cannot grow the saved file without bound, and when saving a revocation or a new pairing link fails, the error now reaches the caller instead of a log line. Automatic start no longer replaces a server already started by hand, and a stale autostart error clears once you stop the server yourself.

### Fixed

- **Pairing can be managed from the Electron shell.** Creating a pairing link, listing paired devices and revoking a device existed only as desktop (Tauri) commands; the WebSocket dispatcher used by the Electron shell and browser clients answered "Unknown command", leaving the remote-access panel broken there. All three commands now go through the same core functions on both transports, so the two cannot drift apart, and regression tests cover the new dispatch routes — including creating a real pairing link against a running local server.

---

## v0.1.100 — 2026-08-10

### AI agents

- **Kiro CLI is now a first-class session type.** Kiro sessions get their own node in the tree, an authoritative Working/Waiting status dot driven by Kiro's own lifecycle hooks, notifications when a turn ends, automatic resume of the same conversation when you reopen the node, launch arguments and a skip-confirmations toggle, and spawning through vspawn — everything the other agents already had. VelaTerm clones your default Kiro agent into its own `vlx-term` agent, adds observe-only lifecycle hooks to the copy, and launches that — your own agent file is never edited, and your prompt, tools and MCP servers come along unchanged. Kiro has no permission-request hook, so the dot stays Working while it waits for your approval.

### Fixed

- **Programs started from the terminal no longer inherit the AppImage's own environment (Linux).** The AppImage launcher points `PYTHONHOME`, `PYTHONPATH`, `PERLLIB`, `QT_PLUGIN_PATH` and the GStreamer plugin paths at the bundle's temporary mount directory, and puts bundle directories ahead of everything else in `PATH` and `LD_LIBRARY_PATH`. A terminal hands its whole environment to the shell it starts, so the system `python3` looked for its standard library inside the bundle and refused to run at all, and other dynamically linked programs loaded the bundle's copy of a library in preference to the system one. VelaTerm now strips those bundle paths before starting a shell or an external tool, and leaves values you set yourself untouched. `APPDIR` and `APPIMAGE` stay visible, so programs that check whether they are running from an AppImage still get their answer. Only AppImage builds were affected; the deb package, macOS and Windows behave as before.

---

## v0.1.99 — 2026-08-09

### Terminal

- **Shift+Enter writes a new line instead of submitting.** Terminals have no encoding for Enter with a modifier, so agent CLIs such as Claude Code and Codex received a plain carriage return and sent the prompt while you were still writing it. VelaTerm now emits ESC+CR, the same sequence those tools expect from an iTerm2 key mapping, so multi-line prompts work — including on macOS, where the custom key handler was previously not installed at all. Composition in an input method is left alone, so Enter still confirms a candidate word.

### Projects and organisation

- **Refresh the status of a single session.** Sessions in a status-filtered pane gain a Refresh status action that re-evaluates only that session against the pane's own conditions, adding or removing it while every other session keeps its place. The action belongs to the pane its menu was opened from, so recursive splits never borrow another pane's filter, and the result is stored per pane and restored after restart.
- **Clearing a mark takes one click.** Choosing the emoji already applied now removes it, so the separate entry for clearing a mark and its divider are gone. The filter button also drops its emoji badge: the highlight already says a mark filter is active, and the menu says which one.

### Fixed

- **Linux AppImage desktop integration installs on any machine.** The bundled icon was a symbolic link to an absolute path on the build machine, so tools such as Gear Lever and AppImageLauncher failed to extract it, even though the application itself ran normally. The link is now relative. The published glibc requirement was also corrected to 2.35 after measuring the bundled libraries rather than the executable alone, which makes Ubuntu 22.04 the oldest supported release for the desktop application.

---

## v0.1.98 — 2026-08-02

### AI agents

- **Grok Build joins VelaTerm as a first-class agent.** Install, start and resume Grok 4.5 with stable session IDs, official lifecycle hooks, accurate working and permission states, merged transcripts, usage details and a theme-aware official icon across desktop, browser and mobile views.

### Projects and organisation

- **Split the project sidebar into independent working views.** Any tree pane can split downward again, with its own search, status and emoji filters, collapse state and resize ratio restored after restart. Every pane remains a projection of the same backend-owned project tree, so edits stay in sync without duplicating business data.
- **Mark nodes and filter without losing context.** Projects, groups and sessions can carry emoji markers. A marked container keeps its full subtree visible, status membership remains stable while you work, dynamic additions and manual refresh are both available, and status plus emoji conditions combine as a union.
- **Create an empty project in place.** Choose a parent directory, validate the name and create then import the folder in one flow. Partial failures retry the import without creating duplicate directories.

### Interface

- **Share VelaTerm where your community is.** The share dialog now covers WeChat Moments, Weibo, Xiaohongshu, X, Reddit, Hacker News, LinkedIn, Facebook, Telegram and WhatsApp, with a QR flow for WeChat and a share prompt in the update dialog.
- **Small interactions feel more deliberate.** Temporary terminal tabs can be renamed before they become saved sessions, and ordinary inputs disable automatic capitalisation on mobile keyboards without changing terminal input.

---

## v0.1.97 — 2026-07-25

### AI agents

- **Sessions no longer stay stuck on “working”.** Codex reported tool activity and turn completion through separate short-lived processes whose callbacks could arrive out of order, leaving a finished turn shown as still working. Mid-turn reports that arrive after their own turn ended are now discarded, and an additional session-end hook covers sessions that exit without a completion event.
- **Interrupted turns settle within seconds.** Pressing Esc, or a stream error, ends a Claude or Codex turn without any completion callback at all. Six seconds of terminal silence now quietly corrects such a session to waiting, without raising a “replied” notification.

### Interface

- **Reliable split shortcuts on macOS.** Split Right (Cmd+D) and Split Down (Cmd+Shift+D) are now registered as native Terminal menu commands, so macOS no longer intercepts the key combination before VelaTerm receives it.
- **Documents save exactly once per keystroke.** Cmd+S was handled by both the global shortcut and the focused editor, which could write the same file twice in a single keypress.

---

## v0.1.96 — 2026-07-23

### AI agents

- **Trust Codex lifecycle hooks, not terminal guesses.** Modern Codex sessions now use official lifecycle hooks as their only activity source. A `SessionStart` handshake verifies the bridge, missing callbacks are shown as “Status unavailable,” and terminal text or output activity can no longer overwrite working, confirmation or completed states.
- **Fresher Codex usage after every turn.** The Info panel shows the local rollout snapshot immediately, reconciles it with live rate limits, refreshes again after Codex finishes writing its final token snapshot, and ignores late responses from an older session.

### Interface

- **Reliable project-tree targeting on macOS.** Virtual rows no longer depend on compositor transforms, preventing stale WKWebView hit-test coordinates from sending hover, click or drag actions to a different row after scrolling or tree updates.

---

## v0.1.95 — 2026-07-21

### AI agents

- **Kimi Code and Zoo Code join the session tree.** VelaTerm can now launch, resume, install and configure both agents. Kimi uses its official lifecycle hooks for authoritative working, permission and waiting states; Zoo Code keeps a stable task identity and uses terminal detection where external hooks are not available.
- **Live Codex usage refresh.** The Info panel can actively query Codex's app server for current rate limits, while retaining the local rollout snapshot as a compatibility fallback.

### Projects and terminals

- **Open projects with `vela <path>`.** Packaged builds can install a VS Code-style shell command. A second invocation forwards the project to the existing VelaTerm window instead of opening a duplicate app instance.
- **Visible, cancellable Git clones.** Clone Project now reports Git stages, percentage and elapsed time, warns when progress stalls, and can cancel the entire Git process tree without leaving a half-cloned target. Credentials and query tokens are redacted from displayed errors and audit logs.
- **WSL terminals on Windows.** Every installed WSL distribution is detected and offered alongside PowerShell, cmd and Git Bash for plain terminal sessions. Agent sessions remain on the Windows host shell so hooks and executable paths stay reliable.

### Interface and reliability

- **Clearer background-session control.** Background-tab menus now show every session's live state, and the over-limit dialog can end several selected tabs at once.
- **Safer app lifecycle and release notes.** Quitting now confirms before stopping live sessions; Codex lifecycle identity wins over ambiguous rollout scans; and automatic-update notes can be delivered in every bundled interface language.

---

## v0.1.94 — 2026-07-12

### Localization

- **Vietnamese interface.** Tiếng Việt is now available in the language picker and is selected automatically for Vietnamese system locales.

### Browser

- **Faster starts in the built-in browser.** Every browser tab now has one-click shortcuts for ChatGPT, Claude, Gemini and Google. Project and group context menus can also create a permanent browser page directly in that part of the session tree.

### Images and documents

- **Reliable image-path paste on macOS.** When WebKit does not expose a copied image as a file, VelaTerm now reads it from the native clipboard and still uploads it as a file path instead of silently falling through to an agent's native image placeholder. Remote windows always show the image-paste setting, explain why file-path mode is required, and disable the unavailable native option.
- **Paste images into source documents.** The source editor now accepts clipboard images. Saved Markdown documents store them beside the document under `assets/` and insert portable Markdown image syntax; unsaved drafts embed the image data so it is not lost when temporary files are cleaned up.

### Interface

- **Context menus stay visible and target the right item.** Menus opened near the right edge are measured and shifted correctly. Right-clicking a tree node now highlights only the menu target without changing the existing selection, and group menus include a terminal scoped to that group.
- **Cleaner editing and status labels.** Source text no longer renders arrow-like font ligatures for sequences such as HTML comments, usage percentages are explicitly labelled as used, and the host WebView's unrelated native context menu no longer appears behind VelaTerm's own menus.

### Fixed

- **Codex stays in normal terminal history.** Codex sessions launched by VelaTerm now use inline terminal mode, so pressing Esc to interrupt or step back no longer switches terminal screen buffers and jumps the scrollback viewport to the top. Your own Codex configuration is left untouched.

---

## v0.1.93 — 2026-07-11

### Updates

- **See what changed before you install.** When a new version is available, a status-bar chip and a dedicated dialog now show this version's release notes. You can update now, skip this version, keep downloading in the background, or open the installer download manually; progress is shown live and the app restarts to finish. If you skipped several versions, the notes for every one in between are shown together, not just the latest.

### AI agents

- **Codex sessions name themselves.** A Codex session is renamed from your first message the moment you send it — the same way Claude sessions already were — so the tree no longer fills up with "Codex 1", "Codex 2". A name you set by hand is never overwritten.
- **vspawn and vopen now work in Codex too.** The built-in `vspawn`, `vspawn-tree` and `vopen` skills are installed into Codex's skill directory as well as Claude's, so `$vspawn <task>` and `$vopen <file>` work from a Codex session.
- **More reliable Codex resume.** Capturing a Codex conversation for later resume no longer gives up on a fixed timer, so it still works if you pause before typing the first message; and two Codex sessions started in the same folder can no longer end up wired to each other's conversation.
- **Model and context usage for Codex.** The Info panel now shows the current model, context-window usage and the tool in flight for Codex sessions, the same as it already did for Claude, read live from the session's rollout.

### Remote and terminal

- **Rebuilt remote file browser.** The directory picker for remote sessions gains search-as-you-type, jump-to-path (with `~`), Up / Home / Recent navigation, and inline New Folder.
- **Links open on your own machine.** Clicking a link in the terminal — including an agent's login link — now opens in your local browser, from remote windows too.
- **The "reuse remote database" option is tucked away.** It appears only when you Option/Alt-click Connect to Remote; a normal click always connects with an independent database.

### Fixed

- **Tools are found when launched from the Dock.** Starting VelaTerm from the Dock or Finder no longer left it with a stripped-down PATH, so git and other Homebrew-installed tools that agents rely on are located correctly.
- **New terminals open in the right folder.** Creating a terminal from a project or group in the sidebar now opens it in that node's directory, instead of reusing the last active session's folder.

---

## v0.1.92 — 2026-07-09

### Fixed

- **No more false "SSH link lost" warnings.** The tunnel monitor used to treat the exit of the port-forwarding child process as a dropped link, showing the red banner and rebuilding the tunnel. In reality the forwarding listener lives in the ControlMaster process, so forwarding keeps working after the child exits — the terminal stayed perfectly usable while the UI claimed the link was down, and the rebuild would tear down a healthy connection for nothing.

  The link is now checked in two stages: when the child process exits, VelaTerm first probes whether the local forwarding port still has a listener. If it does, nothing happens. Only when the port is gone as well is the link considered dead and rebuilt. The red banner is also debounced — it appears only after the first rebuild attempt fails, so a hiccup that heals within a few seconds no longer flashes a warning.

  Genuine disconnects still recover on their own. If the ControlMaster process is killed or the network drops for an extended period, the tunnel rebuilds automatically; once retries are exhausted the banner switches to "SSH link is down", and Reconnect now restores the session — remote processes are still running and pick up where they left off.

---

## v0.1.91 — 2026-07-09 00:00

**First public release.** Everything below shipped in this version.

### AI agents as first-class citizens

- Built-in support for nine agents — Claude Code, Codex, OpenCode, Copilot CLI, Cursor CLI, Cline, Pi, Antigravity (Gemini CLI) and crush. Pick a type when creating a session and it launches ready to go.
- Agent status is reported, not guessed. VelaTerm injects each vendor's official callback mechanism at launch (hooks for Claude, notify for Codex, a plugin for OpenCode, and so on), so every state change is pushed back immediately. The session tree shows a status dot for working, waiting on you, and finished-but-unseen; the sidebar filters by status and the status bar keeps a live count.
- System notifications fire when an agent needs a permission decision or finishes a task, and clicking one jumps straight to that session. Screen detection acts as a fallback for anything without a callback.
- Conversations survive everything. Each agent's own session id is captured and stored, so closing a session, restarting the app, or restoring an archived session all resume the original conversation — after verifying it still exists. Claude Code, Codex and Pi can also fork the current conversation into a parallel session.
- Sessions spawn sessions. Subtasks become child sessions, spawned by the agent itself or by you, optionally in an isolated git worktree so several agents can work on the same repository at once. A graphical merge dialog brings the branches back together when they are done.
- Missing agents get an install card with a recommended command and one-click install, with automatic path discovery afterwards. A side panel shows Claude and Codex usage quotas, and any conversation can be viewed in place or exported as a full Markdown transcript.

### Session organisation

- A three-level tree — project, group, session — with unlimited group nesting and child sessions beneath sessions. Nodes drag freely and collapse state persists across restarts.
- Any subtree can be archived: hidden into the archive panel without deleting data, restorable at any time, and still able to resume its conversation.
- Global content search (⌘⇧F) is backed by a SQLite FTS5 index and covers both agent transcripts and terminal output, with a result tree on the left, a linked preview on the right, and step-through navigation across sessions.

### A proper terminal, first

- Real PTYs (portable-pty, from wezterm), so vim, htop and the agent TUIs themselves all run exactly as they should.
- Multiple tabs with arbitrary splits — each tab holds its own split tree, divided horizontally or vertically however you like.
- Browser-style tab lifecycle: background tabs stay alive and their processes keep running, the live-tab budget is configurable, and exceeding it retires the oldest inactive session. Closing a tab is what ends a process.
- Typing stays responsive under load, thanks to input-priority scheduling and output frame coalescing — an agent flooding the screen no longer costs you keystrokes.
- In-terminal search (⌘F), session recording and replay, paste or drag images straight to an agent, and free switching between cmd, PowerShell and Git Bash on Windows.

### Beyond the terminal

- Run `vopen <file>` in any session to open a document tab in place, alongside your terminals: Markdown opens as a WYSIWYG editor and exports to vector PDF, images open in the built-in viewer, and source files get syntax highlighting.
- A built-in browser tab can be used as a scratch tab or pinned into the project tree as a permanent node.

### Remote and multi-device

- The desktop app serves the same interface over the web, sharing one live set of sessions. Output streams to every client in real time and any of them can type — desktop and browser see and drive the same terminal.
- End-to-end encryption with per-frame NaCl box, pairing by QR code or link, and per-device management including individual revocation.
- Headless mode: `--serve` runs the same service on a server with no GUI, ready for a browser to connect.
- SSH remote connections put remote machines in your tree. VelaTerm connects directly from the desktop, deploys a slim vela-server on the far side, and remote sessions behave like local ones. The tunnel heals and reconnects on its own.
- Mobile: the service ships a mobile web view, and a native app shell (xterm rendering with native input and an accessory key bar) is available as well.

### Platform and polish

- macOS, Linux and Windows.
- Automatic updates, with notarised macOS builds.
- Light and dark themes follow the system, and running agent sessions are told about the switch through the standard terminal notification (DEC 2031) — TUI colours change instantly, no restart needed.
- English by default, with 10 bundled languages following the system locale.
