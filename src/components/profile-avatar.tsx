import type { Person } from "@/lib/graph";
import demoPortraits from "@/assets/demo-portraits.jpg";

const demoPositions: Record<string, number> = {
  maya: 0,
  jules: 1,
  sam: 2,
  alex: 3,
};

export function ProfileAvatar({
  person,
  isDemo,
}: {
  person: Person;
  isDemo: boolean;
}) {
  const initials = person.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase())
    .join("");
  const position = isDemo ? demoPositions[person.id] : undefined;
  return (
    <span
      className="avatar"
      data-accountless={person.handle === undefined ? "" : undefined}
      aria-hidden="true"
    >
      {initials}
      {person.avatarUrl ? (
        <img
          key={person.avatarUrl}
          src={person.avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      ) : position !== undefined ? (
        <img
          className="avatar-portrait"
          src={demoPortraits}
          alt=""
          style={{
            left: position % 2 ? "-100%" : "0",
            top: position >= 2 ? "-100%" : "0",
          }}
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      ) : null}
    </span>
  );
}
