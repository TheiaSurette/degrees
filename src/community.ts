export type LinkPattern =
  "solid" | "long-dash" | "dashed" | "dotted" | "dash-dot";

type RelationshipType = {
  id: string;
  name: string;
  color: `#${string}`;
  pattern: LinkPattern;
};

/** Customize this file when forking Degrees for a community. */
export const community = {
  name: "Degrees",
  mapTitle: "Connection atlas",
  accent: "#226252",
  // Use stable, unique IDs. "general" is reserved for the built-in type.
  relationshipTypes: [
    { id: "family", name: "Family", color: "#8e3b61", pattern: "long-dash" },
    {
      id: "friendship",
      name: "Friendship",
      color: "#14675f",
      pattern: "dashed",
    },
    { id: "work", name: "Work", color: "#554486", pattern: "dotted" },
  ] satisfies RelationshipType[],
};
