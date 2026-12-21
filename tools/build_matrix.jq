# Copyright (c) 2026 - kunitoki@gmail.com
# ISC license: https://www.isc.org/licenses/

# Validation groups platforms and YUP versions by module. The scheduled plan
# already lists individual builds, excluding previously recorded results.
def builds:
  if has("platform") then .
  else . as $build | .platforms[] as $platform | $build.yup[]
    | {module: $build.module, version: $build.version, platform: $platform, yup: .}
  end;

# The WebKitGTK 4.0 runtime from Jammy needs a compatible Ubuntu host.
"ubuntu-24.04" as $ubuntu
| {mac: "macos-latest", ios: "macos-latest", windows: "windows-latest",
   linux: $ubuntu, android: $ubuntu, wasm: $ubuntu} as $runners
| [.data.builds[]? | builds | . + {os: ($runners[.platform] // error("Unknown platform: " + .platform))}]
