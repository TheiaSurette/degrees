import { ConvexError } from "convex/values";
import { Inbox, Link2 } from "lucide-react";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { relationshipLabelLimit, type Person } from "@/lib/graph";
import type { Id } from "../../convex/_generated/dataModel";
import {
  RelationshipTypeName,
  RelationshipTypeSelect,
} from "./relationship-types";
import { generalRelationshipType } from "@/lib/relationship-types";
import { Button } from "./ui/button";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ConvexError && typeof error.data === "string"
    ? error.data
    : fallback;
}

export function AddRelationshipDialog({
  person,
  note,
  onAdd,
}: {
  person: Person;
  note?: string;
  onAdd: (label: string, typeId: string) => Promise<"added" | "requested">;
}) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [typeId, setTypeId] = useState<string>(generalRelationshipType.id);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<"added" | "requested">();
  const needsApproval = person.handle !== undefined;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) {
          setLabel("");
          setTypeId(generalRelationshipType.id);
          setError("");
          setResult(undefined);
        }
      }}
    >
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          className="add-relationship-trigger"
        >
          <Link2 /> Add relationship
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="graph-dialog-overlay" />
        <Dialog.Content className="graph-dialog">
          <Dialog.Title>Add relationship</Dialog.Title>
          <Dialog.Description>
            Describe how you know <strong>{person.name}</strong>
            {note && (
              <>
                {" "}
                <small>{note}</small>
              </>
            )}
            .
            {needsApproval
              ? " They’ll review your request before it appears on the map."
              : " This relationship will appear on the map as unconfirmed."}
          </Dialog.Description>
          {result ? (
            <>
              <p className="relationship-feedback" role="status">
                {result === "added"
                  ? "Relationship added to the graph."
                  : "Relationship request sent."}
              </p>
              <div className="graph-dialog-actions">
                <Dialog.Close asChild>
                  <Button type="button" ref={(button) => button?.focus()}>
                    Done
                  </Button>
                </Dialog.Close>
              </div>
            </>
          ) : (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (pending || !label.trim()) return;
                setPending(true);
                setError("");
                try {
                  setResult(await onAdd(label.trim(), typeId));
                } catch (err) {
                  setError(
                    errorMessage(
                      err,
                      "Couldn’t save the relationship. Try again.",
                    ),
                  );
                } finally {
                  setPending(false);
                }
              }}
            >
              <label>
                How you know each other
                <input
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  required
                  readOnly={pending}
                  maxLength={relationshipLabelLimit}
                  placeholder="e.g. Former classmates"
                />
              </label>
              <RelationshipTypeSelect
                value={typeId}
                onChange={setTypeId}
                disabled={pending}
              />
              {error && <p role="alert">{error}</p>}
              <div className="graph-dialog-actions">
                <Dialog.Close asChild>
                  <Button type="button" variant="outline" disabled={pending}>
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={pending || !label.trim()}>
                  {pending
                    ? "Saving…"
                    : needsApproval
                      ? "Send request"
                      : "Add relationship"}
                </Button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type RelationshipRequest = {
  id: Id<"proposals">;
  name: string;
  handle?: string;
  label: string;
  typeId?: string;
};
type Response = "accept" | "decline" | "withdraw";

export function RelationshipRequestsDialog({
  received,
  sent,
  onRespond,
}: {
  received: RelationshipRequest[];
  sent: RelationshipRequest[];
  onRespond: (id: Id<"proposals">, response: Response) => Promise<unknown>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const statusRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (feedback) statusRef.current?.focus();
  }, [feedback]);

  async function respond(id: Id<"proposals">, response: Response) {
    if (pending) return;
    setPending(true);
    setError("");
    setFeedback("");
    try {
      await onRespond(id, response);
      setFeedback(
        response === "accept"
          ? "Relationship added to the graph."
          : response === "decline"
            ? "Request declined."
            : "Request withdrawn.",
      );
    } catch (err) {
      setError(errorMessage(err, "Couldn’t update this request. Try again."));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog.Root
      onOpenChange={(open) => {
        if (!open) {
          setError("");
          setFeedback("");
        }
      }}
    >
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relationship-requests-trigger"
          aria-label={
            received.length
              ? `Relationship requests, ${received.length} received`
              : "Relationship requests"
          }
          title="Relationship requests"
        >
          <Inbox />
          {!!received.length && (
            <span className="relationship-request-dot" aria-hidden="true" />
          )}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="graph-dialog-overlay" />
        <Dialog.Content className="graph-dialog">
          <Dialog.Title>Relationship requests</Dialog.Title>
          <Dialog.Description>
            Accept a description to add it to the shared graph.
          </Dialog.Description>
          <p
            ref={statusRef}
            className="relationship-feedback"
            role="status"
            tabIndex={-1}
          >
            {feedback}
          </p>
          {error && <p role="alert">{error}</p>}
          <section className="relationship-requests">
            <h3>Received</h3>
            {received.length ? (
              <ul>
                {received.map(({ id, name, handle, label, typeId }) => (
                  <li key={id}>
                    <strong>{name}</strong>
                    {handle && (
                      <>
                        {" "}
                        <small>@{handle}</small>
                      </>
                    )}
                    <p>{label}</p>
                    <RelationshipTypeName typeId={typeId} />
                    <div className="graph-dialog-actions">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={pending}
                        aria-label={`Decline ${label} from ${handle ? `${name} @${handle}` : name}`}
                        onClick={() => void respond(id, "decline")}
                      >
                        Decline
                      </Button>
                      <Button
                        type="button"
                        disabled={pending}
                        aria-label={`Accept ${label} from ${handle ? `${name} @${handle}` : name}`}
                        onClick={() => void respond(id, "accept")}
                      >
                        Accept
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No received requests.</p>
            )}
          </section>
          <section className="relationship-requests">
            <h3>Sent</h3>
            {sent.length ? (
              <ul>
                {sent.map(({ id, name, handle, label, typeId }) => (
                  <li key={id}>
                    <strong>{name}</strong>
                    {handle && (
                      <>
                        {" "}
                        <small>@{handle}</small>
                      </>
                    )}
                    <p>{label}</p>
                    <RelationshipTypeName typeId={typeId} />
                    <div className="graph-dialog-actions">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={pending}
                        aria-label={`Withdraw ${label} to ${handle ? `${name} @${handle}` : name}`}
                        onClick={() => void respond(id, "withdraw")}
                      >
                        Withdraw
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No sent requests.</p>
            )}
          </section>
          <div className="graph-dialog-actions">
            <Dialog.Close asChild>
              <Button type="button" variant="outline">
                Done
              </Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
