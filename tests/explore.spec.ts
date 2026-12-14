import { test, expect } from "@playwright/test";
test("search, trace alternate routes, recenter and return home", async ({
  page,
}) => {
  await page.goto("/?demo=small");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map.locator("canvas").first()).toBeVisible();
  const bounds = await map.boundingBox();
  const viewport = page.viewportSize()!;
  expect(bounds).toMatchObject({
    x: 0,
    y: 0,
    width: viewport.width,
    height: viewport.height,
  });
  const search = page.getByRole("textbox", { name: "Find a person" });
  await search.fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
  await page
    .getByRole("button", { name: "Trace path to Sam Ortiz" })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "2 degrees of separation" }),
  ).toBeVisible();
  const degrees = page.getByRole("button", { name: "2 degrees of separation" });
  await expect(degrees).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("list", { name: "People on this path" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Maya Chen → Sam Ortiz" }),
  ).toBeFocused();
  await degrees.press("Enter");
  const itinerary = page.getByRole("list", { name: "People on this path" });
  await expect(itinerary.getByRole("button")).toHaveText([
    /Maya Chen$/,
    /Jules Rivera$/,
    /Sam Ortiz$/,
  ]);
  await expect(itinerary.locator(".relationship-label")).toHaveText([
    "bandmates",
    "studio mates",
  ]);
  await expect(itinerary.locator("img")).toHaveCount(3);
  await expect(
    itinerary.getByRole("button", { name: "Jules Rivera" }),
  ).toHaveCSS("text-decoration-line", "none");
  await page.getByRole("button", { name: "Show another path" }).click();
  await expect(itinerary).toContainText("Alex Morgan");
  await degrees.press("Enter");
  await expect(itinerary).toHaveCount(0);
  await page
    .getByRole("button", { name: "Center on Sam Ortiz" })
    .press("Enter");
  await expect(page.getByRole("heading", { name: "Sam Ortiz" })).toBeFocused();
  await expect(
    page.getByRole("button", { name: "View relationships" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to me" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Maya Chen" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Back to me" })).toHaveCount(0);
  await page.getByRole("button", { name: "Browse people" }).click();
  const imani = page.getByRole("button", { name: /Imani Reed @imani/ });
  await expect(imani.locator(".avatar")).toHaveText("IR");
  await expect(imani.locator("img")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("the selected and centered cards show photos or initials", async ({
  page,
}) => {
  await page.goto("/?demo=small");
  const centered = page.locator(".map-heading");
  await expect(
    centered.getByRole("heading", { name: "Maya Chen" }),
  ).toBeVisible();
  await expect(centered.locator(".avatar img")).toBeVisible();

  const search = page.getByRole("textbox", { name: "Find a person" });
  await search.fill("@jules");
  await page.getByRole("button", { name: /Jules Rivera @jules/ }).click();
  const selected = page.getByRole("group", { name: "Selected profile" });
  await expect(selected.locator(".avatar img")).toBeVisible();

  await search.fill("@theo");
  await page.getByRole("button", { name: /Theo Park @theo/ }).click();
  await expect(selected.locator(".avatar")).toHaveText("TP");
  await selected.getByRole("button", { name: "Center on Theo Park" }).click();
  await expect(
    centered.getByRole("heading", { name: "Theo Park" }),
  ).toBeVisible();
  await expect(centered.locator(".avatar")).toHaveText("TP");
});

test("switching graph views animates unless reduced motion is requested", async ({
  page,
}) => {
  const map = page.getByRole("img", { name: /Relationship map/ });
  await page.goto("/?demo=small");
  await expect(map.locator("canvas").first()).toBeVisible();
  await expect(map).toHaveAccessibleName(/7 people/);
  await page.getByRole("textbox", { name: "Find a person" }).fill("@sam");
  await page.getByRole("button", { name: /Sam Ortiz @sam/ }).click();
  await page.getByRole("button", { name: "Trace path to Sam Ortiz" }).click();
  await expect(map).toHaveAttribute("data-map-moving", "");
  await expect(map).not.toHaveAttribute("data-map-moving");
  await expect(map).toHaveAccessibleName(/7 people/);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Back to me" }).click();
  await expect(page.getByRole("heading", { name: "Maya Chen" })).toBeFocused();
  await expect(map.locator("canvas").first()).toBeVisible();
  await expect(map).not.toHaveAttribute("data-map-moving");
  await expect(map).toHaveAccessibleName(/7 people/);
});

test("the public demo can find and trace a person in the large graph", async ({
  page,
}) => {
  await page.goto("/");
  const map = page.getByRole("img", { name: /relationship map/i });
  await expect(map).toHaveAccessibleName(/247 people.*Dashed nodes/);
  await expect(map.locator("canvas").first()).toBeVisible();

  const search = page.getByRole("textbox", { name: "Find a person" });
  await search.fill("Jamie Bell");
  await expect(
    page.getByRole("button", { name: "Jamie Bell No account · 1 of 2" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Jamie Bell No account · 2 of 2" }),
  ).toBeVisible();
  await search.fill("@jordan.jones");
  await page
    .getByRole("button", { name: "Jordan Jones @jordan.jones" })
    .click();
  await page
    .getByRole("button", { name: "Trace path to Jordan Jones" })
    .click();

  await expect(
    page.getByRole("heading", { name: "Maya Chen → Jordan Jones" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "5 degrees of separation" }).click();
  const itinerary = page.getByRole("list", { name: "People on this path" });
  await expect(itinerary.getByRole("button")).toHaveCount(6);
  await expect(itinerary.getByText("Family", { exact: true })).toBeVisible();
  await expect(itinerary.getByText("Work", { exact: true })).toHaveCount(2);
  await expect(map).toHaveAccessibleName(/247 people/);

  await page.getByRole("button", { name: "Zoom in" }).click();
  const fit = page.getByRole("button", { name: "Fit map" });
  await expect(fit).toBeEnabled();
  await fit.click();
  await expect(fit).toBeDisabled();
});

test("the fitted dense map shows separated background names at a readable size", async ({
  page,
}) => {
  await page.goto("/");
  const names = page.locator(".map-context-name");
  const positions = () =>
    names.evaluateAll((elements) =>
      elements.map((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return {
          id: element.getAttribute("data-person-id"),
          anchor: element.getAttribute("data-anchor"),
          fontSize: getComputedStyle(element).fontSize,
          left,
          right,
          top,
          bottom,
        };
      }),
    );
  await expect.poll(() => names.count()).toBeGreaterThanOrEqual(10);
  const fitted = await positions();
  for (const [index, name] of fitted.entries()) {
    expect(name.fontSize).toBe("11px");
    for (const other of fitted.slice(index + 1)) {
      expect(
        name.left < other.right &&
          name.right > other.left &&
          name.top < other.bottom &&
          name.bottom > other.top,
      ).toBe(false);
    }
  }

  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect
    .poll(async () => JSON.stringify(await positions()))
    .not.toEqual(JSON.stringify(fitted));
  const zoomed = await positions();
  const previous = new Map(fitted.map(({ id, anchor }) => [id, anchor]));
  const retained = zoomed.filter(({ id }) => previous.has(id));
  expect(retained.length).toBeGreaterThan(0);
  for (const { id, anchor, fontSize } of retained) {
    expect(anchor).toBe(previous.get(id));
    expect(fontSize).toBe("11px");
  }
});

test("a hidden graph name is revealed by keyboard, hover, and tap", async ({
  page,
  isMobile,
}) => {
  let releaseFont!: () => void;
  const loadFont = new Promise<void>((resolve) => {
    releaseFont = resolve;
  });
  await page.route(
    "**/assets/dm-sans-latin-wght-normal-*.woff2",
    async (route) => {
      await loadFont;
      await route.continue();
    },
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const explorer = page.getByRole("group", { name: "Explore graph nodes" });
  const callout = page.locator(".map-name-callout");
  const leader = page.locator(".map-callout-leader");
  const focusedName = explorer.getByRole("status");
  try {
    await explorer.focus();
    await expect(explorer).toBeFocused();
    await expect(explorer.locator("canvas")).toHaveCount(0);
  } finally {
    releaseFont();
  }
  await expect(focusedName).toHaveText("Maya Chen");
  await expect(callout).toBeHidden();

  for (let step = 0; step < 12 && !(await callout.isVisible()); step++)
    await explorer.press("ArrowRight");
  await expect(callout).toBeVisible();
  const name = await focusedName.textContent();
  await expect(callout).toHaveText(name!);
  const point = await leader.evaluate((path: SVGPathElement) => {
    const start = path.getPointAtLength(0);
    const towardLabel = path.getPointAtLength(1);
    const viewport = path.ownerSVGElement!.getBoundingClientRect();
    return {
      x: viewport.left + start.x + 3 * (start.x - towardLabel.x),
      y: viewport.top + start.y + 3 * (start.y - towardLabel.y),
    };
  });
  await explorer.press("Escape");
  await expect(callout).toBeHidden();
  await explorer.blur();

  if (isMobile) {
    await page.touchscreen.tap(point.x, point.y);
    await expect(
      page.getByRole("group", { name: "Selected profile" }),
    ).toContainText(name!);
    await expect(callout).toHaveText(name!);
    await expect(callout).toBeVisible();
  } else {
    await page.mouse.move(point.x, point.y);
    await expect(callout).toHaveText(name!);
    await expect(callout).toBeVisible();
    await page.mouse.move(1, 1);
    await expect(callout).toBeHidden();
  }
});

test("graph avatars follow the current neighborhood and traced path", async ({
  page,
  isMobile,
}) => {
  await page.goto("/?demo=small");
  const avatars = page.locator(".map-node-avatar");
  const maya = page.locator('[data-avatar-for="maya"]');
  const jules = page.locator('[data-avatar-for="jules"]');
  const imani = page.locator('[data-avatar-for="imani"]');
  await expect(avatars).toHaveCount(5);
  await expect(maya.locator("img")).toBeVisible();
  await expect(jules.locator("img")).toBeVisible();
  await expect(imani.locator(".avatar")).toHaveText("IR");
  await expect(page.locator('[data-avatar-for="sam"]')).toHaveCount(0);

  const width = (await maya.boundingBox())!.width;
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect
    .poll(async () => (await maya.boundingBox())!.width)
    .toBeGreaterThan(width);
  await page.getByRole("button", { name: "Fit map" }).click();
  await expect(page.getByRole("button", { name: "Fit map" })).toBeDisabled();

  await expect
    .poll(async () => (await maya.boundingBox())!.width)
    .toBeCloseTo(width, 1);
  const { x, y, width: w, height: h } = (await jules.boundingBox())!;
  if (isMobile) await page.touchscreen.tap(x + w / 2, y + h / 2);
  else await page.mouse.click(x + w / 2, y + h / 2);
  await expect(
    page.getByRole("group", { name: "Selected profile" }),
  ).toContainText("Jules Rivera");

  await page.getByRole("textbox", { name: "Find a person" }).fill("@sam");
  await page.getByRole("button", { name: "Sam Ortiz @sam" }).click();
  await page.getByRole("button", { name: "Trace path to Sam Ortiz" }).click();
  await expect(avatars).toHaveCount(3);
  await expect(imani).toHaveCount(0);
  await expect(page.locator('[data-avatar-for="sam"] img')).toBeVisible();
  await expect(maya.locator("img")).toBeVisible();
  await expect(jules.locator("img")).toBeVisible();
});
