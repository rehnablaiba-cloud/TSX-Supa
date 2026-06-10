// src/components/Layout/MobileNav.tsx
// iOS 26 Liquid Glass design + GSAP animations

import React, { useLayoutEffect, useRef, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import {
  Package,
  FlaskConical,
  Hash,
  FolderOpen,
  Palette,
  Sun,
  Moon,
  LogOut,
  Loader2,
  Users,
  ScrollText,
  MoreHorizontal,
  LayoutDashboard,
  ClipboardList,
  FileText,
  CloudUpload,
  Images,
  Upload,
  UserRound,
} from "lucide-react";
import gsap from "gsap";

import ThemeEditor from "../ThemeEditor/ThemeEditorPanel";
import type { ModuleOption } from "../../types";
import { releaseLocksAndSignOut, fetchModuleOptions } from "../../lib/rpc.ts";

import ImportModulesModal from "../Modals/ImportModulesModal";
import ImportTestsModal from "../Modals/ImportTestsModal";
import ImportStepsModal from "../Modals/ImportStepsModal";
import ImportStepsManualModal from "../Modals/ImportStepsManualModal";
import ExportTestDocxModal from "../Modals/ExportTestDocxModal";
import R2MigrationModal from "../Modals/R2MigrationModal";
import MassImageUploadModal from "../UI/MassImageUploadModal";

interface Props {
  activePage: string;
  onNavigate: (page: string, module_name?: string) => void;
}

type ActiveModal =
  | "modules"
  | "tests"
  | "steps-csv"
  | "steps-manual"
  | "test-docx"
  | "theme"
  | "r2"
  | "mass-image"
  | null;

// ─── Build info ───────────────────────────────────────────────────────────────
const BUILD_SHA    = (typeof __COMMIT_SHA__  !== "undefined" ? __COMMIT_SHA__  : "local").slice(0, 7);
const BUILD_BRANCH = typeof __CF_BRANCH__    !== "undefined" ? __CF_BRANCH__   : "dev";
const BUILD_TIME   = typeof __BUILD_TIME__   !== "undefined" ? __BUILD_TIME__  : "";
const BUILD_VER    = typeof __APP_VERSION__  !== "undefined" ? __APP_VERSION__ : "";

const MobileNav: React.FC<Props> = ({ activePage, onNavigate }) => {
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();

  const [activeModal, setModal] = useState<ActiveModal>(null);
  const [modules, setModules]   = useState<ModuleOption[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const navRef      = useRef<HTMLElement>(null);
  const moreRef     = useRef<HTMLDivElement>(null);
  const userPopRef  = useRef<HTMLDivElement>(null);
  const itemRefs    = useRef<(HTMLButtonElement | null)[]>([]);

  const isAdmin      = user?.role === "admin";
  const avatarLetter = (user?.display_name || user?.email || "U")[0].toUpperCase();
  const displayName  = user?.display_name || user?.email || "User";

  useEffect(() => {
    fetchModuleOptions().then(setModules).catch(() => {});
  }, []);

  // ── Nav entrance ─────────────────────────────────────────────────────────
  useLayoutEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(el,
        { y: 80, opacity: 0, scale: 0.92 },
        { y: 0, opacity: 1, scale: 1, duration: 0.65, ease: "back.out(1.4)", delay: 0.1 }
      );
    });
    return () => ctx.revert();
  }, []);

  // ── Outside-click: close both trays ──────────────────────────────────────
  useEffect(() => {
    if (!moreOpen && !userOpen) return;
    const handle = () => { setMoreOpen(false); setUserOpen(false); };
    document.addEventListener("click", handle);
    return () => document.removeEventListener("click", handle);
  }, [moreOpen, userOpen]);

  // ── More tray animation ───────────────────────────────────────────────────
  useLayoutEffect(() => {
    const el = moreRef.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      if (moreOpen) {
        gsap.set(el, { display: "flex" });
        gsap.fromTo(el,
          { opacity: 0, scale: 0.92, y: 8 },
          { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: "back.out(1.4)" }
        );
        gsap.fromTo(el.querySelectorAll(".more-item"),
          { opacity: 0, scale: 0.85 },
          { opacity: 1, scale: 1, duration: 0.25, stagger: 0.02, ease: "back.out(1.4)", delay: 0.08 }
        );
      } else {
        gsap.to(el, {
          opacity: 0, scale: 0.95, y: 8, duration: 0.2, ease: "power2.in",
          onComplete: () => { gsap.set(el, { display: "none" }); },
        });
      }
    });
    return () => ctx.revert();
  }, [moreOpen]);

  // ── User popup animation ──────────────────────────────────────────────────
  useLayoutEffect(() => {
    const el = userPopRef.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      if (userOpen) {
        gsap.set(el, { display: "flex" });
        gsap.fromTo(el,
          { opacity: 0, scale: 0.9, y: 12, filter: "blur(6px)" },
          { opacity: 1, scale: 1,   y: 0,  filter: "blur(0px)", duration: 0.32, ease: "back.out(1.8)" }
        );
      } else {
        gsap.to(el, {
          opacity: 0, scale: 0.94, y: 6, filter: "blur(4px)",
          duration: 0.18, ease: "power2.in",
          onComplete: () => { gsap.set(el, { display: "none" }); },
        });
      }
    });
    return () => ctx.revert();
  }, [userOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    if (user?.id) await releaseLocksAndSignOut(user.id, signOut);
    else await signOut();
  };

  const handleNavPress = (el: HTMLButtonElement | null, id: string, moduleName?: string) => {
    if (!el) return;
    gsap.timeline({ overwrite: true })
      .to(el, { scale: 0.82, duration: 0.1, ease: "power2.in" })
      .to(el, { scale: 1.08, duration: 0.18, ease: "back.out(2)" })
      .to(el, { scale: 1,    duration: 0.14, ease: "power2.out" });
    onNavigate(id, moduleName);
  };

  const close = () => setModal(null);

  // ── Build allNavItems with avatar truly centred ───────────────────────────
  // Collect every non-avatar item, split at midpoint, insert avatar in between.
  const baseItems = [
    { id: "dashboard", label: "Home",   icon: <LayoutDashboard size={19} /> },
    { id: "report",    label: "Report", icon: <ClipboardList   size={19} /> },
  ];
  const endItems = [
    ...(modules.length > 0
      ? [{ id: "__module__", label: "Module", icon: <FolderOpen    size={19} /> }]
      : []),
    { id: "__more__", label: "More", icon: <MoreHorizontal size={19} /> },
  ];

  const allOther = [...baseItems, ...endItems];
  const mid      = Math.floor(allOther.length / 2);
  const allNavItems = [
    ...allOther.slice(0, mid),
    { id: "__user__", label: "", icon: null },
    ...allOther.slice(mid),
  ];

  // ── Shared tray-button styles ─────────────────────────────────────────────
  const trayBtn =
    "more-item flex flex-col items-center justify-center gap-1 p-2 rounded-xl " +
    "transition-all duration-200 hover:bg-[color-mix(in_srgb,var(--bg-surface)_5%,transparent)] active:scale-90";
  const trayIcon    = "w-10 h-10 rounded-xl flex items-center justify-center";
  const trayIconBg  = { background: "color-mix(in srgb, var(--bg-card) 50%, transparent)" };
  const trayLabel   = "text-[9px] font-medium text-t-muted leading-tight text-center";

  const buildTooltip = [
    BUILD_BRANCH && `branch: ${BUILD_BRANCH}`,
    BUILD_VER    && `v${BUILD_VER}`,
    BUILD_TIME   && `built: ${new Date(BUILD_TIME).toLocaleString()}`,
  ].filter(Boolean).join("  ·  ");

  return (
    <>
      {/* ── User popup ─────────────────────────────────────────────────────── */}
      <div
        ref={userPopRef}
        className="fixed left-1/2 -translate-x-1/2 z-[72] md:hidden glass-frost flex-col"
        style={{
          bottom: "calc(76px + env(safe-area-inset-bottom, 0px))",
          display: "none",
          width: 220,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute inset-0 rounded-2xl backdrop-dim -z-10" />

        {/* Header */}
        <div className="px-4 pt-5 pb-4 flex flex-col items-center gap-2.5">
          {/* Avatar — solid brand, works in light + dark */}
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-[15px] font-bold text-white shrink-0"
            style={{ background: "var(--color-brand)" }}
          >
            {avatarLetter}
          </div>

          <div className="flex flex-col items-center gap-1">
            <span className="text-[13px] font-semibold text-t-primary leading-snug text-center">
              {displayName}
            </span>
            <span className={isAdmin ? "badge-admin" : "badge-tester"}>
              {user?.role}
            </span>
          </div>
        </div>

        {/* Divider */}
        <div
          className="h-px"
          style={{ background: "color-mix(in srgb, var(--border-color) 50%, transparent)" }}
        />

        {/* Actions — centered */}
        <div className="py-1">
          <button
            onClick={() => { handleSignOut(); setUserOpen(false); }}
            disabled={signingOut}
            className="flex items-center justify-center gap-2.5 w-full px-4 py-2.5
              transition-colors duration-150 hover:bg-fail/8 active:bg-fail/12
              disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="text-fail/75">
              {signingOut ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
            </span>
            <span className="text-xs font-medium text-fail/80">
              {signingOut ? "Signing out…" : "Sign out"}
            </span>
          </button>
        </div>

        {/* Build info footer — admin only */}
        {isAdmin && BUILD_SHA !== "local" && (
          <>
            <div
              className="mx-0 h-px"
              style={{ background: "color-mix(in srgb, var(--border-color) 35%, transparent)" }}
            />
            <div className="px-4 py-2 flex items-center gap-2" title={buildTooltip}>
              <span className="relative flex h-1.5 w-1.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pass opacity-50" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-pass" />
              </span>
              <span className="font-mono text-[9px] text-pass opacity-70 tracking-widest select-none">
                {BUILD_SHA}
              </span>
              {BUILD_BRANCH && (
                <>
                  <span className="text-[9px] text-t-muted opacity-25">·</span>
                  <span className="font-mono text-[9px] text-t-muted opacity-45 tracking-wide select-none">
                    {BUILD_BRANCH}
                  </span>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── More tray ──────────────────────────────────────────────────────── */}
      <div
        ref={moreRef}
        className="fixed left-1/2 -translate-x-1/2 z-[70] md:hidden glass-frost p-3 flex flex-col"
        style={{
          bottom: "calc(76px + env(safe-area-inset-bottom, 0px))",
          width: "calc(100% - 32px)",
          maxWidth: 420,
          display: "none",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute inset-0 rounded-2xl backdrop-dim -z-10" />

        <div className="flex flex-wrap justify-center gap-x-2 gap-y-3">
          {/* Theme toggle */}
          <button
            onClick={() => { setTheme(theme === "dark" ? "light" : "dark"); setMoreOpen(false); }}
            className={trayBtn}
            style={{ width: 72 }}
          >
            <div className={trayIcon} style={trayIconBg}>
              <span className="text-t-secondary">
                {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
              </span>
            </div>
            <span className={trayLabel}>{theme === "dark" ? "Light" : "Dark"}</span>
          </button>

          {/* Theme Editor */}
          <button onClick={() => { setModal("theme"); setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
            <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><Palette size={16} /></span></div>
            <span className={trayLabel}>Theme</span>
          </button>

          {isAdmin && (
            <>
              <button onClick={() => { onNavigate("users");     setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
                <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><Users      size={16} /></span></div>
                <span className={trayLabel}>Users</span>
              </button>
              <button onClick={() => { onNavigate("audit_log"); setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
                <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><ScrollText size={16} /></span></div>
                <span className={trayLabel}>Audit</span>
              </button>
              <button onClick={() => { setModal("test-docx");    setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
                <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><FileText    size={16} /></span></div>
                <span className={trayLabel}>DOCX</span>
              </button>
              <button onClick={() => { setModal("modules");      setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
                <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><Package     size={16} /></span></div>
                <span className={trayLabel}>Modules</span>
              </button>
              <button onClick={() => { setModal("tests");        setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
                <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><FlaskConical size={16} /></span></div>
                <span className={trayLabel}>Tests</span>
              </button>
              <button onClick={() => { setModal("steps-csv");    setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
                <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><Upload      size={16} /></span></div>
                <span className={trayLabel}>Import</span>
              </button>
              <button onClick={() => { setModal("steps-manual"); setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
                <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><Hash        size={16} /></span></div>
                <span className={trayLabel}>Steps</span>
              </button>
              <button onClick={() => { setModal("mass-image");   setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
                <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><Images      size={16} /></span></div>
                <span className={trayLabel}>Images</span>
              </button>
              <button onClick={() => { setModal("r2");           setMoreOpen(false); }} className={trayBtn} style={{ width: 72 }}>
                <div className={trayIcon} style={trayIconBg}><span className="text-t-secondary"><CloudUpload size={16} /></span></div>
                <span className={trayLabel}>R2</span>
              </button>
            </>
          )}
        </div>

        {/* Build badge */}
        {isAdmin && (
          <div className="mt-auto pt-2.5 border-t border-white/5 flex items-center justify-center gap-2">
            {BUILD_SHA !== "local" ? (
              <>
                <span className="relative flex h-1.5 w-1.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pass opacity-50" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-pass" />
                </span>
                <span className="font-mono text-[9px] text-pass opacity-75 tracking-widest select-none cursor-default" title={buildTooltip}>
                  {BUILD_SHA}
                </span>
                {BUILD_BRANCH && (
                  <>
                    <span className="text-[9px] text-t-muted opacity-30">·</span>
                    <span className="text-[9px] text-t-muted opacity-50 font-mono tracking-wide select-none">{BUILD_BRANCH}</span>
                  </>
                )}
              </>
            ) : (
              <>
                <span className="relative flex h-1.5 w-1.5 shrink-0">
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-pend" />
                </span>
                <span className="font-mono text-[9px] text-pend opacity-60 tracking-widest select-none">local dev</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* ── Nav bar ────────────────────────────────────────────────────────── */}
      <nav
        ref={navRef}
        className="fixed bottom-2 left-1/2 -translate-x-1/2 z-[62] md:hidden glass-frost rounded-[26px] flex items-center px-2 py-2 gap-1"
        style={{
          width: "calc(100% - 32px)",
          maxWidth: 420,
          marginBottom: "env(safe-area-inset-bottom, 0px)",
          display: activeModal !== null ? "none" : undefined,
        }}
      >
        <div className="absolute inset-0 rounded-[26px] backdrop-dim -z-10" />

        {allNavItems.map((item, i) => {
          const isMore   = item.id === "__more__";
          const isModule = item.id === "__module__";
          const isUser   = item.id === "__user__";
          const isActive = !isMore && !isUser &&
            (item.id === activePage || (isModule && activePage === "module"));
          const highlighted = isActive || (moreOpen && isMore);

          // ── Avatar button ────────────────────────────────────────────────
          if (isUser) {
            return (
              <button
                key="__user__"
                ref={(el) => { itemRefs.current[i] = el; }}
                onClick={(e) => { e.stopPropagation(); setMoreOpen(false); setUserOpen((p) => !p); }}
                className="relative flex flex-col items-center justify-center gap-0.5 flex-1 py-2 px-1 rounded-[18px] transition-all duration-200"
                style={
                  userOpen
                    ? {
                        background: "color-mix(in srgb, var(--color-brand) 16%, transparent)",
                        boxShadow:  "0 0 14px color-mix(in srgb, var(--color-brand) 22%, transparent)",
                      }
                    : undefined
                }
              >
                {userOpen && (
                  <span
                    className="absolute bottom-1 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full"
                    style={{ background: "var(--color-brand)", boxShadow: "0 0 8px var(--color-brand)" }}
                  />
                )}
                <span
                  className="transition-colors duration-200"
                  style={{
                    color:   userOpen ? "var(--color-brand)" : "var(--text-secondary)",
                    opacity: userOpen ? 1 : 0.75,
                  }}
                >
                  <UserRound size={19} />
                </span>
                <span
                  className="text-[9.5px] font-semibold tracking-wide transition-colors duration-200 truncate max-w-full px-1"
                  style={{
                    color:   userOpen ? "var(--color-brand)" : "var(--text-secondary)",
                    opacity: userOpen ? 1 : 0.65,
                  }}
                >
                  {(user?.display_name || user?.email || "Me").split(/[\s@]/)[0]}
                </span>
              </button>
            );
          }

          // ── Standard button ──────────────────────────────────────────────
          return (
            <button
              key={item.id}
              ref={(el) => { itemRefs.current[i] = el; }}
              onClick={(e) => {
                if (isMore) {
                  e.stopPropagation();
                  setUserOpen(false);
                  setMoreOpen((p) => !p);
                  return;
                }
                if (isModule && modules[0]) {
                  handleNavPress(itemRefs.current[i], "module", modules[0].name);
                  return;
                }
                handleNavPress(itemRefs.current[i], item.id);
              }}
              className="relative flex flex-col items-center justify-center gap-0.5 flex-1 py-2 px-1 rounded-[18px] transition-all duration-200"
              style={
                isActive
                  ? {
                      background: "color-mix(in srgb, var(--color-brand) 16%, transparent)",
                      boxShadow:  "0 0 14px color-mix(in srgb, var(--color-brand) 22%, transparent)",
                    }
                  : undefined
              }
            >
              {isActive && (
                <span
                  className="absolute bottom-1 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full"
                  style={{ background: "var(--color-brand)", boxShadow: "0 0 8px var(--color-brand)" }}
                />
              )}
              <span
                className="transition-colors duration-200"
                style={{ color: highlighted ? "var(--color-brand)" : "var(--text-secondary)", opacity: highlighted ? 1 : 0.75 }}
              >
                {item.icon}
              </span>
              <span
                className="text-[9.5px] font-semibold tracking-wide transition-colors duration-200"
                style={{ color: highlighted ? "var(--color-brand)" : "var(--text-secondary)", opacity: highlighted ? 1 : 0.65 }}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ── Modals ─────────────────────────────────────────────────────────── */}
      {activeModal === "test-docx"    && <ExportTestDocxModal    onClose={close} />}
      {activeModal === "modules"      && <ImportModulesModal     onClose={close} onBack={close} />}
      {activeModal === "tests"        && <ImportTestsModal       onClose={close} onBack={close} />}
      {activeModal === "steps-csv"    && <ImportStepsModal       onClose={close} onBack={close} />}
      {activeModal === "steps-manual" && <ImportStepsManualModal onClose={close} onBack={close} />}
      {activeModal === "theme"        && <ThemeEditor            onClose={close} />}
      {activeModal === "r2"           && <R2MigrationModal       onClose={close} onBack={close} />}
      {activeModal === "mass-image"   && <MassImageUploadModal   onClose={close} onBack={close} />}
    </>
  );
};

export default MobileNav;