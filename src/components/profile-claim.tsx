import { useEffect, useRef, useState } from "react";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { Dialog } from "radix-ui";
import type { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { RelationshipTypeName } from "./relationship-types";
import { Button } from "./ui/button";

function message(error: unknown, fallback: string) {
  return error instanceof ConvexError && typeof error.data === "string"
    ? error.data
    : fallback;
}

export function ProfileClaimLink({
  profile,
  name,
  onCreate,
}: {
  profile: Id<"profiles">;
  name: string;
  onCreate: (
    args: FunctionArgs<typeof api.graph.createProfileClaim>,
  ) => Promise<string>;
}) {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const linkInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (link) linkInput.current?.focus();
  }, [link]);
  return (
    <Dialog.Root
      onOpenChange={(open) => {
        if (open) return;
        setEmail("");
        setLink("");
        setCopied(false);
        setError("");
      }}
    >
      <Dialog.Trigger asChild>
        <Button type="button" variant="outline">
          Create claim link
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="graph-dialog-overlay" />
        <Dialog.Content
          className="graph-dialog"
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <Dialog.Title>Claim link for {name}</Dialog.Title>
          <Dialog.Description>
            Share the link privately with this person. They must sign in with
            the email you enter. The link expires in seven days and replaces any
            earlier claim link.
          </Dialog.Description>
          {link ? (
            <div className="login">
              <label>
                Claim link
                <input
                  ref={linkInput}
                  readOnly
                  value={link}
                  onFocus={(event) => event.target.select()}
                />
              </label>
              <p role="status">
                {copied ? "Link copied." : "Link ready to share."}
              </p>
              <div className="graph-dialog-actions">
                <Dialog.Close asChild>
                  <Button variant="outline">Done</Button>
                </Dialog.Close>
                <Button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      setCopied(true);
                      setError("");
                    } catch {
                      setError("Select the link and copy it manually.");
                    }
                  }}
                >
                  Copy link
                </Button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (busy) return;
                setBusy(true);
                setError("");
                try {
                  const token = await onCreate({ profile, email });
                  const url = new URL("/?members", location.origin);
                  url.hash = new URLSearchParams({ claim: token }).toString();
                  setLink(url.href);
                } catch (error) {
                  setError(
                    message(
                      error,
                      "Couldn’t create the claim link. Try again.",
                    ),
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Their email address
                <input
                  type="email"
                  required
                  maxLength={254}
                  readOnly={busy}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <div className="graph-dialog-actions">
                <Dialog.Close asChild>
                  <Button type="button" variant="outline" disabled={busy}>
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button disabled={busy}>
                  {busy ? "Creating…" : "Create claim link"}
                </Button>
              </div>
            </form>
          )}
          {error && <p role="alert">{error}</p>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type Preview = FunctionReturnType<typeof api.graph.previewProfileClaim>;

export function ReviewProfileClaim({
  token,
  onClose,
  load,
  redeem,
}: {
  token: string;
  onClose: () => void;
  load: (
    args: FunctionArgs<typeof api.graph.previewProfileClaim>,
  ) => Promise<Preview>;
  redeem: (
    args: FunctionArgs<typeof api.graph.redeemProfileClaim>,
  ) => Promise<Id<"profiles">>;
}) {
  const [preview, setPreview] = useState<Preview>();
  const [handle, setHandle] = useState("");
  const [confirmed, setConfirmed] = useState(new Set<number>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (preview) title.current?.focus();
  }, [preview]);
  return (
    <main className="profile-claim">
      <h1 ref={title} tabIndex={-1}>
        {preview ? `Claim ${preview.name}` : "Claim a profile"}
      </h1>
      <p>
        {preview
          ? preview.member
            ? `Merge this profile into your account for ${preview.member}.`
            : "Connect this profile to your account and choose your handle."
          : "Open the profile and review its relationships before claiming it."}
      </p>
      <form
        className="login"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            if (!preview) {
              setPreview(await load({ token }));
              return;
            }
            await redeem({
              token,
              handle: preview.member ? undefined : handle,
              confirmed: preview.relationships.flatMap(
                ({ link, label }, index) =>
                  confirmed.has(index) ? [{ link, label }] : [],
              ),
            });
            onClose();
          } catch (error) {
            setError(
              message(error, "Couldn’t continue with this claim. Try again."),
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {preview && !preview.member && (
          <label>
            Your handle
            <input
              required
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              readOnly={busy}
              minLength={2}
              maxLength={30}
              value={handle}
              onChange={(event) => setHandle(event.target.value)}
            />
          </label>
        )}
        {preview && preview.relationships.length > 0 && (
          <fieldset className="claim-relationships" disabled={busy}>
            <legend>Confirm relationships</legend>
            <p>
              Choose the descriptions you agree with. New descriptions you leave
              unchecked become private requests you can review later.
            </p>
            {preview.relationships.map(
              ({ link, name, handle, label, typeId }, index) => (
                <label key={JSON.stringify([link, label])}>
                  <input
                    type="checkbox"
                    checked={confirmed.has(index)}
                    onChange={(event) => {
                      const next = new Set(confirmed);
                      if (event.target.checked) next.add(index);
                      else next.delete(index);
                      setConfirmed(next);
                    }}
                  />
                  <span>
                    <strong>{name}</strong> <small>@{handle}</small>
                    <span className="claim-description">
                      {label} <RelationshipTypeName typeId={typeId} />
                    </span>
                  </span>
                </label>
              ),
            )}
          </fieldset>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="graph-dialog-actions">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button disabled={busy}>
            {busy
              ? "Please wait…"
              : preview
                ? preview.member
                  ? "Merge profile"
                  : "Claim profile"
                : "Review profile"}
          </Button>
        </div>
      </form>
    </main>
  );
}
