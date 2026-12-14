import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ConvexReactClient,
  useConvexAuth,
  useMutation,
  useQuery,
} from "convex/react";
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { authClient } from "@/lib/auth-client";
import { api } from "../../convex/_generated/api";
import { AddPersonDialog } from "./add-person-dialog";
import { Explorer } from "./explorer";
import {
  AddRelationshipDialog,
  RelationshipRequestsDialog,
} from "./relationship-controls";
import { Button } from "./ui/button";
import { ProfileClaimLink, ReviewProfileClaim } from "./profile-claim";
const url = import.meta.env.VITE_CONVEX_URL;
const client = url ? new ConvexReactClient(url) : null;
function MemberGraph() {
  const graph = useQuery(api.graph.snapshot);
  const addPerson = useMutation(api.graph.addAccountlessProfile);
  const addRelationship = useMutation(api.graph.addRelationship);
  const createClaim = useMutation(api.graph.createProfileClaim);
  const respond = useMutation(api.graph.respondToRelationshipRequest);
  const requests = useQuery(
    api.graph.relationshipRequests,
    graph ? {} : "skip",
  );
  if (graph === undefined) return <main>Loading graph…</main>;
  if (!graph) {
    return (
      <main>
        <h1>Invitation required</h1>
        <p>
          Your email is verified. Access requires a member profile in this
          community.
        </p>
      </main>
    );
  }

  const people = new Map<string, (typeof graph.people)[number]>(
    graph.people.map((person) => [person.id, person]),
  );
  function describeRequests(items: NonNullable<typeof requests>["received"]) {
    return items.map(({ person, ...request }) => {
      const profile = people.get(person);
      return {
        ...request,
        name: profile?.name ?? "Unavailable profile",
        handle: profile?.handle,
      };
    });
  }

  return (
    <Explorer
      graph={graph}
      renderAddPerson={(select) => (
        <AddPersonDialog
          onAdd={async (name, relationship, typeId) => {
            select(await addPerson({ name, relationship, typeId }));
          }}
        />
      )}
      renderAddRelationship={(profile, note) => {
        const person = people.get(profile.id);
        if (!person) return null;
        const relationship = (
          <AddRelationshipDialog
            key={person.id}
            person={person}
            note={note}
            onAdd={(label, typeId) =>
              addRelationship({ person: person.id, label, typeId })
            }
          />
        );
        if (
          !person.createdBy ||
          (person.createdBy !== graph.viewer && !graph.canModerateClaims)
        )
          return relationship;
        return (
          <div className="profile-relationship-actions" key={person.id}>
            {relationship}
            <ProfileClaimLink
              profile={person.id}
              name={person.name}
              onCreate={createClaim}
            />
          </div>
        );
      }}
      peopleActions={
        requests && (
          <RelationshipRequestsDialog
            received={describeRequests(requests.received)}
            sent={describeRequests(requests.sent)}
            onRespond={(request, response) => respond({ request, response })}
          />
        )
      }
    />
  );
}
function Session() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const loadClaim = useMutation(api.graph.previewProfileClaim);
  const redeemClaim = useMutation(api.graph.redeemProfileClaim);
  const [claimToken, setClaimToken] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("claim") ?? "",
  );
  function closeClaim() {
    const url = new URL(location.href);
    url.hash = "";
    history.replaceState(history.state, "", url);
    setClaimToken("");
  }
  const [email, setEmail] = useState(""),
    [otp, setOtp] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const emailInput = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (sent) codeInput.current?.focus();
  }, [sent]);

  if (isLoading) return <main>Checking session…</main>;
  if (isAuthenticated) {
    const navigation = document.getElementById("app-nav-links");
    const signOut = (
      <Button variant="outline" onClick={() => void authClient.signOut()}>
        Sign out
      </Button>
    );
    return (
      <>
        {claimToken ? (
          <ReviewProfileClaim
            token={claimToken}
            onClose={closeClaim}
            load={loadClaim}
            redeem={redeemClaim}
          />
        ) : (
          <MemberGraph />
        )}
        {navigation ? createPortal(signOut, navigation) : signOut}
      </>
    );
  }
  return (
    <main>
      <h1>Member sign-in</h1>
      <p>
        {claimToken
          ? "Sign in with the email address your claim link was created for."
          : "You need an invitation to join this community."}
      </p>
      <p role="status">{sent ? `Code sent to ${email}.` : ""}</p>
      <form
        className="login"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setBusy(true);
          try {
            const result = sent
              ? await authClient.signIn.emailOtp({ email, otp })
              : await authClient.emailOtp.sendVerificationOtp({
                  email,
                  type: "sign-in",
                });
            if (result.error)
              throw new Error(result.error.message ?? "Sign-in failed.");
            setSent(true);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to sign in.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Email address
          <input
            ref={emailInput}
            required
            type="email"
            autoComplete="email"
            readOnly={sent || busy}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {sent && (
          <label>
            Email code
            <input
              ref={codeInput}
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
            />
          </label>
        )}
        <Button disabled={busy}>{sent ? "Verify code" : "Send code"}</Button>
        {sent && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSent(false);
              setOtp("");
              emailInput.current?.focus();
            }}
          >
            Change email or resend
          </Button>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
export default function MemberApp() {
  return client && import.meta.env.VITE_CONVEX_SITE_URL ? (
    <ConvexBetterAuthProvider client={client} authClient={authClient}>
      <Session />
    </ConvexBetterAuthProvider>
  ) : (
    <main>
      <h1>Member access</h1>
      <p>
        The community owner needs to configure the Convex deployment for member
        sign-in.
      </p>
      <a href="/">Explore the fictional demo</a>
    </main>
  );
}
