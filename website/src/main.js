import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "highlight.js/styles/github-dark.css";
import "./style.css";

import { INDEX, renderCatalog, renderHome, renderMissing, renderModule, renderPublish, renderVendor } from "./render.js";

const view = document.getElementById("view");
let modules = null;
let previousPage = null;

async function readJson(path) {
    const response = await fetch(INDEX + path, { cache: "no-cache" });

    if (!response.ok)
        throw new Error(path);

    return response.json();
}

async function readModules() {
    modules ??= (await readJson("modules.json")).modules ?? [];
    return modules;
}

// An image the registry names and does not have leaves no hole in the page. Errors of images do
// not bubble, so they are caught on their way down.
view.addEventListener("error", (event) => {
    if (event.target instanceof HTMLImageElement && event.target.hasAttribute("data-optional"))
        event.target.remove();
}, true);

// Copies the commands of the block a button belongs to, without their prompts and comments.
view.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy]");
    if (!button)
        return;

    const lines = [...button.closest("[data-copy-scope]").querySelectorAll("code")].map((code) => code.textContent);
    await navigator.clipboard.writeText(lines.join("\n"));

    button.textContent = "copied";
    setTimeout(() => (button.textContent = "copy"), 1400);
});

// What the catalog was asked for, kept while categories are picked and pages are visited
const browsing = { query: "", sort: "name" };

function showHome(all, category) {
    const state = () => ({ ...browsing, category });
    view.innerHTML = renderHome(all, state());

    const filter = document.getElementById("filter");
    if (!filter)
        return;

    filter.value = browsing.query;

    const update = () => (document.getElementById("catalog").innerHTML = renderCatalog(all, state()));

    filter.addEventListener("input", () => {
        browsing.query = filter.value;
        update();
    });

    for (const button of view.querySelectorAll("[data-sort]")) {
        button.addEventListener("click", () => {
            browsing.sort = button.dataset.sort;
            view.querySelectorAll("[data-sort]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
            update();
        });
    }
}

async function show() {
    const [page = "", name = "", version = ""] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    let title = "Marketplace";

    try {
        if (page === "publish") {
            view.innerHTML = renderPublish();
            title = "Publish";
        } else if (page === "module" && name) {
            const [all, module] = await Promise.all([readModules(), readJson(`modules/${encodeURIComponent(name)}.json`)]);
            const readme = module.readme ? await fetch(INDEX + module.readme).then((response) => (response.ok ? response.text() : "")) : "";

            view.innerHTML = renderModule(module, { readme, selected: version, known: all.map((other) => other.name) });
            title = module.name;

        } else if (page === "vendor" && name) {
            // The list of modules has the id of a vendor: its name and website are in any of its modules
            const all = await readModules();
            const first = all.find((module) => module.vendor === name);
            const vendor = first ? await readJson(`modules/${encodeURIComponent(first.name)}.json`).then((module) => module.vendor, () => null) : null;

            view.innerHTML = renderVendor(name, all, vendor);
            title = vendor?.name ?? name;
        } else if (page === "" || (page === "category" && name)) {
            showHome(await readModules(), page === "category" ? name : "");
            title = page === "category" ? name : title;
        } else {
            view.innerHTML = renderMissing("nothing lives here");
        }
    } catch (error) {
        console.error(error);
        view.innerHTML = renderMissing(page === "module" ? `no module named ${name}` : "the index can't be read");
    }

    document.title = `${title} - YUP!`;

    // The catalog is the page of everything but the guide
    for (const item of document.querySelectorAll("[data-nav]")) {
        if (item.dataset.nav === (page === "publish" ? "publish" : ""))
            item.setAttribute("aria-current", "page");
        else
            item.removeAttribute("aria-current");
    }

    // Picking a category keeps the place in the page: only another page starts at its top
    if (page !== "category" && page !== previousPage)
        window.scrollTo(0, 0);

    previousPage = page === "category" ? "" : page;
}

window.addEventListener("hashchange", show);
show();
