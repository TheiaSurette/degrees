import { useMemo, useState, useRef } from "react";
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
import { between, neighborhood, shortestPaths, type Graph } from "@/lib/graph";
import { community } from "@/community";
export function Explorer({ graph }: { graph: Graph }) {
  const { people, links, viewer } = graph;
  const [origin, setOrigin] = useState(viewer),
    [selected, setSelected] = useState(viewer),
    [dest, setDest] = useState(""),
    [search, setSearch] = useState(""),
    [path, setPath] = useState<string[]>([]),
    [hasNext, setHasNext] = useState(false),
    [hasAlternatives, setHasAlternatives] = useState(false);
  const routes = useRef<Generator<string[]> | null>(null),
    upcoming = useRef<string[] | undefined>(undefined);
  const person = (id: string) => people.find((p) => p.id === id)!;
  const center = (id: string) => {
    setOrigin(id);
    setSelected(id);
    setDest("");
    setPath([]);
    setSearch("");
  };
  function advance() {
    const current = upcoming.current;
    if (!current) return;
    setPath(current);
    upcoming.current = routes.current?.next().value;
    setHasNext(Boolean(upcoming.current));
    if (upcoming.current) setHasAlternatives(true);
  }
  function trace(id: string) {
    setDest(id);
    setPath([]);
    setHasNext(false);
    setHasAlternatives(false);
    routes.current = shortestPaths(origin, id, links);
    upcoming.current = routes.current.next().value;
    advance();
  }
  const visible = useMemo(
    () =>
      dest
        ? new Set(path.length ? path : [origin, dest])
        : neighborhood(origin, links),
    [dest, path, origin, links],
  );
  const shown = useMemo(
    () => people.filter((p) => visible.has(p.id)),
    [people, visible],
  );
  const edges = useMemo(
    () =>
      dest
        ? path.slice(1).map((b, i) => between(links, path[i], b)!)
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
              onClick={() => trace(selected)}
            >
              <Route />
              Show path from {person(origin).name.split(" ")[0]}
            </Button>
          </div>
        </aside>
      </section>
      <section className="details" aria-live="polite">
        <h2>
          {dest
            ? path.length
              ? path.length -
                1 +
                " " +
                (path.length === 2 ? "degree" : "degrees") +
                " of separation"
              : "No connection yet"
            : "Direct connections"}
        </h2>
        {dest ? (
          <>
            <p>
              {path.map((id, i) => (
                <span key={id}>
                  {i > 0 && (
                    <em>
                      {" "}
                      — {between(links, path[i - 1], id)?.labels.join(
                        ", ",
                      )}{" "}
                      —{" "}
                    </em>
                  )}
                  {person(id).name}
                </span>
              ))}
            </p>
            {hasNext && (
              <Button variant="outline" onClick={advance}>
                Show another path
              </Button>
            )}
            {hasAlternatives && !hasNext && (
              <Button variant="ghost" onClick={() => trace(dest)}>
                Show first path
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
