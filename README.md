# YUP Marketplace

Community modules for [YUP](https://github.com/kunitoki/yup), installed with the
[`yup`](https://github.com/kunitoki/yup-cli) command line tool.

```sh
yup search knobs
yup add acme_knobs
```

This repository is the registry: one small entry per module and per version,
changed only through pull requests. A static index and the website are generated
from it, and that index is what `yup` reads.

## Status

Not open for submissions yet. The formats, the rules, the workflows and the
website are in place, see below: the registry waits for its first module.

## Using a module

```sh
yup add acme_knobs          # newest version compatible with your framework
yup add acme_knobs@^0.4     # a version range
yup update acme_knobs
yup remove acme_knobs
```

`yup add` writes the dependency in `yup.yaml`, pins it in `yup.lock` and fetches
it. Link it like any module: `MODULES ${YUP_PROJECT_MODULES}`, or by its target
`acme::acme_knobs`.

## Publishing a module

No separate repository is needed. [Work in a marketplace fork](CONTRIBUTING.md#working-in-a-marketplace-fork)
under `hosted/<name>/`, or publish from your own repository as follows.

A module is a normal YUP module folder, with a `yup.yaml` next to its master
header. From that folder:

```sh
yup module check      # layout, declaration and manifest
yup publish           # writes the registry entry and opens the pull request
```

The pull request is checked and built on every platform the module supports,
then approved by a maintainer of the registry. Every version is read before it
is merged, also those of a module that is already here. Once merged, a version
cannot change.

[CONTRIBUTING.md](CONTRIBUTING.md) has the rules: names, ownership, what is
reviewed and how a version is yanked.

## How a pull request is handled

| Workflow | Does |
| --- | --- |
| `Validate` | Checks the change with `yup registry validate`, then builds and tests each new version on the platforms it lists (macOS, Windows, Linux, Android, iOS and WebAssembly), with the oldest and the newest release of YUP it supports. Read only, no secrets. Its summary tells the maintainer what to read, with a link to what changed in the sources. |
| `Deploy` | Builds the index from the default branch and publishes it on GitHub Pages. |
| `Builds` | Every day, and when a version is published: builds and tests the newest version of each module on its declared platforms where a result is missing, with the oldest and the newest release of YUP it supports. A new release of YUP is such a build. The results go to the branch `builds`, which is where the website takes the platforms it shows as built, and a build that fails opens an issue for the owners of the module. |

The version of the tool they use is the one of `.yup-version`, verified by its
build attestation.

To retry one module, open **Actions > Builds > Run workflow** on `main` and
enter its exact name (for example, `bullet3`). This rebuilds only that module,
even if it already has results. Leave the name blank to build missing results
only, or check **Rebuild all modules** with the name blank to rebuild everything.

No workflow merges anything, and `Deploy` only publishes the default branch.
The jobs that compile the code of a module have a read only token: `Builds`
writes its results from another job, which asks GitHub how each build ended.

### Settings of the repository

What the workflows rely on, set once by an admin:

- **Rules.** The ruleset of `.github/rulesets/main.json` protects the default
  branch: a pull request, the check `Checks passed`, and the approval of a code
  owner on the last push.

  ```sh
  gh api repos/kunitoki/yup-marketplace/rulesets --method POST --input .github/rulesets/main.json
  ```

  The ruleset of `.github/rulesets/builds.json` keeps the branch `builds`, where
  `Builds` writes, from being deleted or rewritten. It is applied the same way.

- **Pages.** Source: GitHub Actions. The environment `github-pages` deploys from
  the default branch only.
- **Actions.** Workflow permissions: read only, and not allowed to create or
  approve pull requests. Approval required to run the workflows of every
  external contributor, since `Validate` builds the code of a pull request.
- **Maintainers** are the code owners of `.github/CODEOWNERS`. Nobody approves
  their own pull request, so the ruleset lets the admins of the repository
  bypass it: with one maintainer, a change of the maintainer is the approval.
  Take the bypass out of `main.json` once there are two.

The website is in `website/`: a Vite project that reads the index next to it.
`just dev` serves it with sample modules while the registry is empty, and
`just site` builds it with the index into `build/site`, as `Deploy` does.

The same checks run on a checkout, with [`just`](https://github.com/casey/just)
and the `yup` tool installed:

```sh
just validate --base origin/main      # what Validate checks
just build_module acme_knobs 0.4.2 2.0.1   # what it builds: a module, its version, a release of YUP
just index                            # the index, in build/site/index/v1
```

## Layout

```
registry/
  vendors/<vendor>.yaml             who owns a name prefix
  modules/<name>/
    module.yaml                     how the module is presented
    README.md, images/              long description, icon, cover, screenshots
    versions/<version>.yaml         one file per published version
hosted/<name>/                      sources of the modules kept in this repository
```

A version points to a commit of the repository of its author, or to the sources
under `hosted/`. Both are fetched the same way.

The formats are specified in the CLI repository, which also implements them:
[registry and index](https://github.com/kunitoki/yup-cli/blob/main/docs/design/registry-and-index.md),
with their [schemas](https://github.com/kunitoki/yup-cli/tree/main/schemas).

## License

The registry entries and the tooling of this repository are under the ISC
license, see [LICENSE](LICENSE). Each module has its own license, stated in its
entry and shipped in its folder.
