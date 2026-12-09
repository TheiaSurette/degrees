import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Network } from "lucide-react";
import { Explorer } from "./components/explorer";
import { demo, largeDemo } from "./lib/demo";
import { community } from "./community";
import "@fontsource-variable/manrope/wght.css";
import "@fontsource-variable/dm-sans/wght.css";
import "./style.css";
const params = new URLSearchParams(location.search);
const member = params.has("members");
const MemberApp = lazy(() => import("./components/member-app"));
document.documentElement.style.setProperty("--brand", community.accent);
document.title = community.name + " · Network explorer";
createRoot(document.getElementById("root")!).render(
  <>
    <nav className="app-nav" aria-label="Main navigation">
      <div className="wordmark">
        <Network />
        {community.name}
      </div>
      <div className="nav-links" id="app-nav-links">
        {!member && <span className="demo-label">Demo</span>}
        <a href={member ? "/" : "/?members"}>
          {member ? "Explore demo" : "Member sign-in"}
        </a>
      </div>
    </nav>
    {member ? (
      <Suspense fallback={<main>Loading…</main>}>
        <MemberApp />
      </Suspense>
    ) : (
      <Explorer
        graph={params.get("demo") === "small" ? demo : largeDemo}
        isDemo
      />
    )}
  </>,
);
