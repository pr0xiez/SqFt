// Copies shipped screens out of the running app as canvas boards.
// Setup and publishing steps: SKILL.md. Usage: node capture.mjs
//
// Each board is the page's rendered DOM plus the app's compiled CSS, so it uses
// the same Tailwind classes as the code and can be edited on the canvas.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import postcss from "postcss";

const BASE = process.env.BASE_URL ?? "http://localhost:3111";
const DB = "sqft_design_capture";
const OUT = resolve("design-canvas-out");
const PROJECT = `${OUT}/project`;
const SHOTS = `${OUT}/shots`;
const REVIEW_TOKEN = "designcapture".padEnd(43, "0");

if (!/\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${BASE}/`))
  throw new Error("Capture from a local dev server only.");

const setEstimateStatus = (status, sentAt) =>
  execFileSync("psql", [
    "-q",
    "-d",
    DB,
    "-c",
    `update "Estimate" set status='${status}', "sentAt"=${sentAt} where id=1`,
  ]);

// `name` is the board's file name. The canvas needs its first board to be
// called Main. `prep` runs before the screen is opened.
const SCREENS = [
  {
    name: "EstimateReview",
    title: "Customer estimate review",
    path: `/estimate-review/${REVIEW_TOKEN}`,
    loggedOut: true,
    prep: () => setEstimateStatus("sent", "now() - interval '2 days'"),
  },
  { name: "Main", phoneName: "DashboardPhone", title: "Dashboard", path: "/" },
  { name: "Estimates", title: "Estimates list", path: "/estimates" },
  {
    name: "EstimateBuilder",
    title: "Estimate builder",
    path: "/estimates/1",
    // The builder is only editable while the estimate is a draft.
    prep: () => setEstimateStatus("draft", "null"),
  },
];

const VIEWPORTS = [
  { phone: false, width: 1280, height: 900 },
  { phone: true, width: 390, height: 844 },
];

const FONTS =
  "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&amp;family=JetBrains+Mono:wght@100..800&amp;display=swap";

const boardFile = (screen, phone) =>
  `${phone ? (screen.phoneName ?? `${screen.name}Phone`) : screen.name}.dc.html`;

// Links between captured screens work on the canvas; every other link is inert.
const linksFor = (phone) =>
  Object.fromEntries(
    SCREENS.filter((s) => !s.loggedOut).map((s) => [
      s.path,
      boardFile(s, phone),
    ])
  );

/** Runs in the page: returns the screen's cleaned-up markup. */
function extract({ phone, links, board }) {
  // The app shell scrolls inside a fixed-height box. Let it grow instead.
  const main = document.querySelector("main");
  const shell = main?.closest("div.flex.h-\\[100dvh\\]");
  if (shell) {
    shell.style.cssText += "height:auto;min-height:100vh;overflow:visible";
    main.style.cssText += "overflow:visible;min-width:0";
    if (!phone)
      for (const child of shell.children)
        if (child !== main && child.getBoundingClientRect().width > 0)
          child.style.cssText += "height:auto;align-self:stretch";
  }

  // Form state lives in properties; write it into the markup.
  for (const el of document.querySelectorAll("input")) {
    if (el.type === "checkbox" || el.type === "radio")
      el.toggleAttribute("checked", el.checked);
    else el.setAttribute("value", el.value);
  }
  for (const el of document.querySelectorAll("textarea"))
    el.textContent = el.value;
  for (const el of document.querySelectorAll("select"))
    el.setAttribute("value", el.value);

  const skip = "script,template,link,nextjs-portal,next-route-announcer";
  const tops = shell
    ? [shell]
    : [...document.body.children].filter(
        (el) => !el.matches(`${skip},style`) && !el.hidden
      );
  const root = document.createElement("div");
  root.append(...tops.map((el) => el.cloneNode(true)));
  for (const el of root.querySelectorAll(skip)) el.remove();

  // ListTable writes its layout as a <style> scoped by a class from useId,
  // which repeats between pages. Make the class unique to this board and hand
  // the rules back, to be added to the shared stylesheet.
  let css = "";
  for (const [i, style] of [...root.querySelectorAll("style")].entries()) {
    const table = style.parentElement;
    const scope = [...table.classList].find((c) => /^lt-/.test(c));
    if (scope) {
      const unique = `lt-${board}-${i}`;
      table.classList.replace(scope, unique);
      css += `${style.textContent.replace(new RegExp(`\\.${scope}(?![\\w-])`, "g"), `.${unique}`)}\n`;
    }
    style.remove();
  }

  const comments = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const found = [];
  while (comments.nextNode()) found.push(comments.currentNode);
  for (const node of found) node.remove();

  const drop =
    /^(data-|on|autocomplete$|tabindex$|spellcheck$|autocorrect$|autocapitalize$|enterkeyhint$|inputmode$|suppress)/;
  const keep = /^data-(active|state|selected|density|open|expanded)$/;
  for (const el of root.querySelectorAll("*")) {
    for (const { name } of [...el.attributes])
      if (drop.test(name) && !keep.test(name)) el.removeAttribute(name);
    if (el.tagName === "A") {
      const path = (el.getAttribute("href") ?? "").split("?")[0];
      const builder = /^\/estimates\/\d+$/.test(path) && links["/estimates/1"];
      el.setAttribute("href", links[path] ?? (builder || "#"));
      el.removeAttribute("target");
    }
  }
  root.normalize();

  return {
    html: root.innerHTML,
    css,
    images: root.querySelectorAll("img").length,
    height: Math.ceil(
      shell
        ? shell.getBoundingClientRect().height
        : document.documentElement.scrollHeight
    ),
  };
}

const boardDoc = ({ title, phone, width, height, html }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}${phone ? " (phone)" : ""}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="${phone ? "sqft-phone.css" : "sqft.css"}">
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="${FONTS}">
<style>
body{margin:0}
</style>
</helmet>
<div data-theme="{{theme}}" style="min-height: 100%; background: var(--bg); color: var(--ink); font-family: var(--font-sans); font-size: 15px; line-height: 1.5; -webkit-font-smoothing: antialiased">${html.replace(
  /(<(?:div|section|main|aside|nav|header|footer|ul|ol|li|article|table|thead|tbody|tr|form|h[1-6]|p|button|a)\b)/g,
  "\n$1"
)}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"theme":{"editor":"enum","options":["light","dark"],"default":"light","section":"Theme"},"$preview":{"width":${width},"height":${height}}}'>
class Component extends DCLogic {
renderVals() {
return { theme: this.props.theme ?? 'light' };
}
}
</script>
</body>
</html>
`;

/** The app's compiled CSS, made to follow a board's `data-theme` and size. */
function boardCss(appCss, listCss, phone) {
  const root = postcss.parse(appCss);
  root.walkAtRules("font-face", (r) => r.remove());
  root.walkComments((c) => c.remove());
  root.walkRules(/__variable|__className/, (r) => r.remove());
  root.walkAtRules("media", (r) => {
    if (/prefers-color-scheme:\s*dark/.test(r.params)) r.remove();
  });
  // Media queries see the canvas window, not the board, so settle them here.
  // Container queries already follow the board.
  if (phone)
    root.walkAtRules("media", (r) => {
      const min = /min-width|width\s*>=/.test(r.params);
      const max = /max-width|width\s*</.test(r.params);
      if (min && !max) r.remove();
      else if (max && !min) r.replaceWith(r.nodes);
    });
  return `/* SqFt app styles, compiled from app/globals.css + Tailwind. Generated from the codebase; do not hand-edit. */
:root{--font-archivo:"Archivo";--font-jetbrains:"JetBrains Mono"}
${root}
[data-theme="dark"],[data-theme="light"]{--accent-hover:color-mix(in oklab,var(--accent) 86%,var(--ink));--accent-wash:color-mix(in oklab,var(--accent) 12%,transparent);--bad:var(--accent-ink)}
${listCss}`;
}

async function logIn(page) {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", "demo@sqft.dev");
  await page.fill("#password", "demo1234");
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), {
      timeout: 60_000,
    }),
    page.click("button[type=submit]"),
  ]);
}

mkdirSync(PROJECT, { recursive: true });
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
const sheets = new Map();
const listCss = { false: "", true: "" };
const boards = {};

for (const screen of SCREENS) {
  screen.prep?.();
  for (const { phone, width, height } of VIEWPORTS) {
    const file = boardFile(screen, phone);
    const context = await browser.newContext({
      viewport: { width, height },
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    if (!screen.loggedOut) await logIn(page);
    const response = await page.goto(BASE + screen.path);
    if (!response?.ok())
      throw new Error(`${screen.path} answered ${response?.status()}`);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page
      .locator("text=/Loading/i")
      .first()
      .waitFor({ state: "detached", timeout: 8000 })
      .catch(() => {});
    await page.waitForTimeout(1200);
    await page.addStyleTag({
      content:
        "nextjs-portal,.tsqd-parent-container{display:none!important}",
    });

    const hrefs = await page.$$eval("link[rel=stylesheet]", (links) =>
      links.map((l) => l.href)
    );
    for (const href of hrefs)
      if (!sheets.has(href))
        sheets.set(href, await (await page.request.get(href)).text());

    const board = file.replace(".dc.html", "");
    const result = await page.evaluate(extract, {
      phone,
      links: linksFor(phone),
      board,
    });
    if (result.images)
      console.warn(`${file}: ${result.images} <img> need uploading by hand`);
    listCss[phone] += result.css;

    const h = Math.max(height, result.height);
    await page.setViewportSize({ width, height: h });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/${board}-app.png` });
    writeFileSync(
      `${PROJECT}/${file}`,
      boardDoc({ title: screen.title, phone, width, height: h, html: result.html })
    );
    boards[file] = { w: width, h };
    await context.close();
  }
}

const appCss = [...sheets.values()].join("\n");
writeFileSync(`${PROJECT}/sqft.css`, boardCss(appCss, listCss.false, false));
writeFileSync(
  `${PROJECT}/sqft-phone.css`,
  boardCss(appCss, listCss.true, true)
);
writeFileSync(`${OUT}/sizes.json`, `${JSON.stringify(boards, null, 2)}\n`);

// Render each board by itself, to compare with the app screenshot beside it.
for (const [file, { w, h }] of Object.entries(boards)) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(pathToFileURL(`${PROJECT}/${file}`).href);
  await page.evaluate(() => {
    document.querySelector("x-dc").style.display = "block";
    document.querySelector("[data-theme]").dataset.theme = "light";
  });
  await page.waitForTimeout(700);
  await page.screenshot({
    path: `${SHOTS}/${file.replace(".dc.html", "")}-board.png`,
  });
  console.log(file, `${w}x${h}`);
  await page.close();
}
await browser.close();
