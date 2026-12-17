// Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";

import { countCategories, renderBrowser, renderCatalog, renderHome, renderMarkdown, renderMissing, renderModule, renderVendor, searchModules } from "../src/render.js";

const modules = [
    { name: "acme_knobs", vendor: "acme", summary: "Rotary knobs and faders", categories: ["widgets"], keywords: ["knob", "fader"], latest: "0.4.2", platforms: ["mac", "linux"], license: "MIT", updated: "2026-12-01" },
    { name: "acme_core", vendor: "acme", summary: "Shared helpers", categories: ["utilities"], latest: "1.0.1", platforms: ["mac"], license: "ISC", cmake: true, updated: "2026-12-13" },
    { name: "beta_reverb", vendor: "beta", summary: "A plate <b>reverb</b>", categories: ["dsp", "audio"], latest: "2.0.0", platforms: ["wasm"], license: "MIT", deprecated: "Use another", updated: "2026-11-02" },
];

const module = {
    name: "acme_knobs", vendor: { id: "acme", name: "Acme Audio" }, summary: "Rotary knobs", categories: ["widgets"], latest: "0.4.2",
    links: { repository: "https://example.com/knobs", homepage: "javascript:alert(1)" }, maintainers: ["octocat"],
    versions: [
        { version: "0.4.2", published: "2026-12-13", source: { git: "https://example.com/knobs.git", commit: "0123456789abcdef" }, license: "MIT", yup: ">=2.0, <4",
          dependencies: { yup_gui: null, acme_core: "^1.0" }, platforms: { declared: ["mac", "linux"], verified: { mac: ["2.0.1"] } } },
        { version: "0.4.1", published: "2026-12-01", source: {}, license: "MIT", yup: ">=2.0", dependencies: {}, platforms: { declared: ["mac"], verified: {} }, yanked: "It <crashes>", cmake: "cmake/acme_knobs.cmake" },
    ],
};

const names = (html) => [...html.matchAll(/href="#\/module\/([a-z_]+)"/g)].map((match) => match[1]);

test("a search needs every word, and puts the modules named after one first", () => {
    assert.deepEqual(searchModules(modules).map((found) => found.name), ["acme_core", "acme_knobs", "beta_reverb"]);
    assert.deepEqual(searchModules(modules, "ACME knob").map((found) => found.name), ["acme_knobs"]);
    assert.deepEqual(searchModules(modules, "helpers core").map((found) => found.name), ["acme_core"]);
    assert.deepEqual(searchModules(modules, "dsp").map((found) => found.name), ["beta_reverb"], "a category is a word too");
    assert.deepEqual(searchModules(modules, "nothing"), []);
});

test("the categories that have modules are counted, in the order of the catalog", () => {
    assert.deepEqual(countCategories(modules), [["audio", 1], ["dsp", 1], ["widgets", 1], ["utilities", 1]]);

    const browser = renderBrowser(modules, { category: "dsp" });
    assert.match(browser, /href="#\/"\s*>all<span>3<\/span>/);
    assert.match(browser, /href="#\/category\/dsp" aria-current="true">dsp<span>1<\/span>/);
    assert.equal(renderBrowser([]), "", "an empty registry has nothing to browse");
});

test("the catalog is shelves by category, or one list for a category, a search or the newest", () => {
    const shelves = renderCatalog(modules);
    assert.deepEqual([...shelves.matchAll(/<h2 class="label"><span>(\d+)<\/span>([a-z]+)/g)].map((match) => `${match[1]} ${match[2]}`), ["01 dsp", "02 widgets", "03 utilities"]);
    assert.deepEqual(names(shelves), ["beta_reverb", "acme_knobs", "acme_core"], "a module is on the shelf of its first category only");
    assert.match(shelves, /A plate &lt;b&gt;reverb&lt;\/b&gt;/, "what the registry says is never markup");

    assert.deepEqual(names(renderCatalog(modules, { category: "audio" })), ["beta_reverb"], "a category lists every module that names it");
    assert.deepEqual(names(renderCatalog(modules, { query: "acme" })), ["acme_core", "acme_knobs"]);
    assert.match(renderCatalog(modules, { query: "acme" }), /2 of 3 modules/);
    assert.deepEqual(names(renderCatalog(modules, { sort: "recent" })), ["acme_core", "acme_knobs", "beta_reverb"]);
    assert.deepEqual(names(renderCatalog(modules, { query: "knob", category: "dsp" })), []);
    assert.match(renderCatalog(modules, { query: "knob", category: "dsp" }), /no match/);
});

test("an empty registry says so, and how to change it", () => {
    const home = renderHome([]);
    assert.match(home, /nothing here yet/);
    assert.match(home, /href="#\/publish"/);
    assert.doesNotMatch(home, /id="filter"/);
});

test("a module shows its latest version, or the one asked for", () => {
    const latest = renderModule(module, { readme: "# Knobs\n\nSome `code` and a [link](https://example.com).", known: ["acme_core"] });
    assert.match(latest, /<code>yup add acme_knobs<\/code>/);
    assert.match(latest, /class="built">macos<small>yup 2\.0\.1<\/small>/);
    assert.match(latest, /class="">linux<small>not built yet<\/small>/);
    assert.match(latest, /<a href="#\/module\/acme_core">acme_core<\/a><small>\^1\.0<\/small>/);
    assert.match(latest, /<li>yup_gui<small>yup<\/small><\/li>/, "what the framework provides is no link");
    assert.match(latest, /<h1>Knobs<\/h1>/);
    assert.match(latest, /href="https:\/\/example\.com\/knobs"[^>]*>0123456<\/a>/);
    assert.match(latest, /href="#\/category\/widgets"/);
    assert.doesNotMatch(latest, /javascript:/, "only web links are links");

    const older = renderModule(module, { selected: "0.4.1" });
    assert.match(older, /<code>yup add acme_knobs@=0\.4\.1<\/code>/);
    assert.match(older, /was yanked: It &lt;crashes&gt;/);
    assert.match(older, /brings CMake code/);
});

test("markdown is escaped before it becomes markup", () => {
    const html = renderMarkdown("## Title\n\n<script>alert(1)</script> **bold** [x](javascript:alert(1))\n\n- one\n- two\n\n```\n<b>code</b>\n```");
    assert.match(html, /<h2>Title<\/h2>/);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /<strong>bold<\/strong>/);
    assert.match(html, /<ul>\s*<li>one<\/li>\s*<li>two<\/li>\s*<\/ul>/);
    assert.match(html, /<pre><code>&lt;b&gt;code&lt;\/b&gt;\s*<\/code><\/pre>/);
    assert.doesNotMatch(html, /<script|href="javascript/);
});

test("module READMEs render tables and highlight tagged examples", () => {
    const html = renderMarkdown("| Library | Has |\n| --- | --- |\n| `core` | *helpers* |");
    assert.match(html, /<th>Library<\/th>/);
    assert.match(html, /<td><em>helpers<\/em><\/td>/);

    for (const language of ["cpp", "c++", "python", "py"])
        assert.match(renderMarkdown(`\`\`\`${language}\nreturn 42\n\`\`\``), /<span class="hljs-keyword">return<\/span>/);
    assert.match(renderMarkdown("```unknown\n<tag>\n```"), /&lt;tag&gt;/);
});

test("a module with an icon shows it over its letters, and one without shows the letters", () => {
    const catalog = renderCatalog([{ ...modules[0], icon: "assets/acme_knobs/icon.png" }, modules[1]], { sort: "recent" });
    assert.match(catalog, /<span class="monogram" aria-hidden="true">kn<img src="index\/v1\/assets\/acme_knobs\/icon\.png" alt="" loading="lazy" data-optional \/><\/span>/);
    assert.match(catalog, /<span class="monogram" aria-hidden="true">co<\/span>/);
});

test("a vendor page lists what is published under its prefix, and a missing page tells what is missing", () => {
    assert.match(renderVendor("acme", modules), /acme publishes 2 modules/);
    assert.match(renderVendor("acme", modules, { id: "acme", name: "Acme <Audio>", url: "https://acme.example/" }), /Acme &lt;Audio&gt; publishes 2 modules/);
    assert.match(renderVendor("acme", modules, { name: "Acme", url: "https://acme.example/" }), /<dt>website<\/dt><dd><a href="https:\/\/acme\.example\/"[^>]*>acme\.example<\/a>/);
    assert.doesNotMatch(renderVendor("acme", modules, { name: "Acme", url: "javascript:alert(1)" }), /website|javascript/);
    assert.match(renderVendor("acme", modules), /<dt>last published<\/dt><dd>2026-12-13<\/dd>/);
    assert.deepEqual(names(renderVendor("acme", modules)), ["acme_knobs", "acme_core"]);
    assert.match(renderVendor("nobody", modules), /Nothing is published under the prefix/);
    assert.match(renderMissing("no module named <x>"), /no module named &lt;x&gt;/);
});
