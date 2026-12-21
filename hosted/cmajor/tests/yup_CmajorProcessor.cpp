/*
  ==============================================================================

   This file is part of the YUP library.
   Copyright (c) 2026 - kunitoki@gmail.com

   YUP is an open source library subject to open-source licensing.

   The code included in this file is provided under the terms of the ISC license
   http://www.isc.org/downloads/software-support-policy/isc-license. Permission
   to use, copy, modify, and/or distribute this software for any purpose with or
   without fee is hereby granted provided that the above copyright notice and
   this permission notice appear in all copies.

   YUP IS PROVIDED "AS IS" WITHOUT ANY WARRANTY, AND ALL WARRANTIES, WHETHER
   EXPRESSED OR IMPLIED, INCLUDING MERCHANTABILITY AND FITNESS FOR PURPOSE, ARE
   DISCLAIMED.

  ==============================================================================
*/

#include <cmajor/cmajor.h>

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <set>
#include <source_location>
#include <vector>

// Generated with cmaj generate --target=cpp --maxFramesPerBlock=64
#include "patch/CmajorTestPatch.h"

using namespace yup;

//==============================================================================
struct CmajorProcessorTests
{
    static void check (bool passed, const std::source_location& location = std::source_location::current())
    {
        if (! passed)
        {
            std::fprintf (stderr, "%s:%u: check failed in %s\n", location.file_name(), location.line(), location.function_name());
            std::exit (EXIT_FAILURE);
        }
    }

    // The patch renders 64 frames at once: a block takes it four times
    static constexpr int blockSize = 256;

    // Without bus views, the buses share a flat buffer: `in` then `sidechain`, `out` then `frames`
    static constexpr int numChannels = 3;
    static constexpr int framesChannel = 2;

    struct WideIntegerPatch : CmajorTestPatch
    {
        static constexpr auto programDetailsJSON = R"({
            "mainProcessor": "WideIntegerPatch",
            "inputs": [
                { "endpointID": "gain", "endpointType": "value", "purpose": "parameter", "dataType": { "type": "int64" },
                  "annotation": { "name": "Gain", "min": -4294967296, "max": 4294967296, "step": 512 } },
                { "endpointID": "offset", "endpointType": "event", "purpose": "parameter", "dataType": { "type": "int64" },
                  "annotation": { "name": "Offset", "min": -4294967296, "max": 4294967296, "step": 512, "text": "%d" } }
            ],
            "outputs": []
        })";

        static inline int64 lastValue = 0;
        static inline int64 lastEvent = 0;

        void setValue (uint32, const void* data, int32) { std::memcpy (&lastValue, data, sizeof (lastValue)); }
        void addEvent (uint32, uint32, const unsigned char* data) { std::memcpy (&lastEvent, data, sizeof (lastEvent)); }
    };

    struct TestPlayHead final : AudioPlayHead
    {
        std::optional<PositionInfo> getPosition() const override
        {
            PositionInfo position;
            position.setBpm (96.0);
            position.setTimeSignature (TimeSignature { 3, 4 });
            position.setPpqPosition (12.5);
            position.setIsPlaying (true);
            return position;
        }
    };

    CmajorProcessorTests()
    {
        processor = std::make_unique<CmajorProcessor> (CmajorProgram::fromGenerated<CmajorTestPatch>());
        processor->prepareToPlay (AudioSpec (48000.0f, blockSize, numChannels));
    }

    void fillInput (float left, float right, float sidechain)
    {
        for (int sample = 0; sample < blockSize; ++sample)
        {
            audio.setSample (0, sample, left);
            audio.setSample (1, sample, right);
            audio.setSample (2, sample, sidechain);
        }
    }

    void process (AudioPlayHead* playHead = nullptr)
    {
        AudioProcessContext<float> context { audio, midi, params, playHead };
        processor->processBlock (context);
    }

    AudioParameter::Ptr getParameter (const char* parameterID) const
    {
        return processor->getParameterByID (parameterID);
    }

    std::unique_ptr<CmajorProcessor> processor;
    AudioBuffer<float> audio { numChannels, blockSize };
    MidiBuffer midi;
    ParameterChangeBuffer params;

    void updatesPlaybackSettingsOnDirectPrepare()
    {
        check (processor->getSampleRate() == 48000.0f);
        check (processor->getSamplesPerBlock() == blockSize);

        processor->prepareToPlay (AudioSpec (96000.0f, 128, numChannels));
        check (processor->getSampleRate() == 96000.0f);
        check (processor->getSamplesPerBlock() == 128);
    }

    void sendsAndFormatsWideIntegerParameters()
    {
        processor = std::make_unique<CmajorProcessor> (CmajorProgram::fromGenerated<WideIntegerPatch>());
        processor->prepareToPlay (AudioSpec (48000.0f, blockSize, numChannels));
        const auto gain = getParameter ("gain");
        const auto offset = getParameter ("offset");
        check (gain != nullptr && offset != nullptr);

        constexpr int64 wide = int64 (1) << 32;
        for (const auto value : { wide, -wide })
        {
            gain->setValue (static_cast<float> (value));
            offset->setValue (static_cast<float> (-value));
            process();
            check (WideIntegerPatch::lastValue == value);
            check (WideIntegerPatch::lastEvent == -value);
            check (gain->toString() == String (value));
            check (offset->toString() == String (-value));
        }

        check (gain->convertToString (0x1p63f) == "9223372036854775807");
        check (offset->convertToString (-0x1p64f) == "-9223372036854775808");
    }

    void declaresBusesForStreamsAndMidi()
    {
        const auto& layout = processor->getBusLayout();

        check (processor->getName() == String ("CmajorTestPatch"));

        check (layout.getNumAudioBuses (true) == 2);
        check (layout.getAudioBusNumChannels (0, true) == 2);
        check (layout.getAudioBusRole (0, true) == AudioBus::Role::Main);
        check (layout.getAudioBusNumChannels (1, true) == 1);
        check (layout.getAudioBusRole (1, true) == AudioBus::Role::Auxiliary);

        check (layout.getNumAudioBuses (false) == 2);
        check (layout.getAudioBusNumChannels (0, false) == 2);
        check (layout.getAudioBusNumChannels (1, false) == 1);

        check (processor->acceptsMidi());
        check (processor->producesMidi());
    }

    void buildsParametersFromAnnotations()
    {
        const auto gain = getParameter ("gain");
        check (gain != nullptr);
        check (gain->getName() == String ("Gain"));
        check (gain->getMinimumValue() == 0.0f);
        check (gain->getMaximumValue() == 2.0f);
        check (gain->getDefaultValue() == 1.0f);
        check (gain->getModulePath() == String ("Main"));
        check (gain->getUnit() == AudioParameter::ParameterUnit::Custom);
        check (gain->getUnitName() == String ("x"));
        check (gain->isAutomatable());
        check (! gain->isStepped());

        const auto cutoff = getParameter ("cutoff");
        check (cutoff != nullptr);
        check (cutoff->getUnit() == AudioParameter::ParameterUnit::Hertz);
        check (std::abs (cutoff->convertToDenormalizedValue (0.5f) - 1000.0f) <= 1.0f);
        check (cutoff->toString() == String ("440.00 Hz"));

        const auto mute = getParameter ("mute");
        check (mute != nullptr);
        check (mute->getNumSteps() == 1);
        check (mute->toString() == String ("Off"));
        check (mute->convertFromString ("on") == 1.0f);

        const auto mode = getParameter ("mode");
        check (mode != nullptr);
        check (mode->isEnum());
        check (mode->getNumSteps() == 2);
        check (! mode->isAutomatable());
        check (mode->convertToString (1.0f) == String ("Half"));
        check (mode->convertFromString ("double") == 2.0f);

        const auto offset = getParameter ("offset");
        check (offset != nullptr);
        check (offset->convertToString (0.5f) == String ("+0.5"));
        check (offset->convertToString (-0.25f) == String ("-0.25"));
    }

    void hostParameterIDsAreHashedFromEndpointIDs()
    {
        std::set<uint32> hostParameterIDs;

        for (const auto& parameter : processor->getParameters())
        {
            check (parameter->hasExplicitHostParameterID());
            hostParameterIDs.insert (parameter->getHostParameterID());
        }

        check (hostParameterIDs.size() == processor->getParameters().size());

        // Hosts store these: they must never change for an endpoint
        check (getParameter ("gain")->getHostParameterID() == 458499838u);
        check (getParameter ("tempo")->getHostParameterID() == 330216824u);
    }

    //==============================================================================
    void rendersAudioWithTheParameterValues()
    {
        fillInput (0.25f, -0.5f, 0.125f);
        process();

        check (audio.getSample (0, 0) == 0.375f);
        check (audio.getSample (1, 0) == -0.375f);
        check (audio.getSample (0, blockSize - 1) == 0.375f);

        // A value, an enumerated value and an event
        getParameter ("gain")->setValue (2.0f);
        getParameter ("mode")->setValue (1.0f);
        getParameter ("offset")->setValue (0.25f);

        fillInput (0.25f, -0.5f, 0.125f);
        process();

        check (audio.getSample (0, 0) == 0.625f);
        check (audio.getSample (1, 0) == -0.125f);
        check (audio.getSample (0, blockSize - 1) == 0.625f);

        getParameter ("mute")->setValue (1.0f);

        fillInput (0.25f, -0.5f, 0.125f);
        process();

        check (audio.getSample (0, 0) == 0.0f);
        check (audio.getSample (1, blockSize - 1) == 0.0f);
    }

    void rendersBlocksLongerThanThePatchAllows()
    {
        for (int block = 0; block < 2; ++block)
        {
            fillInput (0.0f, 0.0f, 0.0f);
            process();

            // The patch counts its frames on a float64 stream
            for (int sample = 0; sample < blockSize; ++sample)
                check (audio.getSample (framesChannel, sample) == static_cast<float> (block * blockSize + sample));
        }
    }

    void readsAndWritesBusViewsWhenTheHostGivesThem()
    {
        std::vector<float> inLeft (blockSize, 0.25f), inRight (blockSize, -0.5f), sidechain (blockSize, 0.125f);
        std::vector<float> outLeft (blockSize, 9.0f), outRight (blockSize, 9.0f), frames (blockSize, 9.0f);

        const float* mainInput[] = { inLeft.data(), inRight.data() };
        const float* auxiliaryInput[] = { sidechain.data() };
        float* mainOutput[] = { outLeft.data(), outRight.data() };
        float* auxiliaryOutput[] = { frames.data() };
        float* outputs[] = { outLeft.data(), outRight.data(), frames.data() };

        AudioBusBufferView<const float> inputViews[] = {
            { mainInput, 2, AudioBus::Role::Main },
            { auxiliaryInput, 1, AudioBus::Role::Auxiliary }
        };

        AudioBusBufferView<float> outputViews[] = {
            { mainOutput, 2, AudioBus::Role::Main },
            { auxiliaryOutput, 1, AudioBus::Role::Auxiliary }
        };

        AudioBuffer<float> flatOutputs (outputs, 3, 0, blockSize);
        AudioProcessContext<float> context { flatOutputs, midi, params, nullptr, { inputViews, 2 }, { outputViews, 2 } };
        processor->processBlock (context);

        check (outLeft[0] == 0.375f);
        check (outRight[blockSize - 1] == -0.375f);
        check (frames[blockSize - 1] == static_cast<float> (blockSize - 1));
    }

    void rendersSilenceAboveTheSampleRateOfThePatch()
    {
        processor->prepareToPlay (AudioSpec (384000.0f, blockSize, numChannels));

        fillInput (0.25f, -0.5f, 0.125f);
        process();

        for (int channel = 0; channel < numChannels; ++channel)
            check (audio.getSample (channel, blockSize - 1) == 0.0f);
    }

    void flushStartsThePatchAgainWithItsParameters()
    {
        getParameter ("gain")->setValue (2.0f);

        fillInput (0.25f, 0.25f, 0.0f);
        process();

        processor->flush();

        fillInput (0.25f, 0.25f, 0.0f);
        process();

        check (audio.getSample (0, 0) == 0.5f);
        check (audio.getSample (framesChannel, 0) == 0.0f);
    }

    //==============================================================================
    void keepsMidiSampleAccurate()
    {
        midi.addEvent (MidiMessage::noteOn (1, 60, static_cast<uint8> (100)), 37);
        midi.addEvent (MidiMessage::noteOff (1, 60), 200);

        fillInput (0.0f, 0.0f, 0.0f);
        process();

        // The patch echoes what it receives
        check (midi.getNumEvents() == 2);

        auto event = midi.begin();
        check ((*event).samplePosition == 37);
        check ((*event).getMessage().isNoteOn());
        check ((*event).getMessage().getNoteNumber() == 60);

        ++event;
        check ((*event).samplePosition == 200);
        check ((*event).getMessage().isNoteOff());

        // Splitting the block at the events loses no frame
        check (audio.getSample (framesChannel, blockSize - 1) == static_cast<float> (blockSize - 1));
    }

    void showsScalarOutputsAsMeters()
    {
        const auto tempo = getParameter ("tempo");
        check (tempo != nullptr);
        check (tempo->getName() == String ("Tempo"));
        check (tempo->isMeter());
        check (tempo->isReadOnly());
        check (tempo->getMaximumValue() == 300.0f);

        TestPlayHead playHead;
        midi.addEvent (MidiMessage::noteOn (1, 72, static_cast<uint8> (100)), 0);

        fillInput (0.0f, 0.0f, 0.0f);
        process (&playHead);

        // Output values, of three types, and output events: all follow the play head or the notes
        check (tempo->getValue() == 96.0f);
        check (getParameter ("numerator")->getValue() == 3.0f);
        check (getParameter ("quarterNote")->getValue() == 12.5f);
        check (getParameter ("playing")->getValue() == 1.0f);
        check (getParameter ("note")->getValue() == 72.0f);
    }

    void queuesTheOtherOutputEvents()
    {
        struct Received
        {
            String endpointID;
            uint32 type = 0;
            std::vector<uint8> data;
        };

        std::vector<Received> received;
        const auto receive = [&received] (const String& endpointID, uint32 typeIndex, const void* data, size_t size)
        {
            const auto* bytes = static_cast<const uint8*> (data);
            received.push_back ({ endpointID, typeIndex, std::vector<uint8> (bytes, bytes + size) });
        };

        midi.addEvent (MidiMessage::noteOn (1, 64, static_cast<uint8> (127)), 0);

        fillInput (0.0f, 0.0f, 0.0f);
        process();
        processor->dispatchOutputEvents (receive);

        // The `pair` endpoint carries two types: the velocity as a float, then the status as an int32
        check (received.size() == 2u);
        check (received[0].endpointID == String ("pair"));
        check (received[0].type == 0u);
        check (received[1].type == 1u);
        check (received[0].data.size() == sizeof (float));
        check (received[1].data.size() == sizeof (int32));

        float velocity = 0.0f;
        std::memcpy (&velocity, received[0].data.data(), sizeof (velocity));
        check (velocity == 1.0f);

        int32 status = 0;
        std::memcpy (&status, received[1].data.data(), sizeof (status));
        check (status == 0x90);

        received.clear();
        processor->dispatchOutputEvents (receive);
        check (received.empty());
    }

    //==============================================================================
    void savesAndRestoresParametersButNotMeters()
    {
        getParameter ("gain")->setValue (1.5f);
        getParameter ("mode")->setValue (2.0f);

        DataTree state;
        check (processor->saveStateIntoDataTree (state).wasOk());
        check (state.hasProperty ("gain"));
        check (! state.hasProperty ("tempo"));

        CmajorProcessor restored (CmajorProgram::fromGenerated<CmajorTestPatch>());
        check (restored.loadStateFromDataTree (state).wasOk());
        check (restored.getParameterByID ("gain")->getValue() == 1.5f);
        check (restored.getParameterByID ("mode")->getValue() == 2.0f);
    }
};

int main()
{
    CmajorProcessorTests().updatesPlaybackSettingsOnDirectPrepare();
    CmajorProcessorTests().sendsAndFormatsWideIntegerParameters();
    CmajorProcessorTests().declaresBusesForStreamsAndMidi();
    CmajorProcessorTests().buildsParametersFromAnnotations();
    CmajorProcessorTests().hostParameterIDsAreHashedFromEndpointIDs();
    CmajorProcessorTests().rendersAudioWithTheParameterValues();
    CmajorProcessorTests().rendersBlocksLongerThanThePatchAllows();
    CmajorProcessorTests().readsAndWritesBusViewsWhenTheHostGivesThem();
    CmajorProcessorTests().rendersSilenceAboveTheSampleRateOfThePatch();
    CmajorProcessorTests().flushStartsThePatchAgainWithItsParameters();
    CmajorProcessorTests().keepsMidiSampleAccurate();
    CmajorProcessorTests().showsScalarOutputsAsMeters();
    CmajorProcessorTests().queuesTheOtherOutputEvents();
    CmajorProcessorTests().savesAndRestoresParametersButNotMeters();
}
