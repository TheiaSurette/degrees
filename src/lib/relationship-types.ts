import { community, type LinkPattern } from "../community";
import type { Link } from "./graph";

export const generalRelationshipType = {
  id: "general",
  name: "General",
  color: "#5b756c",
  pattern: "solid",
} as const;

export const mixedRelationshipType = {
  name: "Mixed types",
  color: "#435064",
  pattern: "dash-dot",
} as const;

export const relationshipTypes = [
  generalRelationshipType,
  ...community.relationshipTypes,
];

export const linePatterns: Record<LinkPattern, readonly number[]> = {
  solid: [],
  "long-dash": [12, 5],
  dashed: [6, 4],
  dotted: [2, 4],
  "dash-dot": [9, 4, 2, 4],
};

export function relationshipType(typeId?: string) {
  return (
    relationshipTypes.find(({ id }) => id === typeId) ?? generalRelationshipType
  );
}

export function relationshipDescriptions({ labels, labelTypes }: Link) {
  const types = new Map(
    labelTypes?.map(({ label, typeId }) => [label, typeId]),
  );
  return labels.map((label) => ({
    label,
    type: relationshipType(types.get(label)),
  }));
}

export function relationshipLine(link: Link) {
  if (!link.labelTypes?.length) return generalRelationshipType;
  const descriptions = relationshipDescriptions(link);
  const type = descriptions[0]?.type ?? generalRelationshipType;
  return descriptions.some(({ type: item }) => item.id !== type.id)
    ? mixedRelationshipType
    : type;
}
