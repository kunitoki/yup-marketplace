# /// script
# requires-python = ">=3.11"
# ///
# Copyright (c) 2026 - kunitoki@gmail.com
# ISC license: https://www.isc.org/licenses/
"""Builds a version of a module of this registry in a project made for it.

It is what the checks of a pull request run, for each platform and release of YUP: an index is
built from this checkout, a test project depends on the version, `yup sync` resolves and
fetches it with everything it needs, and CMake builds it. The example of a module with CMake
support is built with it.

Run with: uv run tools/build_module.py <module> <version> --yup <release of YUP> [--platform <platform>]
The tool is the `yup` of the PATH, or the one the YUP environment variable names.
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

CMAKELISTS = """cmake_minimum_required (VERSION 3.31)

include (cmake/yup_bootstrap.cmake)

project (${YUP_PROJECT_NAME} VERSION ${YUP_PROJECT_VERSION})

yup_bootstrap_dependencies()

if (ANDROID)
    # Android standalone apps are shared libraries. Link the same runtime into
    # an executable so adb can run the module's ordinary main() without an APK.
    yup_module_requires_gui (${YUP_PROJECT_MODULES} gui)
    if (gui)
        set (console OFF)
    else()
        set (console ON)
    endif()
    yup_standalone_app (
        TARGET_NAME ${YUP_PROJECT_NAME}_runtime
        TARGET_VERSION ${YUP_PROJECT_VERSION}
        TARGET_STATIC_LIBRARY ON
        TARGET_CONSOLE ${console}
        MODULES ${YUP_PROJECT_MODULES})
    add_executable (${YUP_PROJECT_NAME})
    target_link_libraries (${YUP_PROJECT_NAME} PRIVATE ${YUP_PROJECT_NAME}_runtime)
else()
    yup_module_test_target (${YUP_PROJECT_NAME} ${YUP_PROJECT_MODULES})
endif()

target_sources (${YUP_PROJECT_NAME} PRIVATE main.cpp)

enable_testing()
if (ANDROID)
    set (remote "/data/local/tmp/${YUP_PROJECT_NAME}")
    add_test (NAME android_push COMMAND adb push "$<TARGET_FILE:${YUP_PROJECT_NAME}>" "${remote}")
    add_test (NAME ${YUP_PROJECT_MODULES} COMMAND adb shell "chmod +x ${remote} && ${remote}")
    set_tests_properties (${YUP_PROJECT_MODULES} PROPERTIES DEPENDS android_push)
else()
    if (IOS)
        set_property (TARGET ${YUP_PROJECT_NAME} PROPERTY TEST_LAUNCHER "xcrun;simctl;spawn;${YUP_SIMULATOR}")
    elseif (EMSCRIPTEN)
        # Node runs the JavaScript launcher, not a GUI target's HTML shell.
        set_target_properties (${YUP_PROJECT_NAME} PROPERTIES SUFFIX ".js")
    elseif (CMAKE_SYSTEM_NAME STREQUAL "Linux" AND NOT DEFINED ENV{DISPLAY})
        yup_module_requires_gui (${YUP_PROJECT_MODULES} gui)
        if (gui)
            find_program (xvfb_run xvfb-run REQUIRED)
            set_property (TARGET ${YUP_PROJECT_NAME} PROPERTY TEST_LAUNCHER "${xvfb_run};-a")
        endif()
    endif()
    add_test (NAME ${YUP_PROJECT_MODULES} COMMAND ${YUP_PROJECT_NAME})
endif()
"""

TESTS = """
file (GLOB tests ".yup/packages/${YUP_PROJECT_MODULES}/tests/*.cpp")
set_source_files_properties (${tests} PROPERTIES HEADER_FILE_ONLY OFF)
target_sources (${YUP_PROJECT_NAME} PRIVATE ${tests})
"""


def run(command, **options):
    print("+", " ".join(str(part) for part in command), flush=True)
    subprocess.run(command, check=True, **options)


def configure_command(platform, project):
    command = ["cmake", "-S", ".", "-B", "build", "-DCMAKE_BUILD_TYPE=Release"]
    if platform == "android":
        ndk = Path(os.environ["ANDROID_NDK_HOME"])
        command += ["-G", "Ninja", f"-DCMAKE_TOOLCHAIN_FILE={ndk}/build/cmake/android.toolchain.cmake",
                    "-DANDROID_ABI=x86_64", "-DANDROID_PLATFORM=android-21", "-DANDROID_STL=c++_static",
                    "-DANDROID_CPP_FEATURES=rtti exceptions", f"-DYUP_ANDROID_ASSETS_DIR={project}/build/assets"]
    elif platform == "ios":
        command += ["-G", "Ninja", f"-DCMAKE_TOOLCHAIN_FILE={project}/.yup/yup/cmake/toolchains/ios.cmake",
                    "-DPLATFORM=SIMULATORARM64", f"-DYUP_SIMULATOR={os.environ.get('YUP_SIMULATOR', 'booted')}"]
    elif platform == "wasm":
        command = ["emcmake", *command, "-G", "Ninja"]
    return command


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("module")
    parser.add_argument("version")
    parser.add_argument("--yup", required=True, help="the release of YUP to build with, such as 2.0.1")
    parser.add_argument("--platform", choices=["native", "mac", "windows", "linux", "android", "ios", "wasm"],
                        default="native",
                        help="target platform, defaulting to the host")
    parser.add_argument("--work", help="the folder to work in, kept afterwards: a temporary one otherwise")
    arguments = parser.parse_args()

    yup = os.environ.get("YUP", "yup")

    with tempfile.TemporaryDirectory() as temporary:
        work = Path(arguments.work).resolve() if arguments.work else Path(temporary)
        project = work / "project"
        project.mkdir(parents=True, exist_ok=True)

        # The index of this checkout: hosted sources are fetched from it, and not from where it will be published
        run([yup, "registry", "build-index", str(ROOT), "--output", str(work / "index"), "--repository", str(ROOT)])

        entry = json.loads((work / "index/modules" / f"{arguments.module}.json").read_text(encoding="utf-8"))
        version = next((version for version in entry["versions"] if version["version"] == arguments.version), None)

        if version is None:
            sys.exit(f"{arguments.module} has no version {arguments.version}")

        (project / "yup.yaml").write_text(
            "manifest: 1\n\nproject:\n  name: ModuleCheck\n  version: 0.1.0\n\n"
            f'yup:\n  version: "={arguments.yup}"\n\ndependencies:\n  {arguments.module}: "={arguments.version}"\n',
            encoding="utf-8", newline="\n")
        environment = {**os.environ, "YUP_REGISTRY": str(work / "index"), "YUP_HOME": str(work / "home")}
        run([yup, "sync"], cwd=project, env=environment)
        run([yup, "tree"], cwd=project, env=environment)

        has_tests = any((project / ".yup/packages" / arguments.module / "tests").glob("*.cpp"))
        main_source = f"#include <{arguments.module}/{arguments.module}.h>\n"
        if not has_tests:
            main_source += "\nint main() { return 0; }\n"
        (project / "main.cpp").write_text(main_source, encoding="utf-8", newline="\n")

        # The example of a module with CMake support uses what its CMake file defines, and is built with the project
        version_file = ROOT / "registry/modules" / arguments.module / "versions" / f"{arguments.version}.yaml"
        example = next((line.split(":", 1)[1].strip().strip('"') for line in version_file.read_text(encoding="utf-8").splitlines() if line.startswith("example:")), None)
        cmakelists = CMAKELISTS + (TESTS if has_tests else "")

        if example is not None:
            cmakelists += f"\nadd_subdirectory (.yup/packages/{arguments.module}/{example} example)\n"

        (project / "CMakeLists.txt").write_text(cmakelists, encoding="utf-8", newline="\n")

        run(configure_command(arguments.platform, project), cwd=project)
        run(["cmake", "--build", "build", "--config", "Release", "--parallel"], cwd=project)
        run(["ctest", "--test-dir", "build", "-C", "Release", "--output-on-failure", "--no-tests=error"], cwd=project)

    print(f"{arguments.module} {arguments.version} builds with YUP {arguments.yup}")


if __name__ == "__main__":
    main()
