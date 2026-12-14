import cytoscape from "cytoscape";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { ProfileAvatar } from "./profile-avatar";
import { Button } from "./ui/button";
import {
  mapLabelLeader,
  mapLabelPlacements,
  placeMapCallout,
  placeMapLabels,
  type LabelAnchor,
} from "@/lib/map-labels";
import { springProgress } from "@/lib/map-motion";
import { networkGroups } from "@/lib/network-groups";
import { hopsFrom, relaxNetwork, separateMapNodes } from "@/lib/network-layout";

import type { Person, Link } from "@/lib/graph";
import { community } from "@/community";
import {
  generalRelationshipType,
  linePatterns,
  relationshipLine,
} from "@/lib/relationship-types";

const mapFontFamily = '"DM Sans Variable", sans-serif';
const maxMagnification = 3;
const zoomStep = 1.4;
const morphDuration = 520;
const morphStagger = 48;
const morphDurationVariation = 35;
const denseContextThreshold = 40;
const arrowDirections: Record<string, cytoscape.Position | undefined> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

function clusterPositions(
  groups: Person[][],
  horizontalRadius: number,
  verticalRadius: number,
  narrow: boolean,
  viewportAspect: number,
  distances: ReadonlyMap<string, number>,
) {
  const total = groups.reduce((sum, group) => sum + group.length, 0);
  const totalWeight = groups.reduce(
    (sum, group) => sum + Math.sqrt(group.length),
    0,
  );
  const ringRadius = Math.max(1.58, Math.sqrt(total / 96));
  const viewportRadius = Math.sqrt(horizontalRadius * verticalRadius);
  const horizontalStretch = Math.min(1.38, Math.max(1, viewportAspect / 1.8));
  const verticalStretch = Math.min(1.18, Math.max(1, 0.99 / viewportAspect));
  let start = -Math.PI / 2;
  const positions = new Map<string, { x: number; y: number }>();
  for (const [groupIndex, group] of groups.entries()) {
    const sector = (2 * Math.PI * Math.sqrt(group.length)) / totalWeight;
    const angle = start + sector / 2;
    start += sector;
    const hops = Math.min(6, ...group.map(({ id }) => distances.get(id) ?? 6));
    const distance =
      ringRadius * (0.72 + hops * 0.065) +
      Math.sin(groupIndex * goldenAngle) * 0.11;
    const centerX = Math.cos(angle) * distance * horizontalRadius;
    const centerY = Math.sin(angle) * distance * verticalRadius;
    const groupRadius = Math.min(
      sector * ringRadius * viewportRadius * 0.57,
      Math.sqrt(group.length) * 22.5,
    );
    for (const [index, person] of group.entries()) {
      const radius = Math.sqrt((index + 0.5) / group.length) * groupRadius;
      const spiral = index * goldenAngle;
      positions.set(person.id, {
        x:
          (centerX + Math.cos(spiral) * radius * (narrow ? 1 : 1.45)) *
          horizontalStretch,
        y:
          (centerY + Math.sin(spiral) * radius * (narrow ? 1.45 : 1)) *
          verticalStretch,
      });
    }
  }
  return positions;
}

function densePathBackgroundPosition(
  index: number,
  count: number,
  pathLength: number,
  vertical: boolean,
) {
  // Put background profiles on both sides of the chain and leave its labels
  // an open corridor. Area grows with the number of profiles.
  const perSide = Math.ceil(count / 2);
  const columns = Math.ceil(Math.sqrt(perSide));
  const rows = Math.ceil(perSide / columns);
  const slot = index % perSide;
  const column = Math.floor(slot / rows);
  const row = slot % rows;
  const side = index < perSide ? -1 : 1;
  const pathSpacing = vertical ? 62 : 175;
  const rowSpacing = Math.max(
    27,
    ((pathLength - 1) * pathSpacing) / Math.max(1, rows - 1),
  );
  const along =
    (row - (rows - 1) / 2) * rowSpacing + Math.sin(index * goldenAngle) * 5;
  const across = side * (vertical ? 130 + column * 18 : 92 + column * 21);
  return vertical ? { x: across, y: along } : { x: along, y: across };
}

export function NetworkMap({
  people,
  links,
  labeledLinks,
  origin,
  onSelect,
  selected,
  destination,
  path,
  isDemo,
  children,
}: {
  people: Person[];
  links: Link[];
  labeledLinks: ReadonlySet<Link>;
  origin: string;
  onSelect: (id: string | undefined) => void;
  selected?: string;
  destination?: string;
  path?: string[];
  isDemo: boolean;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const avatarLayer = useRef<HTMLDivElement>(null);
  const keyboardMap = useRef<HTMLDivElement>(null);
  const keyboardName = useRef<HTMLSpanElement>(null);
  const leaders = useRef<SVGPathElement>(null);
  const contextLabelLayer = useRef<HTMLDivElement>(null);
  const calloutLeader = useRef<SVGPathElement>(null);
  const callout = useRef<HTMLDivElement>(null);
  const refreshLabels = useRef<() => void>(null);
  const keyboardHint = useId();
  const core = useRef<cytoscape.Core>(null);
  const fitMap = useRef<() => void>(null);
  const fitCenter = useRef({ x: 0, y: 0 });
  const layoutGuide = useRef<HTMLDivElement>(null);
  const fittedZoom = useRef(1);
  const camera = useRef<{
    origin: string;
    destination?: string;
    path?: string;
    positions: Map<string, cytoscape.Position>;
    magnification: number;
    offset: cytoscape.Position;
  }>(null);
  const [fontReady, setFontReady] = useState(false);
  const [canZoomIn, setCanZoomIn] = useState(false);
  const [canZoomOut, setCanZoomOut] = useState(false);
  const [canFit, setCanFit] = useState(false);
  const select = useRef(onSelect);
  const currentSelection = useRef(selected);
  const groups = useMemo(
    () =>
      people.length > denseContextThreshold
        ? networkGroups(people, links)
        : new Map<string, number>(),
    [people, links],
  );
  const focusedPeople = useMemo(() => {
    const ids = new Set(path ?? [origin]);
    if (!path) {
      for (const { a, b } of links) {
        if (a === origin) ids.add(b);
        if (b === origin) ids.add(a);
      }
    }
    if (destination) ids.add(destination);
    return people.filter(({ id }) => ids.has(id));
  }, [people, links, origin, destination, path]);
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
    const pathKey = path?.join("\0");
    const activeIds = new Set(focusedPeople.map(({ id }) => id));
    const neighbors = focusedPeople.filter(({ id }) => id !== origin);
    const background = people.filter(({ id }) => !activeIds.has(id));
    const denseContext = background.length >= denseContextThreshold;
    const grouped = new Map<number | undefined, Person[]>();
    if (denseContext) {
      for (const person of background) {
        const group = groups.get(person.id);
        const members = grouped.get(group) ?? [];
        members.push(person);
        grouped.set(group, members);
      }
    }
    const backgroundGroups = [...grouped.values()];
    const distances =
      denseContext && !pathOrder
        ? hopsFrom(origin, links)
        : new Map<string, number>();
    const angles = new Map(
      neighbors.map((person, index) => [
        person.id,
        (index * 2 * Math.PI) / neighbors.length - Math.PI / 4,
      ]),
    );
    const backgroundIndices = new Map(
      (denseContext ? backgroundGroups.flat() : background).map(
        (person, index) => [person.id, index],
      ),
    );
    const cy = cytoscape({
      container: host.current,
      autoungrabify: true,
      autounselectify: true,
      boxSelectionEnabled: false,
      minZoom: 0.001,
      userZoomingEnabled: true,
      userPanningEnabled: true,
      layout: { name: "preset" },
      elements: [
        ...people.map((p) => ({
          data: { id: p.id, label: p.name },
          position: { x: 0, y: 0 },
          classes: [
            p.handle === undefined ? "accountless" : "",
            p.id === origin ? "origin" : "",
            p.id === destination ? "destination" : "",
            p.id === currentSelection.current ? "selected-profile" : "",
            activeIds.has(p.id) ? "" : "context-node",
            denseContext
              ? activeIds.has(p.id)
                ? "dense-focus-node"
                : "dense-context-node"
              : "",
            !pathOrder &&
            (activeIds.has(p.id) || !denseContext) &&
            Math.sin(angles.get(p.id) ?? 0) < 0
              ? "above-origin"
              : "",
          ].join(" "),
        })),
        ...links.map((e) => {
          const adjacent = e.a === origin ? e.b : e.a;
          const hasLabel = labeledLinks.has(e);
          const line = relationshipLine(e);
          const edgeClass = !hasLabel
            ? "context-link"
            : pathOrder
              ? "traced-link"
              : Math.cos(angles.get(adjacent)!) < 0
                ? "link-left"
                : "link-right";
          const densityClass = hasLabel
            ? "dense-focus-link"
            : groups.get(e.a) === groups.get(e.b)
              ? "dense-context-link"
              : "dense-context-link cluster-bridge";
          return {
            classes: denseContext ? `${edgeClass} ${densityClass}` : edgeClass,
            data: {
              id: "edge-" + e.a + "-" + e.b,
              source: e.a,
              target: e.b,
              label: e.labels.join(" · "),
              ...(line === generalRelationshipType
                ? {}
                : { strokeColor: line.color, pattern: line.pattern }),
            },
          };
        }),
      ],
      style: [
        {
          selector: "node",
          style: {
            width: 28,
            height: 28,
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
          selector: "node.context-node",
          style: {
            width: 16,
            height: 16,
            "background-color": "#b8cdc2",
            "border-color": "#6e8a7e",
            "font-size": 12,
            color: "#426257",
            "text-wrap": "wrap",
            "text-max-width": "80px",
          },
        },
        {
          selector: "node.dense-context-node",
          style: { label: "" },
        },
        {
          selector: "node.dense-focus-node",
          style: { "font-size": 21, "z-index": 1 },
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
            width: 40,
            height: 40,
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
            width: 36,
            height: 36,
            "background-color": "#d9eae2",
            "border-color": "#17463a",
            "border-width": 3,
          },
        },
        {
          selector: "node.accountless",
          style: {
            shape: "round-rectangle",
            "background-color": "#f4e4c2",
            "border-style": "dashed",
            "border-color": "#805928",
            "border-width": 2.5,
            "text-wrap": "wrap",
            "text-max-width": "110px",
          },
        },
        {
          selector: "node.accountless.destination",
          style: { shape: "diamond" },
        },
        {
          selector: "node.selected-profile, node.keyboard-profile",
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
          selector: "edge.context-link",
          style: { label: "", width: 1, "line-color": "#9db6a9", opacity: 0.6 },
        },
        {
          selector: "edge[strokeColor]",
          style: { "line-color": "data(strokeColor)" },
        },
        {
          selector: "edge.context-link[strokeColor]",
          style: { width: 1.5 },
        },
        {
          selector: "edge.dense-focus-link",
          style: { "font-size": 15 },
        },
        {
          selector: "edge.dense-context-link",
          style: { opacity: 0.43 },
        },
        {
          selector: "edge.cluster-bridge",
          style: { opacity: 0.2 },
        },
        ...Object.entries(linePatterns).map(([pattern, dash]) => ({
          selector: `edge[pattern = "${pattern}"]`,
          style: {
            "line-style":
              pattern === "solid" ? ("solid" as const) : ("dashed" as const),
            ...(dash.length ? { "line-dash-pattern": [...dash] } : {}),
          },
        })),
      ],
    });
    core.current = cy;
    cy.nodes().panify();
    // Draw the existing HTML avatars over the canvas. The renderer keeps
    // their position and scale in sync with pan, zoom, and layout animation.
    const avatars = Array.from(
      avatarLayer.current?.querySelectorAll<HTMLElement>("[data-avatar-for]") ??
        [],
      (element) => ({
        element,
        node: cy.getElementById(element.dataset.avatarFor ?? ""),
      }),
    );
    function positionAvatars() {
      for (const { element, node } of avatars) {
        const { x, y } = node.renderedPosition();
        const size = node.renderedWidth() * 0.86;
        element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        element.style.setProperty("--node-avatar-size", `${size}px`);
      }
    }
    cy.on("render", positionAvatars);
    const contextNodes = denseContext ? cy.nodes(".dense-context-node") : null;
    const focusElements = cy.elements(".dense-focus-node, .dense-focus-link");
    const labelOnly = {
      includeNodes: false,
      includeEdges: false,
      includeOverlays: false,
    };
    const anchors = new Map<string, LabelAnchor>();
    let labelFrame = 0;
    let visibleLabels: ReturnType<typeof placeMapLabels> = new Map();
    let hoveredId: string | undefined;
    let keyboardId: string | undefined;
    let dismissedReveal = false;

    function inViewport({ x, y }: cytoscape.Position) {
      return x >= 0 && x <= cy.width() && y >= 0 && y <= cy.height();
    }

    function nodeBody(node: cytoscape.NodeSingular) {
      const { x, y } = node.renderedPosition();
      const horizontalRadius = node.renderedOuterWidth() / 2;
      const verticalRadius = node.renderedOuterHeight() / 2;
      return {
        x1: x - horizontalRadius,
        x2: x + horizontalRadius,
        y1: y - verticalRadius,
        y2: y + verticalRadius,
      };
    }

    function positionLabels() {
      const element = callout.current;
      if (!element) return;
      const id = keyboardId ?? hoveredId ?? currentSelection.current;
      const node = cy.getElementById(id ?? "");
      const reveal =
        !dismissedReveal &&
        node.hasClass("dense-context-node") &&
        !visibleLabels.has(node.id()) &&
        inViewport(node.renderedPosition());
      element.hidden = !reveal;
      if (!reveal) {
        calloutLeader.current?.removeAttribute("d");
        return;
      }

      const name = String(node.data("label"));
      if (element.textContent !== name) element.textContent = name;
      const bounds = nodeBody(node);
      const box = placeMapCallout(
        bounds,
        { width: element.offsetWidth, height: element.offsetHeight },
        { width: cy.width(), height: cy.height() },
        [
          ...focusElements.map((element) =>
            element.renderedBoundingBox(labelOnly),
          ),
          ...focusElements.nodes().map(nodeBody),
        ],
      );
      if (!box) {
        element.hidden = true;
        calloutLeader.current?.removeAttribute("d");
        return;
      }
      element.style.transform = `translate3d(${box.x1}px, ${box.y1}px, 0)`;
      calloutLeader.current?.setAttribute("d", mapLabelLeader(bounds, box));
    }

    const ambientLabels = contextLabelLayer.current;
    const labelElements = new Map<string, HTMLSpanElement>();
    const labelMetrics = document.createElement("canvas").getContext("2d");
    const labelWidths = new Map<string, number>();
    if (labelMetrics && contextNodes) {
      labelMetrics.font = `600 11px ${mapFontFamily}`;
      contextNodes.forEach((node) => {
        const name = String(node.data("label"));
        labelWidths.set(
          node.id(),
          Math.ceil(labelMetrics.measureText(name).width) + 8,
        );
      });
    }

    function updateContextLabels() {
      labelFrame = 0;
      if (!contextNodes || !ambientLabels) return;
      const showNames = !host.current?.hasAttribute("data-map-moving");
      const bounds = host.current?.getBoundingClientRect();
      const overlays = bounds
        ? Array.from(
            host.current
              ?.closest(".atlas")
              ?.querySelectorAll(
                ".people-panel, .actions, .map-foot, .map-info",
              ) ?? [],
            (element) => {
              const box = element.getBoundingClientRect();
              return {
                box: {
                  x1: box.left - bounds.left,
                  x2: box.right - bounds.left,
                  y1: box.top - bounds.top,
                  y2: box.bottom - bounds.top,
                },
              };
            },
          )
        : [];
      const next = showNames
        ? placeMapLabels(
            contextNodes
              .toArray()
              .filter(
                (node) =>
                  labelWidths.has(node.id()) &&
                  inViewport(node.renderedPosition()),
              )
              .map((node) => {
                const width = labelWidths.get(node.id())!;
                return {
                  id: node.id(),
                  placements: mapLabelPlacements(
                    { width, height: 16 },
                    nodeBody(node),
                  ),
                };
              }),
            [
              ...cy
                .nodes()
                .map((node) => ({ owner: node.id(), box: nodeBody(node) })),
              ...focusElements.map((element) => ({
                box: element.renderedBoundingBox(labelOnly),
              })),
              ...overlays,
            ],
            { width: cy.width(), height: cy.height() },
            anchors,
          )
        : new Map();
      for (const [id, element] of labelElements) {
        if (next.has(id)) continue;
        element.remove();
        labelElements.delete(id);
      }
      const lines = [];
      for (const [id, { box, anchor }] of next) {
        const node = cy.getElementById(id).nodes().first();
        let element = labelElements.get(id);
        if (!element) {
          element = document.createElement("span");
          element.className = "map-context-name";
          element.textContent = String(node.data("label"));
          element.dataset.personId = id;
          element.style.width = `${labelWidths.get(id)}px`;
          labelElements.set(id, element);
          ambientLabels.append(element);
        }
        element.style.transform = `translate3d(${box.x1}px, ${box.y1}px, 0)`;
        element.dataset.anchor = anchor;
        lines.push(mapLabelLeader(nodeBody(node), box));
      }
      leaders.current?.setAttribute("d", lines.join(""));
      visibleLabels = next;
      positionLabels();
    }

    function scheduleContextLabels() {
      if (contextNodes && !labelFrame)
        labelFrame = requestAnimationFrame(updateContextLabels);
    }

    function focusNode(id: string | undefined) {
      cy.getElementById(keyboardId ?? "").removeClass("keyboard-profile");
      keyboardId = id;
      dismissedReveal = false;
      const node = cy.getElementById(id ?? "");
      node.addClass("keyboard-profile");
      if (keyboardName.current) {
        keyboardName.current.textContent =
          id === undefined ? "" : String(node.data("label"));
      }
      positionLabels();
    }

    function onMapFocus() {
      if (!keyboardMap.current?.matches(":focus-visible")) return;
      const preferred = cy.getElementById(currentSelection.current ?? origin);
      const start =
        preferred.nonempty() && inViewport(preferred.renderedPosition())
          ? preferred
          : cy
              .nodes()
              .filter((node) => inViewport(node.renderedPosition()))
              .first();
      if (start.nonempty()) focusNode(start.id());
    }

    function onMapKey(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === " ") {
        if (!keyboardId) return;
        event.preventDefault();
        select.current(keyboardId);
        return;
      }
      const direction = arrowDirections[event.key];
      if (!direction) return;
      event.preventDefault();
      if (!keyboardId) {
        onMapFocus();
        return;
      }
      const current = cy.getElementById(keyboardId).renderedPosition();
      let nearest: string | undefined;
      let distance = Infinity;
      cy.nodes().forEach((node) => {
        const candidate = node.renderedPosition();
        if (!inViewport(candidate)) return;
        const x = candidate.x - current.x;
        const y = candidate.y - current.y;
        const forward = x * direction.x + y * direction.y;
        if (forward <= 0) return;
        const sideways = x * direction.y - y * direction.x;
        const score = Math.hypot(forward, sideways * 2);
        if (score >= distance) return;
        distance = score;
        nearest = node.id();
      });
      if (nearest) focusNode(nearest);
    }

    function onMapBlur() {
      focusNode(undefined);
    }

    function clearHover() {
      hoveredId = undefined;
      positionLabels();
    }

    function dismissName(event: KeyboardEvent) {
      if (event.key !== "Escape" || callout.current?.hidden !== false) return;
      dismissedReveal = true;
      positionLabels();
    }

    if (contextNodes) {
      const controls = keyboardMap.current;
      controls?.addEventListener("focus", onMapFocus);
      controls?.addEventListener("blur", onMapBlur);
      controls?.addEventListener("keydown", onMapKey);
      document.addEventListener("keydown", dismissName);
      host.current?.addEventListener("mouseleave", clearHover);
      cy.on("mouseover", ".dense-context-node", (event) => {
        hoveredId = event.target.id();
        dismissedReveal = false;
        positionLabels();
      });
      cy.on("mouseout", ".dense-context-node", clearHover);
      cy.on("render", positionLabels);
      refreshLabels.current = () => {
        dismissedReveal = false;
        scheduleContextLabels();
        positionLabels();
      };
    }

    function syncControls() {
      const zoom = cy.zoom();
      const pan = cy.pan();
      const zoomed = zoom > cy.minZoom() * 1.001;
      scheduleContextLabels();
      setCanZoomOut(zoomed);
      setCanZoomIn(zoom < cy.maxZoom() * 0.999);
      setCanFit(
        zoomed ||
          Math.hypot(pan.x - fitCenter.current.x, pan.y - fitCenter.current.y) >
            0.5,
      );
    }
    cy.on("zoom pan", syncControls);
    cy.on("tap", "node", (event) => {
      dismissedReveal = false;
      select.current(event.target.id());
      positionLabels();
    });
    cy.on("tap", (event) => {
      if (event.target === cy) select.current(undefined);
    });
    let morphFrame = 0;
    const fit = () => {
      cancelAnimationFrame(morphFrame);
      host.current?.removeAttribute("data-map-moving");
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
      const narrow = cy.width() <= 760;
      const verticalPath = Boolean(pathOrder && narrow);
      const neighborhoodScale = denseContext && !pathOrder ? 0.89 : 1;
      const clustered =
        denseContext && !pathOrder
          ? clusterPositions(
              backgroundGroups,
              horizontalRadius,
              verticalRadius,
              narrow,
              cy.width() / clearHeight,
              distances,
            )
          : undefined;
      cy.nodes()
        .filter((node) => Boolean(pathOrder?.has(node.id())))
        .toggleClass("path-column", verticalPath);
      cy.edges(".traced-link").toggleClass("path-column", verticalPath);
      cy.nodes().positions((node) => {
        const id = node.id();
        const pathIndex = pathOrder?.get(id);
        if (pathIndex !== undefined && pathOrder) {
          const offset = pathIndex - (pathOrder.size - 1) / 2;
          return verticalPath
            ? { x: 0, y: offset * 62 }
            : { x: offset * 175, y: 0 };
        }
        if (!pathOrder && id === origin) return { x: 0, y: 0 };
        const contextIndex = backgroundIndices.get(id);
        if (contextIndex !== undefined) {
          const clusteredPosition = clustered?.get(id);
          if (clusteredPosition) return clusteredPosition;
          if (denseContext && pathOrder) {
            return densePathBackgroundPosition(
              contextIndex,
              background.length,
              pathOrder.size,
              verticalPath,
            );
          }
          if (pathOrder) {
            // Spread additional profiles along both sides of the chain.
            const side = contextIndex % 2 ? 1 : -1;
            const slot =
              Math.floor(contextIndex / 2) -
              (Math.ceil(background.length / 2) - 1) / 2;
            const separation = Math.max(
              narrow ? 68 : 125,
              Math.ceil(background.length / 2) * 13,
            );
            return verticalPath
              ? { x: side * 137, y: slot * separation }
              : { x: slot * separation, y: side * verticalRadius };
          }
          const angle =
            (contextIndex * 2 * Math.PI) / background.length - Math.PI / 2;
          const clearance = Math.max(1.2, background.length / 14);
          return {
            x: Math.cos(angle) * horizontalRadius * clearance,
            y: Math.sin(angle) * verticalRadius * clearance,
          };
        }
        const angle = angles.get(id) ?? 0;
        return {
          x: Math.cos(angle) * horizontalRadius * neighborhoodScale,
          y: Math.sin(angle) * verticalRadius * neighborhoodScale,
        };
      });
      if (denseContext) {
        const seeded = new Map(
          cy.nodes().map((node) => [node.id(), node.position()]),
        );
        const positions = relaxNetwork(seeded, links, activeIds);
        cy.nodes().positions(
          (node) => positions.get(node.id()) ?? node.position(),
        );
      }
      const anchored = cy
        .nodes()
        .toArray()
        .filter((node) =>
          pathOrder ? pathOrder.has(node.id()) : node.id() === origin,
        );
      const movableFocus = cy
        .nodes()
        .toArray()
        .filter((node) => activeIds.has(node.id()) && !anchored.includes(node));
      const bodyBox = (node: cytoscape.NodeSingular) =>
        node.boundingBox({ includeLabels: false });
      const boxesFor = (nodes: cytoscape.NodeSingular[]) =>
        nodes.map((node) => ({ id: node.id(), box: bodyBox(node) }));
      function moveNodes(moves: Map<string, cytoscape.Position>) {
        cy.batch(() => {
          for (const [id, offset] of moves) {
            const node = cy.getElementById(id);
            const { x, y } = node.position();
            node.position({ x: x + offset.x, y: y + offset.y });
          }
        });
      }
      moveNodes(
        separateMapNodes(boxesFor(movableFocus), anchored.map(bodyBox)),
      );
      moveNodes(
        separateMapNodes(
          boxesFor(cy.nodes(".context-node").toArray()),
          [...anchored, ...movableFocus].map(bodyBox),
          focusElements.map((element) => element.boundingBox(labelOnly)),
        ),
      );
      // Fit the radial neighborhood or the entire ordered path around its center.
      const nodesAndEdges = cy
        .elements()
        .boundingBox({ includeLabels: !denseContext });
      const boxes = denseContext
        ? [nodesAndEdges, focusElements.boundingBox()]
        : [nodesAndEdges];
      const width =
        Math.max(
          1,
          ...boxes.flatMap(({ x1, x2 }) => [Math.abs(x1), Math.abs(x2)]),
        ) * 2;
      const height =
        Math.max(
          1,
          ...boxes.flatMap(({ y1, y2 }) => [Math.abs(y1), Math.abs(y2)]),
        ) * 2;
      fittedZoom.current = Math.max(
        0.001,
        Math.min((cy.width() - 32) / width, (clearHeight - 32) / height, 1.35),
      );
      cy.minZoom(fittedZoom.current);
      cy.maxZoom(fittedZoom.current * (denseContext ? 6 : maxMagnification));
      cy.zoom(fittedZoom.current);
      cy.pan(fitCenter.current);
      syncControls();
    };
    fitMap.current = fit;
    fit();
    function restoreCamera(level: number, offset: { x: number; y: number }) {
      cy.zoom(fittedZoom.current * level);
      cy.pan({
        x: fitCenter.current.x + offset.x,
        y: fitCenter.current.y + offset.y,
      });
      syncControls();
    }
    const previous = camera.current;
    if (previous?.origin === origin && previous.destination === destination) {
      restoreCamera(previous.magnification, previous.offset);
    }
    const viewChanged =
      previous &&
      (previous.origin !== origin ||
        previous.destination !== destination ||
        previous.path !== pathKey);
    if (
      viewChanged &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const pan = cy.pan();
      const zoom = cy.zoom();
      const moves = cy
        .nodes()
        .toArray()
        .flatMap((node) => {
          const prior = previous.positions.get(node.id());
          if (!prior) return [];
          const from = {
            x: (prior.x - pan.x) / zoom,
            y: (prior.y - pan.y) / zoom,
          };
          const to = { ...node.position() };
          if (from.x === to.x && from.y === to.y) return [];
          node.position(from);
          return [
            {
              node,
              from,
              to,
              delay: Math.random() * morphStagger,
              duration:
                morphDuration +
                (Math.random() * 2 - 1) * morphDurationVariation,
            },
          ];
        });
      if (moves.length) {
        const container = host.current;
        const start = performance.now();
        const settleTime = moves.reduce(
          (latest, { delay, duration }) => Math.max(latest, delay + duration),
          0,
        );
        container.setAttribute("data-map-moving", "");
        function morph(time: number) {
          const elapsed = time - start;
          cy.batch(() => {
            for (const { node, from, to, delay, duration } of moves) {
              const progress = (elapsed - delay) / duration;
              if (progress <= 0) continue;
              if (progress >= 1) {
                node.position(to);
                continue;
              }
              const eased = springProgress(progress);
              node.position({
                x: from.x + (to.x - from.x) * eased,
                y: from.y + (to.y - from.y) * eased,
              });
            }
          });
          if (elapsed < settleTime) morphFrame = requestAnimationFrame(morph);
          else {
            container.removeAttribute("data-map-moving");
            scheduleContextLabels();
          }
        }
        morphFrame = requestAnimationFrame(morph);
      }
    }
    positionAvatars();
    if (contextNodes && document.activeElement === keyboardMap.current) {
      onMapFocus();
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
        path: pathKey,
        positions: new Map(
          cy.nodes().map((node) => [node.id(), node.renderedPosition()]),
        ),
        magnification: cy.zoom() / fittedZoom.current,
        offset: {
          x: cy.pan().x - fitCenter.current.x,
          y: cy.pan().y - fitCenter.current.y,
        },
      };
      observer.disconnect();
      keyboardMap.current?.removeEventListener("focus", onMapFocus);
      keyboardMap.current?.removeEventListener("blur", onMapBlur);
      keyboardMap.current?.removeEventListener("keydown", onMapKey);
      document.removeEventListener("keydown", dismissName);
      host.current?.removeEventListener("mouseleave", clearHover);
      refreshLabels.current = null;
      if (keyboardName.current) keyboardName.current.textContent = "";
      if (callout.current) callout.current.hidden = true;
      ambientLabels?.replaceChildren();
      leaders.current?.removeAttribute("d");
      calloutLeader.current?.removeAttribute("d");
      cy.off("render", positionAvatars);
      cancelAnimationFrame(morphFrame);
      cancelAnimationFrame(labelFrame);
      core.current = null;
      fitMap.current = null;
      cy.destroy();
    };
  }, [
    people,
    links,
    labeledLinks,
    origin,
    destination,
    path,
    fontReady,
    groups,
    focusedPeople,
  ]);

  useEffect(() => {
    core.current?.nodes().forEach((node) => {
      node.toggleClass("selected-profile", node.id() === selected);
    });
    refreshLabels.current?.();
  }, [selected]);

  function zoomBy(factor: number) {
    const cy = core.current;
    if (!cy) return;
    // Keep the map point at the center of the viewport fixed for button zoom.
    cy.zoom({
      level: Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * factor)),
      renderedPosition: fitCenter.current,
    });
  }

  return (
    <>
      <div
        className="map-viewport"
        ref={keyboardMap}
        tabIndex={people.length > denseContextThreshold ? 0 : undefined}
        role={people.length > denseContextThreshold ? "group" : undefined}
        aria-label={
          people.length > denseContextThreshold
            ? "Explore graph nodes"
            : undefined
        }
        aria-describedby={
          people.length > denseContextThreshold ? keyboardHint : undefined
        }
      >
        {people.length > denseContextThreshold && (
          <>
            <span className="sr-only" id={keyboardHint}>
              Use arrow keys to move between people and Enter to open a profile.
            </span>
            <span className="sr-only" role="status" ref={keyboardName} />
          </>
        )}
        <div
          className="network-map"
          role="img"
          aria-label={`Relationship map. ${people.length} people. ${people.some(({ handle }) => handle === undefined) ? "Dashed nodes represent people without an account. " : ""}Select people with Find a person or use the relationship text beside the map.`}
          ref={host}
        />
        <div ref={avatarLayer} className="map-avatar-layer" aria-hidden="true">
          {focusedPeople.map((person) => (
            <div
              key={person.id}
              className="map-node-avatar"
              data-avatar-for={person.id}
              data-destination={person.id === destination ? "" : undefined}
            >
              <ProfileAvatar person={person} isDemo={isDemo} />
            </div>
          ))}
        </div>
        {people.length > denseContextThreshold && (
          <div className="map-label-layer" aria-hidden="true">
            <svg className="map-label-leaders">
              <path ref={leaders} />
              <path className="map-callout-leader" ref={calloutLeader} />
            </svg>
            <div ref={contextLabelLayer} />
            <div className="map-name-callout" ref={callout} hidden />
          </div>
        )}
        <div
          className="map-layout-guide"
          ref={layoutGuide}
          aria-hidden="true"
        />
      </div>
      <div className="map-foot">
        <div className="map-zoom" role="group" aria-label="Map zoom">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Zoom out"
            aria-disabled={!canZoomOut}
            onClick={() => canZoomOut && zoomBy(1 / zoomStep)}
          >
            <Minus />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Zoom in"
            aria-disabled={!canZoomIn}
            onClick={() => canZoomIn && zoomBy(zoomStep)}
          >
            <Plus />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Fit map"
            aria-disabled={!canFit}
            onClick={() => canFit && fitMap.current?.()}
          >
            <Maximize />
          </Button>
        </div>
        {children}
      </div>
    </>
  );
}
