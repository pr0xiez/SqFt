// Builds the Design System artifact's code: the real `components/ui` components
// as one browser script, plus the app's compiled CSS.
// Usage, after capture.mjs: node bundle.mjs <the artifact's project/tokens.css>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";
import postcss from "postcss";

const tokensPath = process.argv[2];
if (!tokensPath) throw new Error("Pass the artifact's tokens.css.");

const ROOT = resolve(import.meta.dirname, "../../..");
const OUT = resolve("design-canvas-out");

// module in components/ui -> what to export from it
const COMPONENTS = {
  Button: ["Button"],
  StatusBadge: ["StatusBadge", "Tag"],
  PageHeader: ["PageHeader", "BackLink", "Breadcrumbs", "MetaSep"],
  Card: ["Card"],
  CardLink: ["CardLink"],
  Stat: ["Stat"],
  TapeMeter: ["TapeMeter"],
  FilterPill: ["FilterPill"],
  SearchInput: ["SearchInput"],
  EmptyState: ["EmptyState", "LoadingRows", "LoadingLine", "ErrorState"],
  BrandMark: ["BrandMark"],
  CrewAvatar: ["CrewAvatar"],
  ListTable: ["ListTable"],
};
const entry = [
  ...Object.entries(COMPONENTS).map(
    ([file, names]) =>
      `export { ${names.join(", ")} } from "@/components/ui/${file}";`
  ),
  `export * as Icons from "@/components/ui/icons";`,
].join("\n");

// The artifact loads React 18 itself; next/link becomes a plain <a>.
const jsxRuntime = `const R=window.React;
const jsx=(type,props,key)=>{const{children,...rest}=props||{};if(key!==undefined)rest.key=key;
return Array.isArray(children)?R.createElement(type,rest,...children):children===undefined?R.createElement(type,rest):R.createElement(type,rest,children)};
module.exports={jsx,jsxs:jsx,Fragment:R.Fragment}`;
const SHIMS = {
  react: "module.exports=window.React",
  "react-dom": "module.exports=window.ReactDOM",
  "react/jsx-runtime": jsxRuntime,
  "react/jsx-dev-runtime": jsxRuntime,
  "next/link": `const R=window.React;
module.exports=R.forwardRef(({prefetch,replace,scroll,...props},ref)=>R.createElement("a",{...props,ref}))`,
};

const result = await build({
  stdin: { contents: entry, resolveDir: ROOT, loader: "ts" },
  bundle: true,
  write: false,
  format: "iife",
  globalName: "SqFt",
  minify: true,
  target: "es2020",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  tsconfig: `${ROOT}/tsconfig.json`,
  plugins: [
    {
      name: "shims",
      setup(b) {
        b.onResolve({ filter: /^(react|react-dom|next)(\/|$)/ }, ({ path }) =>
          path in SHIMS ? { path, namespace: "shim" } : undefined
        );
        b.onLoad({ filter: /.*/, namespace: "shim" }, ({ path }) => ({
          contents: SHIMS[path],
          loader: "js",
        }));
      },
    },
  ],
});
const js = result.outputFiles[0].text;
if (/<\/script|<!--/.test(js)) throw new Error("Bundle would break its page.");

const names = Object.values(COMPONENTS)
  .flat()
  .map((name) => ({ name }));
const header = JSON.stringify({
  format: 4,
  namespace: "SqFt",
  components: names,
});
const dir = `${OUT}/design-system/components`;
mkdirSync(dir, { recursive: true });
writeFileSync(
  `${dir}/bundle.js`,
  `/* @ds-bundle: ${header} */\n${js}\nwindow.SqFt=SqFt;\n`
);

// tokens.css owns the token values, so leave them out of the compiled CSS.
const owned = new Set();
postcss
  .parse(readFileSync(tokensPath, "utf8"))
  .walkDecls(/^--/, (d) => owned.add(d.prop));
const css = postcss.parse(readFileSync(`${OUT}/project/sqft.css`, "utf8"));
css.walkDecls(/^--/, (d) => {
  if (owned.has(d.prop) && !/^--font-/.test(d.prop)) d.remove();
});
css.walkRules((r) => {
  if (!r.nodes.length || /\.lt-[A-Z]/.test(r.selector)) r.remove();
});
css.walkAtRules("container", (r) => {
  if (!r.nodes.length) r.remove();
});
writeFileSync(`${dir}/bundle.css`, css.toString());
console.log(`${dir}: bundle.js ${js.length} bytes, ${names.length} components`);
