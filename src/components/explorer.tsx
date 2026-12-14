import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Check,
  ChevronDown,
  LocateFixed,
  Route,
  Search,
  Users,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import { NetworkMap } from "./map";
import { ProfileAvatar } from "./profile-avatar";
import {
  RelationshipLabel,
  RelationshipTypeLegend,
} from "./relationship-types";
import {
  mixedRelationshipType,
  relationshipLine,
} from "@/lib/relationship-types";
import {
  between,
  resolveShortestPath,
  type Graph,
  type Link,
  type Person,
} from "@/lib/graph";
import { community } from "@/community";
function degreesOfSeparation(path: string[]) {
  const degrees = path.length - 1;
  return `${degrees} ${degrees === 1 ? "degree" : "degrees"} of separation`;
}

export function Explorer({
  graph,
  isDemo = false,
  renderAddPerson,
  renderAddRelationship,
  peopleActions,
}: {
  graph: Graph;
  isDemo?: boolean;
  renderAddPerson?: (select: (id: string) => void) => ReactNode;
  renderAddRelationship?: (profile: Person, note?: string) => ReactNode;
  peopleActions?: ReactNode;
}) {
  const { people, links, viewer } = graph;
  const [origin, setOrigin] = useState(viewer);
  const [selected, setSelected] = useState<string>();
  const [search, setSearch] = useState("");
  const [browsePeople, setBrowsePeople] = useState(false);
  const [relationshipsOpen, setRelationshipsOpen] = useState(false);
  const [itineraryOpen, setItineraryOpen] = useState(false);
  const [navigationCount, setNavigationCount] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const focusedProfileButton = useRef<HTMLButtonElement>(null);
  const directoryId = useId();
  const relationshipsId = useId();
  const itineraryId = useId();

  useEffect(() => {
    if (navigationCount > 0) {
      resultHeading.current?.focus({ preventScroll: true });
    }
  }, [navigationCount]);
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

  useLayoutEffect(() => {
    const button = focusedProfileButton.current;
    // Recover focus when a live graph update removes its current endpoint.
    if (button && !button.isConnected) {
      focusedProfileButton.current = null;
      if (document.activeElement === document.body) {
        resultHeading.current?.focus({ preventScroll: true });
      }
    }
  });

  const center = (id: string) => {
    setOrigin(id);
    setSelected(undefined);
    setTrace(undefined);
    setItineraryOpen(false);
    setSearch("");
    setBrowsePeople(false);
    setNavigationCount((count) => count + 1);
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
  const pathLinks = useMemo(
    () =>
      path?.slice(1).map((id, index) => between(links, path[index], id)) ?? [],
    [path, links],
  );
  const labeledLinks = useMemo(
    () =>
      new Set(
        path
          ? pathLinks.filter((link) => link !== undefined)
          : links.filter(({ a, b }) => a === origin || b === origin),
      ),
    [path, pathLinks, links, origin],
  );
  const visibleRelationships = [...labeledLinks].filter(({ labels }) =>
    labels.some((label) => label.trim()),
  );
  const accountlessNames = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const { id, name, handle } of people) {
      if (handle !== undefined) continue;
      const key = name.toLowerCase();
      const ids = groups.get(key) ?? [];
      ids.push(id);
      groups.set(key, ids);
    }
    return new Map(
      [...groups.values()].flatMap((ids) =>
        ids.map(
          (id, index) =>
            [
              id,
              ids.length > 1
                ? `No account · ${index + 1} of ${ids.length}`
                : "No account",
            ] as const,
        ),
      ),
    );
  }, [people]);
  function profileNote(profile: Person) {
    return profile.handle === undefined
      ? accountlessNames.get(profile.id)
      : `@${profile.handle}`;
  }
  const query = search.toLowerCase().trim();
  const list = people.filter(({ name, handle }) =>
    `${name}${handle === undefined ? "" : ` @${handle}`}`
      .toLowerCase()
      .includes(query),
  );
  const selectedProfile = people.find((p) => p.id === selected);
  const directoryOpen = browsePeople;
  function selectProfile(id: string | undefined, moveFocus = false) {
    setSelected(id);
    if (id === undefined) return;
    setBrowsePeople(false);
    setSearch("");
    requestAnimationFrame(() => {
      const row = actions.current;
      if (moveFocus && row) {
        const firstAction = row.querySelector<HTMLButtonElement>(
          ".profile-commands button:not(:disabled)",
        );
        (firstAction ?? row).focus({ preventScroll: true });
      }
    });
  }
  function traceToSelected() {
    if (!selectedProfile) return;
    if (selectedProfile.id !== dest) {
      setItineraryOpen(false);
      setRelationshipsOpen(false);
    }
    showPath(selectedProfile.id);
    setNavigationCount((count) => count + 1);
  }
  function profileButton(id: string) {
    const profile = person(id);
    return (
      <button
        type="button"
        className="profile-button"
        aria-pressed={selected === id}
        onFocus={(event) => {
          focusedProfileButton.current = event.currentTarget;
        }}
        onBlur={(event) => {
          if (event.currentTarget.isConnected) {
            focusedProfileButton.current = null;
          }
        }}
        onClick={(event) => selectProfile(id, event.detail === 0)}
      >
        <ProfileAvatar person={profile} isDemo={isDemo} />
        <span className="profile-button-name">
          {profile.name}
          {profile.handle === undefined && (
            <small className="accountless-note">{profileNote(profile)}</small>
          )}
        </span>
      </button>
    );
  }
  return (
    <main
      className="atlas"
      data-itinerary-open={Boolean(path && itineraryOpen)}
      data-showing-details={Boolean(dest || relationshipsOpen)}
    >
      <h1 className="sr-only">{community.mapTitle}</h1>
      <div className="workspace">
        <aside className="people-panel" aria-label="People">
          <div className="people-search">
            <label className="search">
              <Search size={16} />
              <span className="sr-only">Find a person</span>
              <input
                ref={searchInput}
                placeholder="Find a person…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setBrowsePeople(Boolean(e.target.value.trim()));
                }}
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="browse-people"
              aria-label={directoryOpen ? "Close people" : "Browse people"}
              aria-expanded={directoryOpen}
              aria-controls={directoryId}
              onClick={() => {
                if (directoryOpen) setSearch("");
                setBrowsePeople(!directoryOpen);
              }}
            >
              {directoryOpen ? <X /> : <Users />}
            </Button>
            {renderAddPerson?.(selectProfile)}
            {peopleActions}
          </div>
          <p
            role="status"
            aria-label="Search feedback"
            className={list.length ? "sr-only" : undefined}
          >
            {list.length ? "" : "No people match your search."}
          </p>
          <div
            id={directoryId}
            className={directoryOpen ? "directory directory-open" : "directory"}
          >
            {list.map((p) => (
              <button
                type="button"
                key={p.id}
                aria-pressed={selected === p.id}
                onClick={(event) => selectProfile(p.id, event.detail === 0)}
              >
                <ProfileAvatar person={p} isDemo={isDemo} />
                <span className="directory-profile-name">
                  {p.name}
                  <small
                    className={
                      p.handle === undefined ? "accountless-note" : undefined
                    }
                  >
                    {profileNote(p)}
                  </small>
                </span>
                {selected === p.id && <Check size={18} aria-hidden="true" />}
              </button>
            ))}
            {!list.length && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setBrowsePeople(false);
                  searchInput.current?.focus();
                }}
              >
                Clear search
              </Button>
            )}
          </div>
        </aside>
        <section className="map-card" aria-label="Map explorer">
          {selectedProfile && (
            <div
              ref={actions}
              className="actions"
              aria-label="Selected profile"
              role="group"
              tabIndex={-1}
            >
              <div className="focus-identity">
                <ProfileAvatar person={selectedProfile} isDemo={isDemo} />
                <p className="selection-name">
                  <strong>{selectedProfile.name}</strong>{" "}
                  <small
                    className={
                      selectedProfile.handle === undefined
                        ? "accountless-note"
                        : undefined
                    }
                  >
                    {profileNote(selectedProfile)}
                  </small>
                  {selectedProfile.createdBy &&
                    person(selectedProfile.createdBy) && (
                      <small>
                        Added by {person(selectedProfile.createdBy).name}
                      </small>
                    )}
                </p>
              </div>
              <div className="profile-commands">
                <Button
                  variant="outline"
                  aria-label={`Center on ${selectedProfile.name}`}
                  disabled={selected === origin}
                  onClick={() => center(selectedProfile.id)}
                >
                  <LocateFixed />
                  Center
                </Button>
                <Button
                  aria-label={`Trace path to ${selectedProfile.name}`}
                  disabled={selected === origin}
                  onClick={traceToSelected}
                >
                  <Route />
                  Trace path
                </Button>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Close selection"
                className="close-selection"
                onClick={(event) => {
                  setSelected(undefined);
                  if (event.detail === 0)
                    searchInput.current?.focus({ preventScroll: true });
                }}
              >
                <X />
              </Button>
              {selectedProfile.id !== viewer &&
                renderAddRelationship?.(
                  selectedProfile,
                  profileNote(selectedProfile),
                )}
            </div>
          )}
          <div className="map-info">
            <div className="map-heading">
              <div className="focus-identity">
                {!dest && (
                  <ProfileAvatar person={person(origin)} isDemo={isDemo} />
                )}
                <div className="focus-identity-text">
                  <small>
                    {dest
                      ? path
                        ? "Shortest path"
                        : "Tracing to"
                      : isDemo && origin === viewer
                        ? "Exploring as"
                        : "Centered on"}
                  </small>
                  <h2 tabIndex={-1} ref={resultHeading}>
                    {person(origin).name}
                    {dest ? " → " + person(dest).name : ""}
                  </h2>
                </div>
              </div>
              {(origin !== viewer || dest) && (
                <Button variant="outline" onClick={() => center(viewer)}>
                  <LocateFixed />
                  Back to me
                </Button>
              )}
            </div>
            <p
              role="status"
              aria-label="Path feedback"
              className={
                currentTrace?.announcement.inline ? "path-notice" : "sr-only"
              }
            >
              {currentTrace?.announcement.text}
            </p>
            {dest && (
              <div className="details path-summary">
                <h3>
                  {path ? (
                    <button
                      type="button"
                      className="itinerary-toggle"
                      aria-expanded={itineraryOpen}
                      aria-controls={itineraryId}
                      onClick={() => setItineraryOpen(!itineraryOpen)}
                    >
                      {degreesOfSeparation(path)}
                      <ChevronDown aria-hidden="true" size={17} />
                    </button>
                  ) : (
                    "No connection yet"
                  )}
                </h3>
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
                {path && (
                  <ol
                    id={itineraryId}
                    className="itinerary"
                    role="list"
                    aria-label="People on this path"
                    hidden={!itineraryOpen}
                  >
                    {path.map((id, index) => (
                      <li key={id}>
                        {profileButton(id)}
                        {pathLinks[index] && (
                          <RelationshipLabel link={pathLinks[index]} />
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
            <div
              className={relationshipsOpen ? "details" : undefined}
              hidden={!relationshipsOpen}
            >
              <div id={relationshipsId}>
                <h3>Visible relationships</h3>
                <RelationshipTypeLegend
                  showMixed={links.some(
                    (link) => relationshipLine(link) === mixedRelationshipType,
                  )}
                />
                {visibleRelationships.length ? (
                  <ul
                    className="relationship-list"
                    role="list"
                    aria-label="Visible relationships"
                  >
                    {visibleRelationships.map((link) => (
                      <li key={JSON.stringify([link.a, link.b])}>
                        {profileButton(link.a)}
                        <RelationshipLabel link={link} />
                        {profileButton(link.b)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No visible relationships yet.</p>
                )}
              </div>
            </div>
          </div>
          <NetworkMap
            people={people}
            links={links}
            labeledLinks={labeledLinks}
            origin={origin}
            selected={selected}
            destination={dest}
            path={path}
            isDemo={isDemo}
            onSelect={selectProfile}
          >
            <div className="map-relationship-tools">
              <Button
                variant="outline"
                aria-expanded={relationshipsOpen}
                aria-label={
                  relationshipsOpen
                    ? "Hide relationships"
                    : "View relationships"
                }
                aria-controls={relationshipsId}
                onClick={() => setRelationshipsOpen(!relationshipsOpen)}
              >
                Relationships
              </Button>
            </div>
          </NetworkMap>
        </section>
      </div>
    </main>
  );
}
