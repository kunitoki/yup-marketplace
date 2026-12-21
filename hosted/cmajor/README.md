# Cmajor patches

[Cmajor](https://cmajor.dev) is a language for writing DSP. `cmajor` runs a
Cmajor patch as an [audio processor](https://yup.readthedocs.io/en/latest/audio/processors.html): the same class is then a
plugin in every [format](https://yup.readthedocs.io/en/latest/audio/plugin-client.html) and a standalone application, with a
YUP editor.

```sh
yup add cmajor
```

The YUP CLI loads the module's CMake functions with `yup_bootstrap_dependencies()`.
When migrating from the bundled `yup_cmajor`, replace `yup::yup_cmajor` with
`cmajor` in `MODULES`, include `<cmajor/cmajor.h>` and rename
`yup_add_cmajor_patch` to `cmajor_add_patch` and `YUP_CMAJOR_TOOL` to
`CMAJOR_TOOL`. The C++ API is unchanged. Do not link both modules.

## How it works

The patch is turned into a self-contained C++ class when the project is built,
by the `cmaj` command line tool. Nothing of Cmajor is compiled or linked in the
application: no JIT, no engine. So a patch runs wherever YUP does, the browser
and mobile included.

**Licensing:** Cmajor itself is GPLv3 or commercial. The C++ its tools generate from **your**
patches is yours, so an application built this way stays under the license you
choose. A patch somebody else wrote keeps its own license, generated or not.

## Building a patch

`cmajor_add_patch` generates the class of a patch, and the library it makes
carries the include path of the generated header:

```cmake
cmajor_add_patch (my_synth_patch PATCH "patch/MySynth.cmajorpatch")

yup_audio_plugin (
    TARGET_NAME my_synth
    PLUGIN_NAME "MySynth"
    PLUGIN_IS_SYNTH ON
    PLUGIN_CREATE_CLAP ON
    PLUGIN_CREATE_STANDALONE ON
    # ...
    MODULES yup::yup_gui yup::yup_gui_theme yup::yup_audio_gui cmajor)

target_sources (my_synth_shared PRIVATE source/MySynthPlugin.cpp)
target_link_libraries (my_synth_shared PRIVATE my_synth_patch)
```

The header is named after the patch file, and the class after the main
processor of the patch:

```cpp
#include <cmajor/cmajor.h>

#include "MySynth.h" // generated

extern "C" yup::AudioProcessor* createPluginProcessor()
{
    return new yup::CmajorProcessor (yup::CmajorProgram::fromGenerated<MySynth>());
}
```

That is a whole plugin. Editing the manifest or a `.cmajor` file only builds
again: nothing of the patch is read when configuring, so CMake does not run
again, even for a source added to the manifest. The name, the ID and the kind
of the plugin are those given to `yup_audio_plugin`, not those of the manifest.

The `cmaj` tool is downloaded by the first build needing it, at a pinned
version. On Linux it needs the WebKitGTK 4.0 runtime
(`libwebkit2gtk-4.0-37`), which recent distributions no longer package. Set
`CMAJOR_TOOL` to use a `cmaj` of your own instead. See the CMake API below.

## What the host sees

The endpoints of the main processor of the patch are mapped as follows:

| In the patch | In the processor |
| --- | --- |
| Audio streams, `float32` or `float64`, mono or vectors | One audio bus each, in the order they are declared. The first input and the first output are the main buses, the others auxiliary. |
| `std::midi::Message` events | MIDI input and output, sample accurate. |
| Inputs annotated with a `name` | Parameters, with the ID of their endpoint. |
| Output values and output events of a scalar type | Read-only meter parameters. |
| Other output events | Queued for `dispatchOutputEvents()`. |
| `std::timeline` tempo, time signature, transport and position inputs | Fed from the play head. |

```cpp
input value float cutoff  [[ name: "Cutoff", min: 20, max: 20000, mid: 1000, init: 440, unit: "Hz", group: "Filter" ]];
input event float shape   [[ name: "Shape", text: "Sine|Saw|Square" ]];
output value float level  [[ name: "Level", min: 0, max: 1 ]];
```

A parameter takes its range from `min`, `max` and `step`, its skew from `mid`,
its default from `init` and its group from `group`. `text` is either a list of
options, which makes it an enumerated parameter, or a format for its value
(`%d`, `%f`, `%+2f`). `boolean` makes it a switch, `automatable: false` keeps it
out of automation, and a `value` endpoint ramps over its `rampFrames`. A meter
is clamped to the `min` and `max` of its annotation, 0 to 1 without one.

Each parameter gets a host ID hashed from its endpoint ID, so automation
survives endpoints being added or reordered. Renaming an endpoint makes it
another parameter. AAX identifies parameters by position: there, add endpoints
after the existing ones.

Parameter values are sent to the patch at the start of each block. The state
saved in a session is the values of the parameters.

## The editor

Without an editor of its own, a `CmajorProcessor` opens the
[generic editor](https://yup.readthedocs.io/en/latest/audio/audio-gui.html#generic-editor) when `yup_audio_gui` is part of
the build: a row for each parameter, meters included.

For an interface of your own, subclass the processor and return your editor. A
[`.yui` document](https://yup.readthedocs.io/en/latest/ui/yui/documents.html#audio-parameters) binds its controls to
the parameters by their endpoint IDs, and shows the meters the same way:

```cpp
class MySynthPlugin final : public yup::CmajorProcessor
{
public:
    MySynthPlugin()
        : CmajorProcessor (yup::CmajorProgram::fromGenerated<MySynth>())
    {
    }

    bool hasEditor() const override { return true; }
    yup::AudioProcessorEditor* createEditor() override { return new MySynthEditor (*this); }
};
```

```yui
Slider { minimum: 20; maximum: 20000; value <=> params.cutoff; }
ProgressBar { progress: params.level; }
```

Output events that are not scalars, such as a struct, are queued by the audio
thread. Read them from a timer of the editor:

```cpp
processor.dispatchOutputEvents ([this] (const yup::String& endpointID, yup::uint32 typeIndex, const void* data, size_t size)
{
    // `data` holds the packed members of the event
});
```

## Limits

- The `view` (an HTML interface) and the `worker` of a patch are not used.
- Input events that are neither parameters, MIDI nor timeline are not sent.
- A patch renders in single precision blocks, at up to the sample rate it was
  generated for (192 kHz by default): above it, it renders silence.
- Two patches with a main processor of the same name can't be linked in one
  binary, as their classes would share a name.

## CMake API

### `cmajor_add_patch`

```cmake
cmajor_add_patch(<library_name>
    PATCH                  <file.cmajorpatch>
    [MAX_FRAMES_PER_BLOCK  <frames>])
```

Generates the C++ class of a Cmajor patch with
`cmaj generate --target=cpp`, for `yup::CmajorProgram::fromGenerated`. Link
`<library_name>` and include `<patch>.h`, named after the patch file: it defines
a class named after the main processor of the patch, in the global namespace.

#### Arguments

| Argument | Meaning |
|----------|---------|
| `PATCH` | The manifest of the patch. |
| `MAX_FRAMES_PER_BLOCK` | The most frames the class renders at once, 512 by default. Longer blocks are rendered in several times. |

#### When it runs

The class is generated when building, and nothing is read from the patch when
configuring. Editing the manifest, a source or a file the patch loads generates
it again and builds what includes it, without CMake running again: the files
are tracked through a dependency file written with the class, so a source
added to the manifest is followed too.

#### The cmaj tool

| Host | Where `cmaj` comes from |
|------|-------------------------|
| macOS, Linux (x64, arm64) | The pinned Cmajor release, downloaded into the build tree by the first build needing it. On Linux it needs the WebKitGTK 4.0 runtime (`libwebkit2gtk-4.0-37`). |
| Windows (x64, arm64) | The package of the Cmajor VS Code extension at the same pinned version, downloaded the same way: the Cmajor release is an installer there. |

`CMAJOR_TOOL` is a cache variable holding the path of a `cmaj` executable to
use instead, on any host.

#### Example

```cmake
cmajor_add_patch (my_synth_patch PATCH "patch/MySynth.cmajorpatch")

target_link_libraries (my_synth_shared PRIVATE my_synth_patch)
```

```cpp
#include "MySynth.h"

auto program = yup::CmajorProgram::fromGenerated<MySynth>();
```

## Related pages

- [Audio processors](https://yup.readthedocs.io/en/latest/audio/processors.html) - what a `CmajorProcessor` is.
- [Writing plugins](https://yup.readthedocs.io/en/latest/audio/plugin-client.html) - the formats a processor is built as.
- [Audio GUI](https://yup.readthedocs.io/en/latest/audio/audio-gui.html) - the generic editor and parameter binding.
- [YDSP](https://yup.readthedocs.io/en/latest/audio/ydsp/index.html) - the DSP language of YUP, compiled while the
  application runs, or [into it](https://yup.readthedocs.io/en/latest/audio/ydsp/generated-c.html) the way a Cmajor patch is.
- [cmajor example](https://github.com/kunitoki/yup-marketplace/tree/main/hosted/cmajor/example) -
  a small synth as a plugin and a standalone application.
