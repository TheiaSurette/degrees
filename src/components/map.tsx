import cytoscape from "cytoscape";
import { useEffect, useRef } from "react";
import type { Person, Link } from "@/lib/graph";
import { community } from "@/community";
export function NetworkMap({
  people,
  links,
  origin,
  onSelect,
}: {
  people: Person[];
  links: Link[];
  origin: string;
  onSelect: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  useEffect(() => {
    if (!host.current) return;
    const others = people.filter((p) => p.id !== origin);
    const cy = cytoscape({
      container: host.current,
      autoungrabify: true,
      userZoomingEnabled: false,
      userPanningEnabled: false,
      layout: { name: "preset" },
      elements: [
        ...people.map((p) => {
          const i = others.indexOf(p),
            angle =
              (i * 2 * Math.PI) / Math.max(1, others.length) - Math.PI / 4;
          return {
            data: { id: p.id, label: p.name },
            position:
              p.id === origin
                ? { x: 0, y: 0 }
                : { x: Math.cos(angle) * 235, y: Math.sin(angle) * 144 },
            classes: p.id === origin ? "origin" : "",
          };
        }),
        ...links.map((e) => ({
          classes: e.a !== origin && e.b !== origin ? "neighbor-link" : "",
          data: {
            id: "edge-" + e.a + "-" + e.b,
            source: e.a,
            target: e.b,
            label: e.labels.join(" · "),
          },
        })),
      ],
      style: [
        {
          selector: "node",
          style: {
            width: 22,
            height: 22,
            "background-color": "#a3c6bf",
            "border-color": "#315f5a",
            "border-width": 2,
            label: "data(label)",
            "font-family": "sans-serif",
            "font-size": 14,
            "font-weight": 600,
            color: "#1c3643",
            "text-valign": "bottom",
            "text-margin-y": 7,
            "text-background-color": "#f4f8f6",
            "text-background-opacity": 1,
            "text-background-padding": "3px",
          },
        },
        {
          selector: ".origin",
          style: {
            width: 34,
            height: 34,
            "background-color": community.accent,
            "border-width": 5,
            "border-color": "#b5dbbb",
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.5,
            "line-color": "#97aaa6",
            label: "data(label)",
            "font-family": "sans-serif",
            "font-size": 11,
            color: "#455c55",
            "text-background-color": "#f4f8f6",
            "text-background-opacity": 1,
            "text-background-padding": "3px",
            "text-rotation": "autorotate",
            "curve-style": "straight",
          },
        },
        {
          selector: "edge.neighbor-link",
          style: {
            "curve-style": "unbundled-bezier",
            "control-point-distances": [125],
            "control-point-weights": [0.5],
          },
        },
      ],
    });
    cy.on("tap", "node", (e) => select.current(e.target.id()));
    const fit = () => {
      cy.resize();
      // The origin is at (0, 0). Fit bounds symmetrically around it.
      const box = cy.elements().boundingBox();
      const width = Math.max(1, Math.abs(box.x1), Math.abs(box.x2)) * 2;
      const height = Math.max(1, Math.abs(box.y1), Math.abs(box.y2)) * 2;
      cy.zoom(
        Math.min((cy.width() - 32) / width, (cy.height() - 32) / height, 1.35),
      );
      cy.pan({ x: cy.width() / 2, y: cy.height() / 2 });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host.current);
    return () => {
      ro.disconnect();
      cy.destroy();
    };
  }, [people, links, origin]);
  return (
    <div
      className="network-map"
      role="img"
      aria-label="Relationship map. Select people using the directory or the list below."
      ref={host}
    />
  );
}
