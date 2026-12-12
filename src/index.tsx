// src/index.tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import App from "./App";
import "./index.css";

(window as any).__installPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  (window as any).__installPrompt = e;
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </React.StrictMode>
);

// Native-only offline warning. Never imply that unconfirmed test writes are saved.
if (process.env.NODE_ENV !== "test") {
 const onlineBanner = document.createElement("div");
 onlineBanner.setAttribute("role","status");
 onlineBanner.textContent="Offline — results are not confirmed until saved online";
 Object.assign(onlineBanner.style,{position:"fixed",top:"0",left:"0",right:"0",zIndex:"9999",padding:"8px 12px",textAlign:"center",fontSize:"12px",fontWeight:"600",background:"#92400e",color:"#fff",pointerEvents:"none"});
 const update=()=>{if((window as any).TestProNative)onlineBanner.style.display=navigator.onLine?"none":"block";else onlineBanner.style.display="none";};
 update();document.body.appendChild(onlineBanner);window.addEventListener("online",update);window.addEventListener("offline",update);
}
