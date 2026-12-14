import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AddPersonDialog } from "@/components/add-person-dialog";
import {
  ProfileClaimLink,
  ReviewProfileClaim,
} from "@/components/profile-claim";
import { Explorer } from "@/components/explorer";
import {
  AddRelationshipDialog,
  RelationshipRequestsDialog,
} from "@/components/relationship-controls";
import type { Id } from "../../convex/_generated/dataModel";
import { demo } from "@/lib/demo";
import { between, type Link } from "@/lib/graph";
import { generalRelationshipType } from "@/lib/relationship-types";
import "@/style.css";

declare global {
  interface Window {
    updateRelationships: (links: Link[]) => void;
  }
}

function Fixture() {
  const [links, setLinks] = useState(demo.links);
  const [people, setPeople] = useState(demo.people);
  const [incoming, setIncoming] = useState([
    {
      id: "fixture-request" as Id<"proposals">,
      name: "Sam Ortiz",
      handle: "sam",
      label: "Volunteers",
      typeId: "work",
    },
  ]);
  const created = useRef(0);
  window.updateRelationships = setLinks;

  function saveLabel(person: string, label: string, typeId?: string) {
    setLinks((current) => {
      const existing = between(current, demo.viewer, person);
      const link = existing ?? {
        a: demo.viewer,
        b: person,
        labels: [],
        ...(person.startsWith("accountless-") ? { unconfirmed: true } : {}),
      };
      const next = {
        ...link,
        labels: [...link.labels, label],
        ...(typeId && typeId !== generalRelationshipType.id
          ? { labelTypes: [...(link.labelTypes ?? []), { label, typeId }] }
          : {}),
      };
      return existing
        ? current.map((edge) => (edge === existing ? next : edge))
        : [...current, next];
    });
  }

  return (
    <Explorer
      graph={{ ...demo, people, links }}
      peopleActions={
        <RelationshipRequestsDialog
          received={incoming}
          sent={[]}
          onRespond={async (_request, response) => {
            if (response === "accept") {
              saveLabel("sam", "Volunteers", incoming[0].typeId);
            }
            setIncoming([]);
          }}
        />
      }
      renderAddPerson={(select) => (
        <AddPersonDialog
          onAdd={async (name, relationship, typeId) => {
            const id = `accountless-${++created.current}`;
            setPeople((current) => [
              ...current,
              { id, name, createdBy: demo.viewer },
            ]);
            if (relationship) {
              saveLabel(id, relationship, typeId);
            }
            select(id);
          }}
        />
      )}
      renderAddRelationship={(person, note) => (
        <AddRelationshipDialog
          key={person.id}
          person={person}
          note={note}
          onAdd={async (label, typeId) => {
            if (person.handle !== undefined) return "requested";
            saveLabel(person.id, label, typeId);
            return "added";
          }}
        />
      )}
    />
  );
}

function ClaimFixture() {
  const [request, setRequest] = useState("");
  const [done, setDone] = useState(false);
  return (
    <>
      <ProfileClaimLink
        profile={"profile-alex" as Id<"profiles">}
        name="Alex Morgan"
        onCreate={async ({ email }) => {
          setRequest(email);
          return "a".repeat(64);
        }}
      />
      {done ? (
        <p role="status">{request}</p>
      ) : (
        <ReviewProfileClaim
          token={"a".repeat(64)}
          onClose={() => setDone(true)}
          load={async () => ({
            name: "Alex Morgan",
            member: null,
            relationships: [
              {
                link: "link-maya" as Id<"relationships">,
                name: "Maya Chen",
                handle: "maya",
                label: "Classmates",
                typeId: "friendship",
              },
              {
                link: "link-jules" as Id<"relationships">,
                name: "Jules Rivera",
                handle: "jules",
                label: "Former coworkers",
                typeId: "work",
              },
            ],
          })}
          redeem={async ({ handle, confirmed }) => {
            setRequest(JSON.stringify({ handle, confirmed }));
            return "profile-alex" as Id<"profiles">;
          }}
        />
      )}
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  new URLSearchParams(location.search).has("claim") ? (
    <ClaimFixture />
  ) : (
    <Fixture />
  ),
);
