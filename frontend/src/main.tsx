import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles.css";

const ToolWindowApp = lazy(() =>
  import("./components/ToolWindowApp").then((m) => ({ default: m.ToolWindowApp }))
);

// The desktop app gives each launch a secret token (in a <meta> tag of index.html). Send it with
// every same-origin API call so that other web pages cannot use the local statistics server.
const apiToken =
  document.querySelector<HTMLMetaElement>('meta[name="sixsigma-token"]')?.content ??
  document.querySelector<HTMLMetaElement>('meta[name="qualilab-token"]')?.content;
if (apiToken) {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const sameOriginApi = url.startsWith("/api/") || url.startsWith(`${window.location.origin}/api/`);
    if (!sameOriginApi) return nativeFetch(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set("X-SixSigma-Token", apiToken);
    return nativeFetch(input, { ...init, headers });
  };
}

const isPopoutWindow = new URLSearchParams(window.location.search).has("popout");

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isPopoutWindow ? (
      <Suspense fallback={null}>
        <ToolWindowApp />
      </Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>
);
