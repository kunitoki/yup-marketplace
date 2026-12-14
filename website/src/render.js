// The pages of the marketplace, as functions from the index to HTML.
//
// Everything they show comes from the registry, which anyone can write to through a pull request:
// every text is escaped and every address is checked before it reaches the page.

export const INDEX = "index/v1/";

const PLATFORMS = { mac: "macos", ios: "ios", windows: "windows", linux: "linux", android: "android", wasm: "web" };

// The categories of the registry, in the order the catalog shows them, with what each holds.
const CATEGORIES = {
    audio: "Devices, formats and files.",
    dsp: "Filters, effects and analysis.",
    midi: "Messages, devices and sequencing.",
    plugins: "Formats, hosting and parameters.",
    graphics: "Drawing, shaders and images.",
    gui: "Windows, layout and interaction.",
    widgets: "Knobs, meters and controls.",
    "3d": "Scenes, meshes and rendering.",
    data: "Models, storage and serialization.",
    network: "Sockets, protocols and services.",
    scripting: "Languages and bindings.",
    ai: "Models and agents.",
    platform: "What each system offers.",
    utilities: "Small things that help.",
};

export const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const isWebLink = (url) => /^https?:\/\//i.test(String(url ?? ""));
const link = (url, text) => (isWebLink(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text ?? url)}</a>` : esc(text ?? url));
const number = (index) => String(index + 1).padStart(2, "0");
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const moduleUrl = (name, version) => `#/module/${encodeURIComponent(name)}${version ? `/${encodeURIComponent(version)}` : ""}`;

// A name can only break after its underscores.
const breakable = (name) => esc(name).replace(/_/g, "_<wbr>");

const label = (index, text, blurb = "") => `<h2 class="label"><span>${number(index)}</span>${esc(text)}${blurb ? `<span class="blurb">${esc(blurb)}</span>` : ""}</h2>`;

const codeBlock = (name, lines) => `<div class="code-block" data-copy-scope>
    <div class="code-bar"><span>${esc(name)}</span><button type="button" data-copy>copy</button></div>
    <pre class="code">${lines.map((line) => (line.startsWith("#") ? `<span class="comment">${esc(line)}</span>` : `<span class="prompt">$ </span><code>${esc(line)}</code>`)).join("\n")}</pre>
</div>`;

// ---------------------------------------------------------------- markdown

function inline(text) {
    return esc(text)
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

/** The README of a module: headings, paragraphs, lists, code. It is escaped first, so nothing else becomes markup. */
export function renderMarkdown(markdown) {
    const html = [];
    let paragraph = [];
    let list = null;
    let code = null;

    const flush = () => {
        if (paragraph.length)
            html.push(`<p>${inline(paragraph.join(" "))}</p>`);
        if (list)
            html.push(`<${list.kind}>${list.items.map((item) => `<li>${inline(item)}</li>`).join("")}</${list.kind}>`);
        paragraph = [];
        list = null;
    };

    for (const line of String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n")) {
        if (code !== null) {
            if (line.startsWith("```")) {
                html.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
                code = null;
            } else {
                code.push(line);
            }
            continue;
        }

        const heading = line.match(/^(#{1,3})\s+(.*)$/);
        const item = line.match(/^\s*(?:[-*]|(\d+)\.)\s+(.*)$/);

        if (line.startsWith("```")) {
            flush();
            code = [];
        } else if (heading) {
            flush();
            html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
        } else if (item) {
            const kind = item[1] ? "ol" : "ul";
            if (paragraph.length || (list && list.kind !== kind))
                flush();
            list ??= { kind, items: [] };
            list.items.push(item[2]);
        } else if (line.trim() === "") {
            flush();
        } else {
            if (list)
                flush();
            paragraph.push(line.trim());
        }
    }

    if (code !== null)
        html.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);

    flush();
    return html.join("\n");
}

// ----------------------------------------------------------------- catalog

/** The modules that have every word of a query in their name, summary, keywords or categories: the ones named after a word first. */
export function searchModules(modules, query = "") {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);

    return modules
        .map((module) => ({
            module,
            text: [module.name, module.summary, ...(module.keywords ?? []), ...(module.categories ?? [])].join(" ").toLowerCase(),
            score: words.filter((word) => module.name.includes(word)).length,
        }))
        .filter((found) => words.every((word) => found.text.includes(word)))
        .sort((first, second) => second.score - first.score || first.module.name.localeCompare(second.module.name))
        .map((found) => found.module);
}

/** The categories that have modules, in the order of the catalog, with how many each has. */
export function countCategories(modules) {
    const counts = new Map();

    for (const module of modules)
        for (const category of module.categories ?? [])
            counts.set(category, (counts.get(category) ?? 0) + 1);

    const order = [...Object.keys(CATEGORIES), ...[...counts.keys()].filter((category) => !(category in CATEGORIES)).sort()];
    return order.filter((category) => counts.has(category)).map((category) => [category, counts.get(category)]);
}

// A module is told apart by its icon, or by two letters of its own name when it has none. The
// letters are always there, under the icon: one that does not load leaves them.
const monogram = (module) => `<span class="monogram" aria-hidden="true">${esc((module.name.split("_").slice(1).join("") || module.name).slice(0, 2))}${
    module.icon ? `<img src="${esc(INDEX + module.icon)}" alt="" loading="lazy" data-optional />` : ""}</span>`;

const platformList = (module) => (module.platforms ?? []).map((platform) => PLATFORMS[platform] ?? platform).join(" ");

const renderTile = (module) => `<li>
    <a class="tile" href="${moduleUrl(module.name)}">
        ${monogram(module)}
        <span class="tile-text">
            <span class="tile-name">${esc(module.name)}<small>${esc(module.latest)}</small></span>
            <span class="tile-summary">${esc(module.summary)}</span>
            <span class="tile-meta">${esc([platformList(module), module.license, module.cmake ? "cmake" : "", module.deprecated ? "deprecated" : ""].filter(Boolean).join(" · "))}</span>
        </span>
    </a>
</li>`;

const renderTiles = (modules) => `<ul class="tiles">${modules.map(renderTile).join("")}</ul>`;

/** What the catalog shows: every category when nothing is picked, one list for a category or for a search. */
export function renderCatalog(modules, { query = "", category = "", sort = "name" } = {}) {
    if (modules.length === 0) {
        return `<section class="part">
            ${label(0, "nothing here yet", "the registry is open")}
            <p>No module is published yet. A module is a YUP module folder with a <code>yup.yaml</code>: <a href="#/publish">publish</a> tells how the first one gets here.</p>
        </section>`;
    }

    const inCategory = category ? modules.filter((module) => (module.categories ?? []).includes(category)) : modules;
    const found = searchModules(inCategory, query);

    if (sort === "recent")
        found.sort((first, second) => String(second.updated).localeCompare(String(first.updated)) || first.name.localeCompare(second.name));

    if (found.length === 0) {
        return `<section class="part">
            ${label(0, "no match", category ? `in ${category}` : plural(modules.length, "module"))}
            <p class="muted">Nothing is named or described with those words${category ? " in this category" : ""}. Try fewer of them${category ? `, or <a href="#/">every category</a>` : ""}.</p>
        </section>`;
    }

    // A search, a category or the newest first: one list
    if (query.trim() || category || sort === "recent") {
        const title = query.trim() ? "results" : category || "newest first";
        const blurb = query.trim() ? `${found.length} of ${plural(inCategory.length, "module")}` : category ? CATEGORIES[category] ?? "" : plural(found.length, "module");

        return `<section class="part wide">${label(0, title, blurb)}${renderTiles(found)}</section>`;
    }

    // Otherwise the shelves: each module under the category it names first
    return countCategories(modules)
        .map(([name]) => [name, found.filter((module) => (module.categories?.[0] ?? "utilities") === name)])
        .filter(([, shelf]) => shelf.length > 0)
        .map(([name, shelf], index) => `<section class="part wide">${label(index, name, CATEGORIES[name] ?? "")}${renderTiles(shelf)}</section>`)
        .join("\n");
}

/** The controls of the catalog: the search field, the categories and the order. */
export function renderBrowser(modules, { category = "", sort = "name" } = {}) {
    if (modules.length === 0)
        return "";

    const categories = countCategories(modules);
    const pick = (name, text, count) => `<li><a href="${name ? `#/category/${encodeURIComponent(name)}` : "#/"}" ${name === category ? 'aria-current="true"' : ""}>${esc(text)}<span>${count}</span></a></li>`;

    return `<div class="browser">
        <label class="sr-only" for="filter">Search modules</label>
        <input id="filter" class="filter" type="search" placeholder="search, e.g. knobs, reverb, midi" autocomplete="off" spellcheck="false" />
        <div class="sort" role="group" aria-label="Order">
            <button type="button" data-sort="name" aria-pressed="${sort === "name"}">a-z</button>
            <button type="button" data-sort="recent" aria-pressed="${sort === "recent"}">newest</button>
        </div>
    </div>
    <ul class="categories" aria-label="Categories">
        ${pick("", "all", modules.length)}
        ${categories.map(([name, count]) => pick(name, name, count)).join("")}
    </ul>`;
}

export function renderHome(modules, state = {}) {
    return `<h1 class="title">marketplace</h1>
        <p class="lead">Community modules for YUP: widgets, DSP, tools. Every version is checked, built on the platforms it supports and read by a maintainer before it is published, and <code>yup add</code> puts it in a project.</p>
        <div id="browser">${renderBrowser(modules, state)}</div>
        <div id="catalog">${renderCatalog(modules, state)}</div>`;
}

// ------------------------------------------------------------------ module

function renderPlatforms(version) {
    const verified = version.platforms?.verified ?? {};

    return `<ul class="platforms">${(version.platforms?.declared ?? []).map((platform) => {
        const releases = verified[platform] ?? [];
        return `<li class="${releases.length ? "built" : ""}">${esc(PLATFORMS[platform] ?? platform)}<small>${releases.length ? `yup ${esc(releases.join(", "))}` : "not built yet"}</small></li>`;
    }).join("")}</ul>`;
}

/** A module, with its latest version or the one asked for. `known` are the names of the modules of the registry. */
export function renderModule(module, { readme = "", selected = "", known = [] } = {}) {
    const versions = module.versions ?? [];
    const version = versions.find((entry) => entry.version === (selected || module.latest)) ?? versions[0];
    const isLatest = version.version === module.latest;
    const dependencies = Object.entries(version.dependencies ?? {});
    const links = Object.entries(module.links ?? {}).filter(([, url]) => isWebLink(url));
    const source = version.source ?? {};
    const category = module.categories?.[0];
    const screenshots = module.images?.screenshots ?? [];
    let part = 0;

    const warnings = [
        module.deprecated ? `Deprecated: ${esc(module.deprecated)}` : "",
        version.yanked ? `Version ${esc(version.version)} was yanked: ${esc(version.yanked)}` : "",
        version.cmake ? `This module brings CMake code, <code>${esc(version.cmake)}</code>, which runs when a project that uses it is configured.` : "",
    ].filter(Boolean);

    return `<p class="crumbs"><a href="#/">modules</a>${category ? `<a href="#/category/${encodeURIComponent(category)}">${esc(category)}</a>` : ""}<a href="#/vendor/${encodeURIComponent(module.vendor?.id)}">${esc(module.vendor?.name)}</a></p>
        <h1 class="title name">${breakable(module.name)}</h1>
        <p class="lead">${esc(module.summary)}</p>

        ${warnings.map((warning) => `<p class="warning">${warning}</p>`).join("")}

        <div class="module">
            <div class="module-main">
                ${module.images?.cover ? `<img class="cover" src="${esc(INDEX + module.images.cover)}" alt="" data-optional />` : ""}
                ${screenshots.length ? `<div class="shots">${screenshots.map((path) => `<img src="${esc(INDEX + path)}" alt="" loading="lazy" data-optional />`).join("")}</div>` : ""}

                ${readme.trim() ? `<section class="part">${label(part++, "readme")}<div class="readme">${renderMarkdown(readme)}</div></section>` : ""}

                <section class="part">
                    ${label(part++, "about")}
                    <dl class="rows">
                        <dt>categories</dt><dd>${(module.categories ?? []).map((name) => `<span><a href="#/category/${encodeURIComponent(name)}">${esc(name)}</a></span>`).join("")}</dd>
                        ${(module.keywords ?? []).length ? `<dt>keywords</dt><dd>${esc(module.keywords.join(", "))}</dd>` : ""}
                        <dt>tree hash</dt><dd class="muted">${esc(String(version.treeHash ?? "").replace(/^sha256-/, "").slice(0, 16))}</dd>
                    </dl>
                </section>

                <section class="part">
                    ${label(part++, "versions", `${versions.length} published`)}
                    <ul class="links">${versions.map((entry) => `<li><a href="${moduleUrl(module.name, entry.version)}" aria-current="${entry === version}">${esc(entry.version)}<span>${entry.yanked ? "yanked" : esc(entry.published)}</span></a></li>`).join("")}</ul>
                </section>
            </div>

            <aside class="module-side">
                ${codeBlock("install", [`yup add ${module.name}${isLatest ? "" : `@=${version.version}`}`])}

                <h2 class="label"><span>${isLatest ? "latest" : "version"}</span>${esc(version.version)}<span class="blurb">${esc(version.published)}</span></h2>
                <dl class="facts">
                    <dt>license</dt><dd>${esc(version.license)}</dd>
                    <dt>yup</dt><dd>${esc(version.yup)}</dd>
                    <dt>vendor</dt><dd><a href="#/vendor/${encodeURIComponent(module.vendor?.id)}">${esc(module.vendor?.name)}</a></dd>
                    <dt>by</dt><dd>${(module.maintainers ?? []).map((login) => link(`https://github.com/${encodeURIComponent(login)}`, login)).join(", ")}</dd>
                    <dt>source</dt><dd>${link(String(source.git ?? "").replace(/\.git$/, ""), String(source.commit ?? "").slice(0, 7))}</dd>
                    ${links.map(([name, url]) => `<dt>${esc(name)}</dt><dd>${link(url, String(url).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</dd>`).join("")}
                </dl>

                <h2 class="label">platforms</h2>
                ${renderPlatforms(version)}

                <h2 class="label">needs</h2>
                <ul class="needs">${dependencies.length
                    ? dependencies.map(([name, range]) => `<li>${known.includes(name) ? `<a href="${moduleUrl(name)}">${esc(name)}</a>` : esc(name)}<small>${esc(range ?? "yup")}</small></li>`).join("")
                    : '<li class="muted">nothing</li>'}</ul>
            </aside>
        </div>`;
}

/** The modules of a vendor. `vendor` is what one of its modules tells about it: its name and its website. */
export function renderVendor(id, modules, vendor = null) {
    const owned = modules.filter((module) => module.vendor === id);
    const platforms = [...new Set(owned.flatMap((module) => module.platforms ?? []))];
    const licenses = [...new Set(owned.map((module) => module.license).filter(Boolean))];
    const updated = owned.map((module) => String(module.updated ?? "")).sort().pop();

    if (owned.length === 0) {
        return `<p class="crumbs"><a href="#/">modules</a></p>
            <h1 class="title name">${breakable(id)}</h1>
            <p class="lead">Nothing is published under the prefix <code>${esc(id)}_</code>.</p>`;
    }

    return `<p class="crumbs"><a href="#/">modules</a></p>
        <h1 class="title name">${breakable(id)}</h1>
        <p class="lead">${esc(vendor?.name ?? id)} publishes ${plural(owned.length, "module")} under the prefix <code>${esc(id)}_</code>.</p>

        <section class="part">
            ${label(0, "vendor")}
            <dl class="rows">
                <dt>name</dt><dd>${esc(vendor?.name ?? id)}</dd>
                ${isWebLink(vendor?.url) ? `<dt>website</dt><dd>${link(vendor.url, String(vendor.url).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</dd>` : ""}
                <dt>platforms</dt><dd>${esc(platforms.map((platform) => PLATFORMS[platform] ?? platform).join(" "))}</dd>
                <dt>licenses</dt><dd>${esc(licenses.join(", "))}</dd>
                ${updated ? `<dt>last published</dt><dd>${esc(updated)}</dd>` : ""}
            </dl>
        </section>

        <section class="part wide">${label(1, "modules", plural(owned.length, "module"))}${renderTiles(owned)}</section>`;
}

// ----------------------------------------------------------------- publish

export function renderPublish() {
    return `<h1 class="title">publish</h1>
        <p class="lead">A module here is a normal YUP module folder with a <code>yup.yaml</code> next to its master header. Its name starts with your vendor id, as <code>acme_knobs</code> does, and the first one you publish makes the prefix yours.</p>

        <section class="part">
            ${label(0, "make it", "or bring one you have")}
            <p>The tool writes the folder: the header with its declaration, the source, the manifest. <code>module check</code> tells what is still missing before it can be published.</p>
            ${codeBlock("terminal", ["yup module new acme_knobs", "yup module check acme_knobs"])}
        </section>

        <section class="part">
            ${label(1, "publish it", "one pull request")}
            <p>From the folder of the module, once it is committed and pushed. The registry keeps a pointer to that commit and the hash of its files: your repository stays where the module lives.</p>
            ${codeBlock("terminal", ["yup publish", "# or, for a small module that needs no repository of its own", "yup publish --hosted"])}
        </section>

        <section class="part">
            ${label(2, "what happens next")}
            <dl class="rows">
                <dt>checked</dt><dd>The entry is validated and the sources are fetched and compared with it.</dd>
                <dt>built</dt><dd>The module is built on every desktop platform it supports, with the oldest and the newest release of YUP in its range.</dd>
                <dt>read</dt><dd>A maintainer of the registry reads what changed since the version before it, and approves. Every version is read, also those of a module that is already here.</dd>
                <dt>pinned</dt><dd>Once merged, a version cannot change: the registry keeps its commit and the hash of its files, and <code>yup</code> refuses sources that do not match.</dd>
                <dt>kept</dt><dd>A version is never removed, so that every lock keeps resolving. <code>yup yank</code> takes a bad one out of new resolutions.</dd>
            </dl>
            <p class="note">The <a href="https://github.com/kunitoki/yup-marketplace/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">rules</a> have the details: names, ownership and what is reviewed.</p>
        </section>`;
}

export function renderMissing(what) {
    return `<h1 class="title">404</h1>
        <p class="crt">${esc(what)}<span>_</span></p>
        <p class="actions"><a href="#/">all modules</a><a href="#/publish">publish one</a></p>`;
}
