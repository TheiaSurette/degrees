import { ConvexError } from "convex/values";
import { UserRoundPlus } from "lucide-react";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { profileNameLimit, relationshipLabelLimit } from "@/lib/graph";
import { Button } from "./ui/button";

export function AddPersonDialog({
  onAdd,
}: {
  onAdd: (name: string, relationship?: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setName("");
      setRelationship("");
      setError("");
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!busy) changeOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="add-person-trigger"
          aria-label="Add a person"
          title="Add a person"
        >
          <UserRoundPlus />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="add-person-overlay" />
        <Dialog.Content className="add-person-dialog">
          <Dialog.Title>Add a person</Dialog.Title>
          <Dialog.Description>
            Add someone without an account to the shared graph.
          </Dialog.Description>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy) return;
              setError("");
              setBusy(true);
              try {
                await onAdd(name.trim(), relationship.trim() || undefined);
                changeOpen(false);
              } catch (err) {
                setError(
                  err instanceof ConvexError && typeof err.data === "string"
                    ? err.data
                    : "Couldn’t add this person. Try again.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Display name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={profileNameLimit}
                readOnly={busy}
                placeholder="e.g. Alex Morgan"
              />
            </label>
            <label>
              Relationship to you <small>(optional)</small>
              <input
                value={relationship}
                onChange={(event) => setRelationship(event.target.value)}
                maxLength={relationshipLabelLimit}
                readOnly={busy}
                placeholder="e.g. Former classmates"
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="add-person-actions">
              <Dialog.Close asChild>
                <Button type="button" variant="outline" disabled={busy}>
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" disabled={busy || !name.trim()}>
                {busy ? "Adding…" : "Add person"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
