import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AddPersonDialog } from "@/components/add-person-dialog";
import { Explorer } from "@/components/explorer";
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
  const created = useRef(0);
  window.updateRelationships = setLinks;
  return (
    <Explorer
      graph={{ ...demo, people, links }}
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
    />
  );
}

createRoot(document.getElementById("root")!).render(<Fixture />);
