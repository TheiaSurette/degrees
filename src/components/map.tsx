import cytoscape from "cytoscape";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { Button } from "./ui/button";

const mapFontFamily = '"DM Sans Variable", sans-serif';
const maxMagnification = 3;
const zoomStep = 1.4;
import type { Person, Link } from "@/lib/graph";
import { community } from "@/community";
export function NetworkMap({
  people,
  links,
  origin,
  onSelect,
  selected,
  destination,
  path,
  children,
}: {
  people: Person[];
  links: Link[];
  origin: string;
  onSelect: (id: string) => void;
  selected?: string;
  destination?: string;
  path?: string[];
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const core = useRef<cytoscape.Core>(null);
  const fitMap = useRef<() => void>(null);
  const fitCenter = useRef({ x: 0, y: 0 });
  const layoutGuide = useRef<HTMLDivElement>(null);
  const fittedZoom = useRef(1);
  const camera = useRef<{
    origin: string;
    destination?: string;
    magnification: number;
    offset: cytoscape.Position;
  }>(null);
  const [fontReady, setFontReady] = useState(false);
  const [magnification, setMagnification] = useState(1);
  const magnified = magnification > 1;
  const select = useRef(onSelect);
  const currentSelection = useRef(selected);
  currentSelection.current = selected;
  select.current = onSelect;
  useEffect(() => {
    let mounted = true;
    const beginRendering = () => {
      if (mounted) setFontReady(true);
    };
    // Cytoscape caches its initial text measurements. Wait for the face
    // before the first render so fallback metrics never reach the canvas.
    void document.fonts
      .load('600 15px "DM Sans Variable"')
      .then(beginRendering, beginRendering);
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!host.current || !fontReady) return;
    const pathOrder = path && new Map(path.map((id, index) => [id, index]));
    const neighbors = people.filter((p) => p.id !== origin);
    const angles = new Map(
      neighbors.map((p, index) => [
        p.id,
        (index * 2 * Math.PI) / neighbors.length - Math.PI / 4,
      ]),
    );
    const cy = cytoscape({
      container: host.current,
      autoungrabify: true,
      autounselectify: true,
      boxSelectionEnabled: false,
      minZoom: 0.001,
      userZoomingEnabled: false,
      userPanningEnabled: false,
      layout: { name: "preset" },
      elements: [
        ...people.map((p) => ({
          data: { id: p.id, label: p.name },
          position: { x: 0, y: 0 },
          classes: [
            p.id === origin ? "origin" : "",
            p.id === destination ? "destination" : "",
            p.id === currentSelection.current ? "selected-profile" : "",
            !pathOrder && p.id !== origin && Math.sin(angles.get(p.id)!) < 0
              ? "above-origin"
              : "",
          ].join(" "),
        })),
        ...links.map((e) => {
          const adjacent =
            e.a === origin ? e.b : e.b === origin ? e.a : undefined;
          return {
            classes: [
              pathOrder
                ? "traced-link"
                : adjacent
                  ? Math.cos(angles.get(adjacent)!) < 0
                    ? "link-left"
                    : "link-right"
                  : "neighbor-link",
            ].join(" "),
            data: {
              id: "edge-" + e.a + "-" + e.b,
              source: e.a,
              target: e.b,
              label: e.labels.join(" · "),
            },
          };
        }),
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
            "font-family": mapFontFamily,
            "font-size": 15,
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
          selector: "node.above-origin",
          style: {
            "text-valign": "top",
            "text-margin-y": -7,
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
            "text-margin-y": 18,
          },
        },
        {
          selector: "node.destination",
          style: {
            shape: "diamond",
            width: 32,
            height: 32,
            "background-color": "#d9eae2",
            "border-color": "#17463a",
            "border-width": 3,
          },
        },
        {
          selector: "node.selected-profile",
          style: {
            "outline-color": "#17463a",
            "outline-width": 2,
            "outline-offset": 4,
            "outline-opacity": 1,
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.75,
            "line-color": "#5b756c",
            label: "data(label)",
            "font-family": mapFontFamily,
            "font-size": 12,
            color: "#455c55",
            "text-background-color": "#f4f8f6",
            "text-background-opacity": 1,
            "text-background-padding": "3px",
            "text-rotation": "autorotate",
            "text-margin-y": -9,
            "curve-style": "straight",
          },
        },
        {
          selector: "edge.link-left",
          style: { "text-margin-x": -13 },
        },
        {
          selector: "edge.link-right",
          style: { "text-margin-x": 13 },
        },
        {
          selector: "edge.traced-link",
          style: {
            width: 3.5,
            "line-color": "#226252",
            color: "#17463a",
            "text-rotation": "none",
            "text-wrap": "wrap",
            "text-max-width": "105px",
            "text-margin-y": -12,
          },
        },
        {
          selector: "node.path-column",
          style: {
            "text-halign": "left",
            "text-valign": "center",
            "text-margin-x": -9,
            "text-margin-y": 0,
            "text-wrap": "wrap",
            "text-max-width": "105px",
          },
        },
        {
          selector: "edge.path-column",
          style: { "text-margin-x": 63, "text-margin-y": 0 },
        },
        {
          selector: "edge.neighbor-link",
          style: {
            "curve-style": "unbundled-bezier",
            "control-point-distances": [125],
            "control-point-weights": [0.5],
            "text-margin-x": 24,
            "text-margin-y": -24,
          },
        },
      ],
    });
    core.current = cy;
    cy.nodes().panify();
    cy.on("tap", "node", (event) => select.current(event.target.id()));
    const fit = () => {
      cy.resize();
      const horizontalRadius = Math.min(
        235,
        Math.max(135, cy.width() / 2 - 20),
      );
      const viewportShare =
        Number.parseFloat(
          getComputedStyle(host.current!).getPropertyValue(
            "--map-clear-height",
          ),
        ) / 100 || 1;
      const clearHeight = cy.height() * viewportShare;
      const centerShare =
        Number.parseFloat(
          getComputedStyle(host.current!).getPropertyValue("--map-center-y"),
        ) / 100 || 0.5;
      fitCenter.current = { x: cy.width() / 2, y: cy.height() * centerShare };
      const verticalRadius = Math.min(144, Math.max(100, clearHeight / 2 - 20));
      const verticalPath = Boolean(pathOrder && cy.width() <= 760);
      cy.elements().toggleClass("path-column", verticalPath);
      cy.nodes().positions((node) => {
        if (pathOrder) {
          const offset = pathOrder.get(node.id())! - (pathOrder.size - 1) / 2;
          return verticalPath
            ? { x: 0, y: offset * 62 }
            : { x: offset * 175, y: 0 };
        }
        if (node.id() === origin) return { x: 0, y: 0 };
        const angle = angles.get(node.id())!;
        return {
          x: Math.cos(angle) * horizontalRadius,
          y: Math.sin(angle) * verticalRadius,
        };
      });
      // Fit the radial neighborhood or the entire ordered path around its center.
      const box = cy.elements().boundingBox();
      const width = Math.max(1, Math.abs(box.x1), Math.abs(box.x2)) * 2;
      const height = Math.max(1, Math.abs(box.y1), Math.abs(box.y2)) * 2;
      fittedZoom.current = Math.max(
        0.001,
        Math.min((cy.width() - 32) / width, (clearHeight - 32) / height, 1.35),
      );
      cy.zoom(fittedZoom.current);
      cy.pan(fitCenter.current);
      cy.userPanningEnabled(false);
      setMagnification(1);
    };
    fitMap.current = fit;
    fit();
    function restoreCamera(level: number, offset: { x: number; y: number }) {
      if (level <= 1) return;
      cy.zoom(fittedZoom.current * level);
      cy.pan({
        x: fitCenter.current.x + offset.x,
        y: fitCenter.current.y + offset.y,
      });
      cy.userPanningEnabled(true);
      setMagnification(level);
    }
    const previous = camera.current;
    if (previous?.origin === origin && previous.destination === destination) {
      restoreCamera(previous.magnification, previous.offset);
    }
    let observedWidth = cy.width();
    let observedHeight = cy.height();
    let guideHeight = layoutGuide.current?.clientHeight;
    const observer = new ResizeObserver(() => {
      cy.resize();
      if (
        cy.width() !== observedWidth ||
        cy.height() !== observedHeight ||
        guideHeight !== layoutGuide.current?.clientHeight
      ) {
        guideHeight = layoutGuide.current?.clientHeight;
        observedWidth = cy.width();
        observedHeight = cy.height();
        const level = cy.zoom() / fittedZoom.current;
        const pan = cy.pan();
        const offset = {
          x: pan.x - fitCenter.current.x,
          y: pan.y - fitCenter.current.y,
        };
        fit();
        restoreCamera(level, offset);
      }
    });
    observer.observe(host.current);
    if (layoutGuide.current) observer.observe(layoutGuide.current);
    return () => {
      camera.current = {
        origin,
        destination,
        magnification: cy.zoom() / fittedZoom.current,
        offset: {
          x: cy.pan().x - fitCenter.current.x,
          y: cy.pan().y - fitCenter.current.y,
        },
      };
      observer.disconnect();
      core.current = null;
      fitMap.current = null;
      cy.destroy();
    };
  }, [people, links, origin, destination, path, fontReady]);

  useEffect(() => {
    core.current?.nodes().forEach((node) => {
      node.toggleClass("selected-profile", node.id() === selected);
    });
  }, [selected]);

  function zoomBy(factor: number) {
    const cy = core.current;
    if (!cy) return;
    const next = Math.min(
      maxMagnification,
      Math.max(1, magnification * factor),
    );
    if (next === 1) {
      fitMap.current?.();
      return;
    }
    cy.zoom({
      level: fittedZoom.current * next,
      renderedPosition: fitCenter.current,
    });
    cy.userPanningEnabled(true);
    setMagnification(next);
  }

  function selectOnFit(event: MouseEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    let nearest: string | undefined;
    let nearestDistance = Infinity;
    core.current?.nodes().forEach((node) => {
      const position = node.renderedPosition();
      const distance = Math.hypot(position.x - x, position.y - y);
      if (
        distance <= Math.max(12, node.renderedOuterWidth() / 2) &&
        distance < nearestDistance
      ) {
        nearest = node.id();
        nearestDistance = distance;
      }
    });
    if (nearest) onSelect(nearest);
  }

  return (
    <>
      <div className="map-viewport">
        <div
          className="network-map"
          role="img"
          aria-label="Relationship map. Select people with Find a person or use the relationship text beside the map."
          ref={host}
        />
        <div
          className="map-layout-guide"
          ref={layoutGuide}
          aria-hidden="true"
        />
        {!magnified && (
          // Cytoscape captures touch gestures. Native clicks here still allow
          // page scrolling at fit, while the graph handles gestures when zoomed.
          <div
            className="map-hit-surface"
            aria-hidden="true"
            onClick={selectOnFit}
          />
        )}
      </div>
      <div className="map-foot">
        <div className="map-zoom" role="group" aria-label="Map zoom">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Zoom out"
            aria-disabled={!magnified}
            onClick={() => magnified && zoomBy(1 / zoomStep)}
          >
            <Minus />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Zoom in"
            aria-disabled={magnification >= maxMagnification}
            onClick={() => magnification < maxMagnification && zoomBy(zoomStep)}
          >
            <Plus />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Fit map"
            aria-disabled={!magnified}
            onClick={() => magnified && fitMap.current?.()}
          >
            <Maximize />
          </Button>
        </div>
        {children}
      </div>
    </>
  );
}
