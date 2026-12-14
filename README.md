# Degrees

An MIT-licensed relationship map for communities. Each fork owns one graph. The public demo has 247 fictional people, including members and accountless profiles, with General, Family, Friendship, Work, and mixed links. The compact seven-person demo is available at `/?demo=small`.

## Run the demo

Use Node 22.12+ and pnpm 10.12.1. Run `pnpm install --frozen-lockfile` and `pnpm dev`, then open the URL Vite prints. Search for Sam, choose **Trace path to Sam Ortiz**, and switch between routes. **Center on Sam Ortiz** explores Sam’s neighborhood.

## Make it yours

1. Fork the repository and clone your fork. Change the community name, map title, accent, and relationship types in `src/community.ts`.
2. Edit the fictional people and relationships in `src/lib/demo.ts`. The public demo at `/` is bundled into the browser. Keep real people and relationships out of this fixture.
3. Extend `src/lib/graph.ts` for graph behavior, `src/components/` for UI, and `convex/schema.ts` for stored data. Add shadcn/ui components with `pnpm dlx shadcn@latest add <component>`.

## Connected development

Run `pnpm dev:backend` to select your own Convex development project or `CONVEX_AGENT_MODE=anonymous pnpm dev:backend` for a local backend. Use the frontend URLs shown in `.env.example`. On the Convex deployment configure `SITE_URL` to the frontend origin, a random `BETTER_AUTH_SECRET`, and `RESEND_API_KEY` and `EMAIL_FROM` for a verified sender. Keep all secrets on the backend.

The **Member sign-in** link opens the Better Auth email-code flow. The authenticated graph query requires a profile bound to the verified identity. An account without a profile sees an invitation-required screen. An existing member can create a claim link from the card of an accountless profile they added. Share the link privately with the invited person so they can sign in with that address and review the profile’s relationships. Set `DEGREES_MODERATOR_EMAILS` on Convex to a comma-separated list of verified member emails to let designated moderators issue claim links when the creator is unavailable. First-member bootstrap and general membership invitations are separate from profile claims. See [product decisions](docs/product-decisions.md).

## Configure relationship types

Edit `community.relationshipTypes` in `src/community.ts` and deploy the updated app and Convex functions. Give each type a stable, unique `id`, a display `name`, a hex `color`, and a `pattern` from `solid`, `long-dash`, `dashed`, `dotted`, or `dash-dot`. Use distinct patterns and colors so links are distinguishable at a glance. The **Link types** legend is in the Relationships card.

Keep the ID when renaming or restyling a type so saved descriptions and pending requests use the new name and style. If you remove a type, those descriptions display as **General**. The ID `general` is reserved for descriptions without a custom type.

## Verify and deploy

Run `pnpm check` for graph tests, type checking and the production build. Install Chromium using `pnpm exec playwright install chromium`, then run `pnpm test:e2e` for desktop and mobile exploration tests. GitHub Actions runs the same checks.

Run `./scripts/map-snapshots.sh` with Docker to check the six map images in the same pinned Linux Chromium environment as CI. After an intentional visual change, run `./scripts/map-snapshots.sh --update-snapshots=all` and review the three desktop and three mobile images under `tests/map-visual.spec.ts-snapshots/`. Include their updates in the same pull request. CI attaches expected, actual, and difference images when a comparison fails.

Import your fork into Vercel as a Vite project. Set `CONVEX_DEPLOY_KEY` for the matching Convex environment. Set `VITE_CONVEX_SITE_URL` to that deployment’s HTTP actions origin. Configure the backend settings above for the deployed frontend origin. The repository build command deploys Convex and injects `VITE_CONVEX_URL` into the Vite build. Configure preview environments with their own matching backend URLs, secrets, and trusted frontend origin. See the [Convex hosting guide](https://docs.convex.dev/production/hosting/vercel).

To smoke-test email delivery on a configured deployment, open **Member sign-in** in a signed-out browser session. Enter an email address authorized for the test and choose **Send code**. Verify that the browser confirms the request and focuses **Email code**, then confirm that the recipient receives a code.

[Contributing](CONTRIBUTING.md) · [Domain glossary](GLOSSARY.md) · [Auth decision](docs/adr/0001-authentication.md) · [MIT license](LICENSE)

## Issue tracking

Use GitHub Issues in your own fork. Enable Issues under repository settings, and create the five labels listed in [triage labels](docs/agents/triage-labels.md). The Matt Pocock to-spec, to-tickets, and triage skills use the [repo conventions](docs/agents/issue-tracker.md).
