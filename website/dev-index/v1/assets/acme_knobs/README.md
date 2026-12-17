# Acme knobs

Rotary knobs and faders for YUP, drawn with the vector renderer and themed from the `ApplicationTheme`.

## Using it

```cpp
#include <acme_knobs/acme_knobs.h>

acme::Knob cutoff { "Cutoff" };
cutoff.setRange (20.0f, 20000.0f);
addAndMakeVisible (cutoff);
```

## What is in it

- `acme::Knob`, with a skeuomorphic and a flat look
- `acme::Fader`, vertical and horizontal
- Value popups, double click to reset and **fine drag** with shift

See the [documentation](https://acme.example/knobs) for the themes.
