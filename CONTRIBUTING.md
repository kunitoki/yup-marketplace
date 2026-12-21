# Contributing to the YUP Marketplace

Everything here changes through pull requests. Most of them are written by
`yup publish`, checked by a bot and approved by a maintainer. This page is what both
go by.

The file formats are in the
[registry and index specification](https://github.com/kunitoki/yup-cli/blob/main/docs/design/registry-and-index.md).

## What a module needs

- The layout of a YUP module: a folder named as the module, a master header with
  a `BEGIN_YUP_MODULE_DECLARATION` block, sources included with relative paths.
- A `yup.yaml` in that folder with a `module` section: summary, categories,
  platforms, the range of YUP versions supported and its dependencies.
- A semantic version, `MAJOR.MINOR.PATCH`, in the declaration.
- An open source license: `license:` in the master header's declaration is
  an SPDX expression, not a field in `yup.yaml`. Include the license file too.
- Dependencies that are YUP modules or modules of this registry.
- No precompiled binaries, no file over 5 MB, no symbolic links, and no `;`, `[`,
  `]` or `\` in a file name.

`yup module check` tells what is missing in a module, and
`yup registry validate --base origin/main` what is wrong in a change of this
repository.

## Names

- A vendor id is short, lowercase letters and digits: `acme`.
- The name of a module is the id of its vendor, alone or with an underscore and
  the rest: `acme` or `acme_knobs`. The `vendor` of the declaration is the
  vendor id.
- `yup`, and the names YUP itself provides, are reserved.
- A vendor id is claimed by the first pull request that adds
  `registry/vendors/<vendor>.yaml`, with the GitHub logins of its owners.
- A library published as a module can be a vendor of its own, named after it:
  `bullet3`. Its owners are the ones who keep the module, and a maintainer of
  the registry decides who claims the name of a known library or project.
  Otherwise prefix a wrapper with your vendor id: `acme_libsamplerate`.

## Where the sources live

- **In your repository.** The version points to a commit of it and to the folder
  of the module. This is the default.
- **In this repository**, under `hosted/<name>/`, with `yup publish --hosted`.
  For small modules that do not need a repository of their own.

A module can be published either way, and change between versions.

## Working in a marketplace fork

From the root of your fork, on a new branch:

```sh
yup module new acme_delay --dir hosted --summary "A delay"
# Edit hosted/acme_delay, including its header and yup.yaml.
yup module check hosted/acme_delay
yup test hosted/acme_delay
yup publish hosted/acme_delay --hosted --registry-dir . --owner YOUR_GITHUB_LOGIN
yup registry validate --base upstream/main
```

Use a CLI whose `yup help test` shows `<module-dir>`. Older versions can
delete the source folder when publishing in place. Use your actual upstream
branch for validation. `--owner` is needed only for a new vendor.

Declare dependencies in the module's own `yup.yaml` and header. There is no
shared project to edit. `yup test` builds a temporary consumer of that module
using its YUP range. All `tests/*.cpp` form one console program: provide one
`main()` and return nonzero on failure. If the module depends on `yup_gui`,
even indirectly, both the CLI and CI build a GUI target instead of a console
target. Tests still provide `main()` and handle their own GUI initialization.
Linux CI supplies a virtual display for GUI tests. Without tests, the CLI and CI
build and run a program that includes the master header.

`--registry-dir .` writes metadata without opening a pull request. Include
both `hosted/acme_delay/` and the generated `registry/` files in your pull
request. For later releases, bump the version in the header first. To let
`yup` open the pull request instead, omit `--registry-dir .`; it copies the
module into a separate checkout and uses your GitHub account.

## Modules with CMake support

A module can bring CMake functions with it, for what must happen when a project
is built: generating code, compiling assets, building a tool. See
[`cmajor`](hosted/cmajor) and its `cmajor_add_patch` function. The
[specification](https://github.com/kunitoki/yup-cli/blob/main/docs/design/module-cmake.md)
has the details. In short:

- The module names its CMake file in `yup.yaml` (`cmake:`), and an `example`
  folder that uses it, which the checks build.
- The file starts with `include_guard (GLOBAL)` and only defines functions,
  macros, options and cache variables named after the module.
- Including it does nothing else: no targets, no downloads, no processes. The
  work is done by its functions, preferably when building.
- What a build step downloads is a pinned version, checked against a SHA-256.

That code runs on the machine of everyone who configures a project using the
module, so the first version of a module that has it is read by a maintainer.

## Who merges what

Nothing is merged by itself. Every pull request needs passing checks and the
approval of a registry maintainer, given on its last commit: a new push asks for
a new approval. A module that was fine can be followed by a version that is
not, so every version is read, whoever publishes it.

What the maintainer looks at:

| Change | Looks at |
| --- | --- |
| A new version | What changed in the sources since the version before it. The checks link to that comparison. |
| A new vendor, or a change of its owners | Who claims the prefix. |
| A new module | That the name is fair, that the module is what it says, and that it has no place in an existing one. |
| The first version of a module with CMake support | Its CMake code, which runs on the machine of everyone who uses the module. |
| A yank, or a change of how a module is presented | That it comes from an owner of the vendor or a maintainer of the module. |
| Anything by someone else, or outside `registry/` and `hosted/` | Everything. |

The review looks for what should not be there: code that does something else
than the module says, downloads, binaries. It is not a review of quality, which
is its author's.

A pull request that touches anything outside `registry/` and `hosted/` can
change the checks themselves, so their result says nothing about it: it is read
as a change of the registry, file by file.

Once a version is merged it cannot change: the registry pins the commit and the
hash of its files, and `yup` refuses sources that do not match.

## Published versions do not change

A version file is never edited nor removed, so that every `yup.lock` keeps
resolving. To fix a version, publish a new one.

To take a version out of new resolutions, yank it:

```sh
yup yank acme_knobs@0.4.1 --reason "Crashes on Windows, use 0.4.2"
```

Projects that already locked it keep building and get a warning.

## Checks

Every pull request is validated and then built: a console project is created
with the CLI, the module added, and the project configured and built on each
platform the version lists, with the oldest and the newest YUP release it
supports. CI runs the tests natively on desktop, on an x86_64 Android emulator,
in an arm64 iOS simulator and under Node.js for WebAssembly. Mobile tests run
as command-line executables, not installed applications.

To reproduce a check from a committed checkout, run
`just build_module <module> <version> <yup-version>` for the host or append
`android`, `ios` or `wasm`. Cross-builds require Ninja and the corresponding tools:

- Android: `ANDROID_NDK_HOME` pointing to the NDK, and a running x86_64 emulator accessible through `adb`.
- iOS: Xcode on Apple silicon with a booted iPhone simulator. Set `YUP_SIMULATOR` to its UDID if more than one is running.
- WebAssembly: an activated Emscripten SDK with `emcmake` and Node.js.

The platforms a version built on are shown on the website. When YUP has a new
release, the latest version of every module is built against it again.

## Removal

Maintainers remove an entry only for legal reasons, malware, or a name that
breaks the rules above. Abandoned modules stay, marked as deprecated when their
owners or the maintainers say so.

## Conduct

The [code of conduct of YUP](https://github.com/kunitoki/yup/blob/main/.github/CODE_OF_CONDUCT.md)
applies here.
