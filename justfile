yup := env("YUP", "yup")

[doc("list available recipes")]
default:
  @just --list

[doc("check the registry: its files, then the sources of its versions (ARGS: --offline, --base origin/main, --author <login>)")]
validate *ARGS:
  {{yup}} registry validate . {{ARGS}}

[doc("build the index the tool and the website read into build/site/index/v1 (the registry has to be committed)")]
index:
  {{yup}} registry build-index . --output build/site/index/v1 --repository https://github.com/kunitoki/yup-marketplace --website https://kunitoki.github.io/yup-marketplace/

[doc("build the website and the index into build/site, as they are deployed")]
site: index
  cd website && npm ci && npm run build
  cp -R website/dist/. build/site/

[doc("work on the website: a server that reloads, with the index `just index` built or sample modules")]
dev:
  cd website && npm install && npm run dev

[doc("run the tests of the website")]
test:
  cd website && npm install && npm test

[doc("build a version of a module in a project made for it, with a release of YUP, as the checks of a pull request do")]
build_module MODULE VERSION YUP_VERSION PLATFORM="native":
  YUP={{yup}} uv run tools/build_module.py {{MODULE}} {{VERSION}} --yup {{YUP_VERSION}} --platform {{PLATFORM}}
