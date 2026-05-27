// src/components/Layout/Sidebar.tsx
import React, { useState } from "react";
import {
  LayoutDashboard,
  ClipboardList,
  ScrollText,
  Users,
  TrainFront,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Loader2,
  Search,
  CloudUpload,
  Images,
  Download,
  FileDown,
  FolderInput,
  Layers,
  ClipboardEdit,
  ListChecks,
  FlaskConical,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { releaseLocksAndSignOut } from "../../lib/rpc";
import { Module } from "../../types";
import ThemeToggle from "../UI/ThemeToggle";
import R2MigrationModal from "../Modals/R2MigrationModal";
import MassImageUploadModal from "../UI/MassImageUploadModal";
import ExportTestDocxModal from "../Modals/ExportTestDocxModal";
import ImportModal from "../Modals/ImportModal";
import ImportModulesModal from "../Modals/ImportModulesModal";
import ImportStepsManualModal from "../Modals/ImportStepsManualModal";
import ImportStepsModal from "../Modals/ImportStepsModal";
import ImportTestsModal from "../Modals/ImportTestsModal";

interface Props {
  activePage: string;
  onNavigate: (page: string, module_name?: string) => void;
  modules: Module[];
}

const BASE_NAV = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "report",    label: "Test Report", Icon: ClipboardList },
];

const ADMIN_NAV = [
  { id: "audit_log", label: "Audit Log", Icon: ScrollText },
  { id: "users",     label: "Users",     Icon: Users },
];

/** Admin toolbar buttons — order: exports first, then imports, then migration utils */
const ADMIN_TOOLS = [
  { key: "exportDocx",        label: "Export Test Docx",        Icon: FileDown       },
  { key: "import",            label: "Import",                  Icon: FolderInput    },
  { key: "importModules",     label: "Import Modules",          Icon: Layers         },
  { key: "importStepsManual", label: "Import Steps (Manual)",   Icon: ClipboardEdit  },
  { key: "importSteps",       label: "Import Steps",            Icon: ListChecks     },
  { key: "importTests",       label: "Import Tests",            Icon: FlaskConical   },
  { key: "massImage",         label: "Mass Image Upload",       Icon: Images         },
  { key: "r2",                label: "R2 Migration",            Icon: CloudUpload    },
];

type ModalKey = typeof ADMIN_TOOLS[number]["key"] | null;

// ── Build info injected by Vite at build time (see vite.config.ts) ──────────
// Falls back to safe defaults so local dev never throws a ReferenceError.
const BUILD_SHA    = (typeof __COMMIT_SHA__  !== "undefined" ? __COMMIT_SHA__  : "local").slice(0, 7);
const BUILD_BRANCH = typeof __CF_BRANCH__    !== "undefined" ? __CF_BRANCH__   : "dev";
const BUILD_TIME   = typeof __BUILD_TIME__   !== "undefined" ? __BUILD_TIME__  : "";
const BUILD_VER    = typeof __APP_VERSION__  !== "undefined" ? __APP_VERSION__ : "";

const Sidebar: React.FC<Props> = ({ activePage, onNavigate, modules }) => {
  const [collapsed,    setCollapsed]    = useState(false);
  const [search,       setSearch]       = useState("");
  const [openModal,    setOpenModal]    = useState<ModalKey>(null);
  const [signingOut,   setSigningOut]   = useState(false);
  const { user, signOut, isLoading } = useAuth();
  const isAdmin = user?.role === "admin";

  const navItems = isAdmin ? [...BASE_NAV, ...ADMIN_NAV] : BASE_NAV;

  const filtered = modules
    .filter((m) => m.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })
    );

  const handleSignOut = async () => {
    setSigningOut(true);
    if (user?.id) await releaseLocksAndSignOut(user.id, signOut);
    else await signOut();
  };

  const handleCollapseToggle = () => {
    setCollapsed((p) => !p);
    setSearch("");
  };

  const close = () => setOpenModal(null);

  // Tooltip shown on the build badge — branch + version + human-readable build time
  const buildTooltip = [
    BUILD_BRANCH && `branch: ${BUILD_BRANCH}`,
    BUILD_VER    && `v${BUILD_VER}`,
    BUILD_TIME   && `built: ${new Date(BUILD_TIME).toLocaleString()}`,
  ].filter(Boolean).join("  ·  ");

  return (
    <>
      <aside
        className={`hidden md:flex flex-col
          bg-bg-nav border-r border-(--border-color)
          [backdrop-filter:blur(var(--glass-blur))_saturate(var(--glass-saturation))_brightness(var(--glass-brightness))]
          [-webkit-backdrop-filter:blur(var(--glass-blur))_saturate(var(--glass-saturation))_brightness(var(--glass-brightness))]
          transition-all duration-300 ${collapsed ? "w-16" : "w-64"}
          h-screen sticky top-0 shrink-0`}
      >
        {/* Header */}
        <div className={`flex items-center px-4 py-4 border-b border-(--border-color)
          ${collapsed ? "justify-center" : "justify-between"}`}>
          {!collapsed && (
            <div className="flex flex-col gap-0.5">
              {/* Logo row */}
              <div className="flex items-center gap-2">
                <TrainFront size={20} className="text-c-brand shrink-0" />
                <span className="font-bold text-t-primary">TestPro</span>
              </div>

              {/* Build badge — admin only, sits just below the logo text */}
              {isAdmin && BUILD_SHA !== "local" && (
                <div
                  title={buildTooltip}
                  className="ml-7 flex items-center gap-1.5 cursor-default select-none"
                >
                  {/* blinking green dot */}
                  <span className="relative flex h-1.5 w-1.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pass opacity-60" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-pass" />
                  </span>
                  <span className="font-mono text-[10px] leading-none text-pass opacity-80 tracking-widest">
                    {BUILD_SHA}
                  </span>
                </div>
              )}

              {/* Local dev label — admin only */}
              {isAdmin && BUILD_SHA === "local" && (
                <div className="ml-7 flex items-center gap-1.5 cursor-default select-none">
                  <span className="relative flex h-1.5 w-1.5 shrink-0">
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-pend" />
                  </span>
                  <span className="font-mono text-[10px] leading-none text-pend opacity-70 tracking-widest">
                    local
                  </span>
                </div>
              )}
            </div>
          )}
          <button
            onClick={handleCollapseToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="w-8 h-8 flex items-center justify-center rounded-lg
              text-t-secondary hover:bg-bg-card hover:text-t-primary transition-colors"
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {/* Module search */}
        {!collapsed && (
          <div className="px-3 pt-3 relative">
            <Search
              size={14}
              className="absolute left-6 top-1/2 -translate-y-[calc(50%-6px)] text-t-muted pointer-events-none"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search modules…"
              className="input text-sm pl-8"
            />
          </div>
        )}

        {/* Nav items */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 flex flex-col gap-1">
          {isLoading ? (
            <div className="flex flex-col gap-1 px-1">
              {[...Array(2)].map((_, i) => (
                <div key={i} className="h-10 rounded-xl bg-bg-card animate-pulse" />
              ))}
            </div>
          ) : (
            navItems.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => onNavigate(id)}
                title={collapsed ? label : undefined}
                aria-label={collapsed ? label : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium
                  transition-colors w-full text-left
                  ${activePage === id
                    ? "bg-c-brand-bg text-c-brand"
                    : "text-t-secondary hover:bg-bg-card hover:text-t-primary"
                  }`}
              >
                <Icon size={16} className="shrink-0" />
                {!collapsed && <span>{label}</span>}
              </button>
            ))
          )}

          {/* Modules list */}
          {!collapsed && filtered.length > 0 && (
            <div className="mt-4">
              <p className="text-xs text-t-muted uppercase tracking-wider px-3 mb-2">
                Modules
              </p>
              {filtered.map((m) => (
                <button
                  key={m.name}
                  onClick={() => onNavigate("module", m.name)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm
                    text-t-secondary hover:bg-bg-card hover:text-t-primary
                    transition-colors w-full text-left shrink-0"
                >
                  <span className="w-2 h-2 rounded-full shrink-0 bg-c-brand" />
                  <span className="truncate">{m.name}</span>
                </button>
              ))}
            </div>
          )}
        </nav>

        {/* Footer */}
        <div className="border-t border-(--border-color) p-3 flex flex-col gap-2">
          {/* Theme toggle + admin tool buttons */}
          <div className={`flex ${collapsed ? "justify-center" : "justify-between"} items-start`}>
            <ThemeToggle />

            {isAdmin && (
              <div className="flex flex-wrap justify-end gap-0.5 max-w-[140px]">
                {ADMIN_TOOLS.map(({ key, label, Icon }) => (
                  <button
                    key={key}
                    onClick={() => setOpenModal(key as ModalKey)}
                    title={label}
                    aria-label={label}
                    className="p-1.5 text-t-muted hover:text-c-brand hover:bg-bg-card rounded-lg transition-colors"
                  >
                    <Icon size={15} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* User row */}
          {!isLoading &&
            (!collapsed ? (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-c-brand flex items-center justify-center
                  text-sm font-bold text-t-primary shrink-0">
                  {(user?.display_name || user?.email || "U")[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-t-primary truncate">
                    {user?.display_name || user?.email}
                  </p>
                  <span className={isAdmin ? "badge-admin" : "badge-tester"}>
                    {user?.role}
                  </span>
                </div>
                <button
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  disabled={signingOut}
                  className="p-1.5 text-t-muted hover:text-fail hover:bg-bg-card rounded-lg transition-colors disabled:opacity-50 disabled:pointer-events-none"
                >
                  {signingOut ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
                </button>
              </div>
            ) : (
              <button
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                disabled={signingOut}
                className="w-full flex justify-center p-1.5 rounded-lg text-t-muted hover:text-fail hover:bg-bg-card transition-colors disabled:opacity-50 disabled:pointer-events-none"
              >
                {signingOut ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
              </button>
            ))}
        </div>
      </aside>

      {/* ── Modals ───────────────────────────────────────────── */}
      {openModal === "r2"                && <R2MigrationModal        onClose={close} onBack={close} />}
      {openModal === "massImage"         && <MassImageUploadModal     onClose={close} onBack={close} />}
      {openModal === "exportDocx"        && <ExportTestDocxModal      onClose={close} />}
      {openModal === "import"            && <ImportModal              onClose={close} />}
      {openModal === "importModules"     && <ImportModulesModal       onClose={close} onBack={close} />}
      {openModal === "importStepsManual" && <ImportStepsManualModal   onClose={close} onBack={close} />}
      {openModal === "importSteps"       && <ImportStepsModal         onClose={close} onBack={close} />}
      {openModal === "importTests"       && <ImportTestsModal         onClose={close} onBack={close} />}
    </>
  );
};

export default Sidebar;