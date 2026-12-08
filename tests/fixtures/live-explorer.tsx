import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Explorer } from "@/components/explorer";
import { demo } from "@/lib/demo";
import type { Link } from "@/lib/graph";
import "@/style.css";

declare global {
  interface Window {
    updateRelationships: (links: Link[]) => void;
  }
}

function Fixture() {
  const [links, setLinks] = useState(demo.links);
  window.updateRelationships = setLinks;
  return <Explorer graph={{ ...demo, links }} />;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
