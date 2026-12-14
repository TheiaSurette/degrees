import {
  generalRelationshipType,
  linePatterns,
  mixedRelationshipType,
  relationshipDescriptions,
  relationshipType,
  relationshipTypes,
} from "@/lib/relationship-types";
import type { Link } from "@/lib/graph";
import type { LinkPattern } from "@/community";

function LineSwatch({
  color,
  pattern,
}: {
  color: string;
  pattern: LinkPattern;
}) {
  let end = 0;
  const stops = linePatterns[pattern].map((length, index) => {
    const start = end;
    end += length;
    return `${index % 2 ? "transparent" : color} ${start}px ${end}px`;
  });
  return (
    <span
      className="relationship-swatch"
      aria-hidden="true"
      style={{
        background: stops.length
          ? `repeating-linear-gradient(to right, ${stops.join(", ")})`
          : color,
      }}
    />
  );
}

export function RelationshipTypeSelect({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (typeId: string) => void;
  disabled: boolean;
}) {
  if (relationshipTypes.length < 2) return null;
  return (
    <label>
      Relationship type
      <span className="relationship-type-field">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        >
          {relationshipTypes.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <LineSwatch {...relationshipType(value)} />
      </span>
    </label>
  );
}

export function RelationshipTypeName({ typeId }: { typeId?: string }) {
  const type = relationshipType(typeId);
  if (type === generalRelationshipType) return null;
  return (
    <small className="relationship-type-name">
      <LineSwatch {...type} />
      {type.name}
    </small>
  );
}

export function RelationshipLabel({ link }: { link: Link }) {
  return (
    <span className="relationship-label">
      {link.unconfirmed || link.labelTypes?.length ? (
        <span className="relationship-descriptions">
          {relationshipDescriptions(link).map(({ label, type }, index) => (
            <span key={index}>
              {label}
              <RelationshipTypeName typeId={type.id} />
            </span>
          ))}
          {link.unconfirmed && (
            <small className="accountless-note">Unconfirmed</small>
          )}
        </span>
      ) : (
        link.labels.join(", ")
      )}
    </span>
  );
}

export function RelationshipTypeLegend({ showMixed }: { showMixed: boolean }) {
  if (relationshipTypes.length < 2) return null;
  const types = showMixed
    ? [...relationshipTypes, mixedRelationshipType]
    : relationshipTypes;
  return (
    <details className="relationship-type-legend">
      <summary>Link types</summary>
      <ul role="list">
        {types.map((type) => (
          <li key={type.name}>
            <LineSwatch {...type} />
            {type.name}
          </li>
        ))}
      </ul>
    </details>
  );
}
