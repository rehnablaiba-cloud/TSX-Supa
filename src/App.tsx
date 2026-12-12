// src/App.tsx
//
// CHANGES FROM PREVIOUS VERSION:
//   - All heavy page components converted to React.lazy() + Suspense
//     → Dashboard, ModuleDashboard, TestExecution, TestReport,
//       UsersPanel, AuditLog
//   - Critical/always-visible components remain static imports
//     → LoginPage, Sidebar, MobileNav, Spinner, SessionLog,
//       SessionManager, AppShell (these are needed on first render)
//   - PageSkeleton added as the Suspense fallback (matches app bg,
//     avoids layout shift)
//   - Everything else (navigation, query, realtime, install prompt)
//     is unchanged
//
import React, { lazy, Suspense, useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { SessionLogProvider, useSessionLog } from "./context/SessionLogContext";
import { ActiveLockProvider } from "./context/ActiveLockContext";
import AppShell from "./components/AppShell";

// ── Critical: always needed on first render — static imports ──────────────────
import SessionLog from "./components/DevTools/SessionLog";
import SessionManager from "./components/UI/SessionManager";
import LoginPage from "./components/Auth/LoginPage";
import SignupPage from "./components/Auth/SignupPage";
import ResetPasswordPage from "./components/Auth/ResetPasswordPage";
import Sidebar from "./components/Layout/Sidebar";
import MobileNav from "./components/Layout/MobileNav";
import Spinner from "./components/UI/Spinner";

// ── Pages: lazy-loaded per route — each becomes its own JS chunk ──────────────
const Dashboard      = lazy(() => import("./components/Dashboard/Dashboard"));
const ModuleDashboard = lazy(() => import("./components/ModuleDashboard/ModuleDashboard"));
const TestExecution  = lazy(() => import("./components/TestExecution"));
const TestReport     = lazy(() => import("./components/TestReport/TestReport"));
const UsersPanel     = lazy(() => import("./components/Users/UsersPanel"));
const AuditLog       = lazy(() => import("./components/AuditLog/AuditLog"));

import { supabase } from "./supabase";
import { fetchModuleOptions } from "./lib/rpc";
import { QK, STALE, GC } from "./lib/queryClient";
import { Module } from "./types";


type Page =
  | "dashboard"
  | "module"
  | "execution"
  | "report"
  | "users"
  | "audit_log";


// ─── PageSkeleton ─────────────────────────────────────────────────────────────
// Shown while a lazy chunk is downloading. Matches app background so there's
// no flash. Kept lightweight — no dependencies.

const PageSkeleton: React.FC = () => (
  <div className="flex-1 flex items-center justify-center bg-bg-base min-h-screen">
    <Spinner size={36} />
  </div>
);


// ─── AppInner ─────────────────────────────────────────────────────────────────


const AppInner: React.FC = () => {
  const { isLoading: authLoading, isAuthenticated, user } = useAuth();
  const { log }     = useSessionLog();
  const queryClient = useQueryClient();

  const [showSignup, setShowSignup]                   = useState(false);
  const [showReset, setShowReset]                     = useState(false);
  const [page, setPage]                               = useState<Page>("dashboard");
  const [selectedmodule_name, setSelectedmodule_name] = useState<string | null>(null);
  const [selectedTestId, setSelectedTestId]           = useState<string | null>(null);
  const [installPrompt, setInstallPrompt]             = useState<any>(null);
  const [showInstall, setShowInstall]                 = useState(false);


  // ── Install prompt ──────────────────────────────────────────────────────
  useEffect(() => {
    if ((window as any).__installPrompt) {
      setInstallPrompt((window as any).__installPrompt);
      setShowInstall(true);
    }
    const handler = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
      setShowInstall(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);


  // ── Password recovery detection ─────────────────────────────────────────
  useEffect(() => {
    // Detect reused/expired recovery link — Supabase redirects with error hash
    // e.g. #error=access_denied&error_code=otp_expired&type=recovery
    // PASSWORD_RECOVERY never fires in this case, so we must detect it manually
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("error") && hash.get("type") === "recovery") {
      setShowReset(true);
      window.history.replaceState(null, "", window.location.pathname);
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setShowReset(true);
    });
    return () => subscription.unsubscribe();
  }, []);


  const handleInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") setShowInstall(false);
  };


  const isAdmin = user?.role === "admin";


  // ── Auth log ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;
    log(
      "success",
      "auth",
      `Signed in as ${user?.email ?? "unknown"} (${user?.role ?? "?"})`
    );
  }, [isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps


  // ── Modules — useQuery ──────────────────────────────────────────────────
  const modulesQuery = useQuery({
    queryKey:  QK.moduleOptions(),
    queryFn:   fetchModuleOptions,
    enabled:   isAuthenticated,
    staleTime: STALE.modules,
    gcTime:    GC.modules,
  });

  const modules = (modulesQuery.data ?? []) as unknown as Module[];


  // ── Realtime — modules table ────────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;

    const channel = supabase
      .channel("modules_realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "modules" },
        (payload) => {
          log("info", "realtime", `modules → ${payload.eventType}`);
          queryClient.invalidateQueries({ queryKey: QK.moduleOptions() });
        }
      )
      .subscribe((status) => {
        log(
          status === "SUBSCRIBED" ? "success" : "warn",
          "realtime",
          `modules_realtime channel: ${status}`
        );
      });

    return () => { supabase.removeChannel(channel); };
  }, [isAuthenticated, queryClient]); // eslint-disable-line react-hooks/exhaustive-deps


  // Android hardware back: do not bypass the execution controller or its save/lock path.
  useEffect(() => {
    const handler = () => {
      if (page === "execution") {
        window.alert("Use the in-app test controls to leave execution safely.");
      } else if (showSignup) setShowSignup(false);
      else if (showReset) setShowReset(false);
      else if (page !== "dashboard") setPage("dashboard");
    };
    window.addEventListener("testpro-native-back",handler);
    return ()=>window.removeEventListener("testpro-native-back",handler);
  }, [page,showSignup,showReset]);

  // ── Auth gate ───────────────────────────────────────────────────────────
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-base">
        <Spinner size={48} />
      </div>
    );
  }

  if (showReset) return <ResetPasswordPage onDone={() => setShowReset(false)} />;

  if (!isAuthenticated) {
    return showSignup
      ? <SignupPage onBack={() => setShowSignup(false)} />
      : <LoginPage onRequestAccess={() => setShowSignup(true)} />;
  }


  // ── Navigation ──────────────────────────────────────────────────────────
  const selectedModule = modules.find((m) => m.name === selectedmodule_name);

  const navigate = (p: string, module_name?: string) => {
    if (p === "module" && module_name) {
      setSelectedmodule_name(module_name);
      setPage("module");
      log("info", "nav", `Navigate → module: ${module_name}`);
    } else {
      if (p === "report") setSelectedTestId(null);
      setPage(p as Page);
      log("info", "nav", `Navigate → ${p}`);
    }
  };

  const navigateToReport = (testId: string) => {
    setSelectedTestId(testId);
    setPage("report");
    log("info", "nav", `Navigate → report: ${testId}`);
  };


  // ── Page renderer ───────────────────────────────────────────────────────
  // Suspense wraps the switch so the fallback covers the full content area
  // while the lazy chunk downloads. The skeleton matches bg-bg-base so
  // there's no colour flash between the shell and the page content.

  const renderPage = () => {
    switch (page) {
      case "dashboard":
        return <Dashboard onNavigate={navigate} />;

      case "module":
        return selectedModule ? (
          <ModuleDashboard
            module_name={selectedModule.name}
            onBack={() => {
              setPage("dashboard");
              log("info", "nav", "Back → dashboard");
            }}
            onExecute={(mtId) => {
              setSelectedTestId(mtId);
              setPage("execution");
              log("info", "nav", `Execute test: ${mtId}`);
            }}
            onViewReport={navigateToReport}
          />
        ) : (
          <Dashboard onNavigate={navigate} />
        );

      case "execution":
        return selectedModule && selectedTestId ? (
          <TestExecution
            module_name={selectedModule.name}
            initialmodule_test_id={selectedTestId}
            isAdmin={isAdmin}
            onBack={() => {
              setPage("module");
              log("info", "nav", "Back → module");
            }}
          />
        ) : (
          <Dashboard onNavigate={navigate} />
        );

      case "report":
        return <TestReport />;

      case "users":
        return <UsersPanel />;

      case "audit_log":
        return <AuditLog />;

      default:
        return <Dashboard onNavigate={navigate} />;
    }
  };


  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <SessionManager>
      <div className="flex min-h-screen bg-bg-base">
        <Sidebar activePage={page} onNavigate={navigate} modules={modules} />
        <main className="flex-1 flex flex-col overflow-hidden min-w-0">
          <Suspense fallback={<PageSkeleton />}>
            {renderPage()}
          </Suspense>
        </main>
        <MobileNav
          activePage={page}
          onNavigate={(p) => {
            if (p === "report")    setSelectedTestId(null);
            if (p === "audit_log") setSelectedTestId(null);
            navigate(p);
          }}
        />
        {showInstall && (
          <button
            onClick={handleInstall}
            title="Install TestPro as an app"
            className="fixed bottom-20 right-4 z-50 flex items-center gap-1.5
              px-2.5 py-1.5 rounded-lg text-[11px] font-semibold
              bg-bg-surface border border-(--border-color)
              text-t-secondary hover:text-t-primary hover:border-(--color-brand)
              shadow-lg transition-colors"
          >
            📲 Install
          </button>
        )}
      </div>
      <SessionLog />
    </SessionManager>
  );
};


// ─── Root ─────────────────────────────────────────────────────────────────────
const App: React.FC = () => (
  <ThemeProvider>
    <SessionLogProvider>
      <ActiveLockProvider>
        <AppShell>
          <AppInner />
        </AppShell>
      </ActiveLockProvider>
    </SessionLogProvider>
  </ThemeProvider>
);


export default App;