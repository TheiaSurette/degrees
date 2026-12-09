import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AddPersonDialog } from "@/components/add-person-dialog";
import { Explorer } from "@/components/explorer";
import {
  AddRelationshipDialog,
  RelationshipRequestsDialog,
} from "@/components/relationship-controls";
import type { Id } from "../../convex/_generated/dataModel";
import { demo } from "@/lib/demo";
import type { Link } from "@/lib/graph";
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
    },
  ]);
  const created = useRef(0);
  window.updateRelationships = setLinks;
  return (
    <Explorer
      graph={{ ...demo, people, links }}
      peopleActions={
        <RelationshipRequestsDialog
          received={incoming}
          sent={[]}
          onRespond={async (_request, response) => {
            if (response === "accept") {
              setLinks((current) => [
                ...current,
                { a: demo.viewer, b: "sam", labels: ["Volunteers"] },
              ]);
            }
            setIncoming([]);
          }}
        />
      }
      renderAddPerson={(select) => (
        <AddPersonDialog
          onAdd={async (name, relationship) => {
            const id = `accountless-${++created.current}`;
            setPeople((current) => [...current, { id, name }]);
            if (relationship) {
              setLinks((current) => [
                ...current,
                { a: demo.viewer, b: id, labels: [relationship] },
              ]);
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
          onAdd={async (label) => {
            if (person.handle !== undefined) return "requested";
            setLinks((current) => [
              ...current,
              { a: demo.viewer, b: person.id, labels: [label] },
            ]);
            return "added";
          }}
        />
      )}
    />
  );
}

createRoot(document.getElementById("root")!).render(<Fixture />);
