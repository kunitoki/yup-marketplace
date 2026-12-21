# Copyright (c) 2026 - kunitoki@gmail.com
# ISC license: https://www.isc.org/licenses/

# Validation groups platforms and YUP versions by module. The scheduled plan
# already lists individual builds, excluding previously recorded results.
def builds:
  if has("platform") then .
  else . as $build | .platforms[] as $platform | $build.yup[]
    | {module: $build.module, version: $build.version, platform: $platform, yup: .}
  end;

{mac: "macos-latest", ios: "macos-latest", windows: "windows-latest",
 linux: "ubuntu-latest", android: "ubuntu-latest", wasm: "ubuntu-latest"} as $runners
| [.data.builds[]? | builds | . + {os: ($runners[.platform] // error("Unknown platform: " + .platform))}]
