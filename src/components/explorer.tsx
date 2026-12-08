import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Compass,
  LocateFixed,
  Network,
  Route,
  Search,
} from "lucide-react";
import { Button } from "./ui/button";
import { NetworkMap } from "./map";
import {
  between,
  neighborhood,
  resolveShortestPath,
  type Graph,
  type Link,
} from "@/lib/graph";
import { community } from "@/community";
function degreesOfSeparation(path: string[]) {
  const degrees = path.length - 1;
  return `${degrees} ${degrees === 1 ? "degree" : "degrees"} of separation`;
}

export function Explorer({ graph }: { graph: Graph }) {
  const { people, links, viewer } = graph;
  const [origin, setOrigin] = useState(viewer);
  const [selected, setSelected] = useState(viewer);
  const [search, setSearch] = useState("");
  const [trace, setTrace] = useState<{
    destination: string;
    links: Link[];
    route: ReturnType<typeof resolveShortestPath>;
    announcement: { text: string; inline: boolean };
  }>();
  const [alternativeFocused, setAlternativeFocused] = useState(false);
  const person = (id: string) => people.find((p) => p.id === id)!;
  let currentTrace = trace;
  if (trace && trace.links !== links) {
    const previous = trace.route.path;
    const route = resolveShortestPath(
      origin,
      trace.destination,
      links,
      previous,
    );
    let announcement = trace.announcement;
    if (!previous && route.path) {
      announcement = {
        text: "Connection restored. Showing a shortest path.",
        inline: true,
      };
    } else if (previous && !route.path) {
      announcement = {
        text: "No connection yet. The previous path is no longer available.",
        inline: true,
      };
    } else if (
      previous &&
      route.path &&
      (previous.length !== route.path.length ||
        route.path.some((id, index) => id !== previous[index]))
    ) {
      const names = route.path.map((id) => person(id).name).join(" → ");
      announcement = {
        text: `The graph changed. Showing a new shortest path. ${names}`,
        inline: true,
      };
    }
    currentTrace = { ...trace, links, route, announcement };
    setTrace(currentTrace);
  }
  const dest = currentTrace?.destination;
  const { path, alternative, wraps } = currentTrace?.route ?? {};

  const center = (id: string) => {
    setOrigin(id);
    setSelected(id);
    setTrace(undefined);
    setSearch("");
  };
  function showPath(destination: string, preferred?: string[]) {
    const route = resolveShortestPath(origin, destination, links, preferred);
    const path = route.path;
    setTrace({
      destination,
      links,
      route,
      announcement: {
        text: path
          ? `${degreesOfSeparation(path)}. ${path.map((id) => person(id).name).join(" → ")}.`
          : `No connection yet between ${person(origin).name} and ${person(destination).name}.`,
        inline: false,
      },
    });
  }
  const visible = useMemo(
    () =>
      dest ? new Set(path ?? [origin, dest]) : neighborhood(origin, links),
    [dest, path, origin, links],
  );
  const shown = useMemo(
    () => people.filter((p) => visible.has(p.id)),
    [people, visible],
  );
  const edges = useMemo(
    () =>
      dest
        ? (path?.slice(1).flatMap((b, i) => between(links, path[i], b) ?? []) ??
          [])
        : links.filter((e) => visible.has(e.a) && visible.has(e.b)),
    [links, visible, dest, path],
  );
  const list = people.filter((p) =>
    (p.name + " @" + p.handle)
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  );
  return (
    <main>
      <header>
        <div>
          <div className="eyeline">
            <Compass size={14} /> Network explorer
          </div>
          <h1>{community.mapTitle}</h1>
          <p>
            Explore a person’s circle or follow a connection across the network.
          </p>
        </div>
        <Button variant="outline" onClick={() => center(viewer)}>
          <LocateFixed />
          Back to me
        </Button>
      </header>
      <section className="workspace">
        <div className="map-card">
          <div className="map-heading">
            <div>
              <small>{dest ? "Shortest path" : "Centered on"}</small>
              <h2>
                {person(origin).name}
                {dest ? " → " + person(dest).name : ""}
              </h2>
            </div>
            <Network size={21} />
          </div>
          <NetworkMap
            people={shown}
            links={edges}
            origin={origin}
            onSelect={setSelected}
          />
          <div className="map-foot">
            <i />
            Origin <i />
            Connection{" "}
            <span>
              {edges.length} visible {edges.length === 1 ? "link" : "links"}
            </span>
          </div>
        </div>
        <aside>
          <h2>People</h2>
          <label className="search">
            <Search size={16} />
            <input
              aria-label="Search people"
              placeholder="Search name or @handle"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="directory">
            {list.map((p) => (
              <button
                key={p.id}
                aria-pressed={selected === p.id}
                onClick={() => setSelected(p.id)}
              >
                <b className="avatar">
                  {p.name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")}
                </b>
                <span>
                  {p.name}
                  <small>@{p.handle}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
            {!list.length && <p>No people match your search.</p>}
          </div>
          <div className="actions">
            <strong>{person(selected).name}</strong>
            <Button
              disabled={selected === origin}
              onClick={() => center(selected)}
            >
              <LocateFixed />
              Center map here
            </Button>
            <Button
              variant="outline"
              disabled={selected === origin}
              onClick={() => showPath(selected)}
            >
              <Route />
              Show path from {person(origin).name.split(" ")[0]}
            </Button>
          </div>
        </aside>
      </section>
      <section className="details">
        <p
          role="status"
          className={currentTrace?.announcement.inline ? undefined : "sr-only"}
        >
          {currentTrace?.announcement.text}
        </p>
        <h2>
          {dest
            ? path
              ? degreesOfSeparation(path)
              : "No connection yet"
            : "Direct connections"}
        </h2>
        {dest ? (
          <>
            <p>
              {path?.map((id, i) => (
                <span key={id}>
                  {i > 0 && <em> — {edges[i - 1]?.labels.join(", ")} — </em>}
                  {person(id).name}
                </span>
              ))}
            </p>
            {(alternative || alternativeFocused) && (
              <Button
                variant={wraps ? "ghost" : "outline"}
                aria-disabled={!alternative}
                onFocus={() => setAlternativeFocused(true)}
                onBlur={() => setAlternativeFocused(false)}
                onClick={() => {
                  if (alternative) showPath(dest, alternative);
                }}
              >
                {wraps ? "Show first path" : "Show another path"}
              </Button>
            )}
          </>
        ) : (
          <div className="neighbors">
            {shown
              .filter((p) => p.id !== origin)
              .map((p) => (
                <button key={p.id} onClick={() => setSelected(p.id)}>
                  {p.name}
                  <small>
                    {between(links, origin, p.id)?.labels.join(" · ")}
                  </small>
                  <ArrowUpRight size={15} />
                </button>
              ))}
            {shown.length === 1 && <p>No direct connections yet.</p>}
          </div>
        )}
      </section>
    </main>
  );
}
