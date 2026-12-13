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

Not open for submissions yet. The formats and the rules are written, see below.
The checks that build each submission and the website arrive with the first
release of the CLI.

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

A module is a normal YUP module folder, with a `yup.yaml` next to its master
header. From that folder:

```sh
yup module check      # layout, declaration and manifest
yup publish           # writes the registry entry and opens the pull request
```

The pull request is checked and built on every platform the module supports.
New versions of a module you own are merged automatically once the checks pass.
A new module, or a new vendor, is reviewed by a maintainer first.

[CONTRIBUTING.md](CONTRIBUTING.md) has the rules: names, ownership, what is
reviewed and how a version is yanked.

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
