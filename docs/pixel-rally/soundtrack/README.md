# Pixel Rally soundtrack

The original scores play through Web Audio after the first gesture. These standalone stereo MP3s were rendered with Chromium OfflineAudioContext at 44.1 kHz, then encoded at 192 kbps. They use the normal arrangement at a fixed preview gain, with no game sound effects. The game synthesizes the music locally and never fetches these previews.

|Listen|BPM|Duration|Integrated loudness|True peak|
|---|---:|---:|---:|---:|
|[Lagoon Afterglow](lagoon.mp3)|108|88.89 s|−16.1 LUFS|−4.3 dBTP|
|[Neon Overdrive](neon.mp3)|138|111.30 s|−14.3 LUFS|−3.0 dBTP|
|[Midnight Circuit](circuit.mp3)|145|105.93 s|−14.3 LUFS|−2.3 dBTP|
|[Sunset Rush](sunset.mp3)|130|118.15 s|−14.4 LUFS|−2.5 dBTP|
|[Final Velocity](velocity.mp3)|150|102.40 s|−14.0 LUFS|−2.5 dBTP|
|[Victory](win.mp3)|132|4.20 s|−14.4 LUFS|−4.8 dBTP|
|[Defeat](lose.mp3)|112|3.45 s|−15.1 LUFS|−5.2 dBTP|

## Listening notes

Each block lasts eight bars. The menu loops after 40 bars. Each match piece moves to the next song after 64 bars.

- **Lagoon Afterglow** opens with a soft half-time groove in C major. A glassy melody over suspended chords gives way to a higher answer, a sparse pad passage, then a variation of the theme.
- **Neon Overdrive** starts with an F-sharp minor octave pulse. The hook at 0:14 has a bright lead and clipped offbeat chords. An answering phrase and rhythmic variation lead to the breakdown at 0:56. Listen for the layered hook around 1:23 and the final turnaround.
- **Midnight Circuit** uses a B minor pulse lead and syncopated bass. The clipped theme at 0:13 opens into longer answers, then displaced accents. A half-time passage at 0:53 gives way to repeated snare hits and a higher hook around 1:19.
- **Sunset Rush** uses A major, swung sixteenths and a rounded bass. A mallet hook at 0:15 alternates with a smoother answer. Offbeat stabs leave space for the breakdown at 0:59, a rising build and a bright reprise at 1:29.
- **Final Velocity** uses G minor, a brass-like lead and a more saturated bass. Sustained notes punctuate the theme at 0:13. Short repeated answers and octave jumps drop into a spacious breakdown at 0:51. The build resolves into a doubled hook at 1:17.
- Victory climbs to a D-major cadence. Defeat descends into B minor. In play the existing result effect leads into the jingle, then the menu theme returns at reduced volume.

## Controls and playback

The default playlist shuffles all four tracks before refilling. A preferred track gets priority when available in the current cycle. Previous and Next navigate recent songs. A new match draws again. Pause lowers the music so players can browse without losing their place. Settings preview temporarily replaces the current song, then returns to its saved beat. With Random selected, the preview button names and plays Neon Overdrive. Music and sound effects have separate switches and levels saved with the other game preferences.

The next scheduled beat responds to 8 returns with shaker accents, 15 with a second synth and 25 with toms and higher harmony. Match point introduces a pulsing fifth. Intensity trims keep extra layers under control. Hits, boosts, pickups and goals briefly lower music gain. The music continues through goals and replays. Guest intensity uses changes in synchronized player return totals without changing room messages.

## Implementation

All source paths below are relative to src/games/pixel-rally.

|File|Role|
|---|---|
|music/scores.js|Five original scores and their instruments, chords, beats and melodies|
|music/arrange.js|Beat events, fills, adaptive voices and both jingles|
|music/studio.js|Cached stereo waveforms and synthesized drums, envelopes, filters, room, echo and compression|
|music/player.js|Playlist, look-ahead scheduling, crossfades, scene changes, preview, ducking and mute|
|audio.js|Audio context, gesture unlock, lifecycle and existing effects|
|PixelRally.jsx and rally.css|Match state, saved preferences, Settings and pause controls|
|audio.test.js|17 audio regression tests|

## Checks and limits

- 687 arcade tests passed in 35 files. An isolated production build succeeded. No dependency, gameplay or network protocol changes.
- The transport test advanced 20 simulated minutes, checking scheduled beats against their absolute audio timestamps. A separate rapid-change test checked 100 rematches for bounded crossfade channels.
- A 475-second stereo offline stress run at 24 kHz used a simulated scheduling pump, full-volume effects and music, changing intensity, automatic song transitions, both endings and rapid restarts. Of 17,775 source starts, at most 65 were pending or active together, including future jingle notes. Peak absolute amplitude was 0.491. No rendering exceptions or upward trend in active sources appeared. This is a resource check, not a device heap profile.
- Full 44.1 kHz renders of the four gameplay scores also passed at maximum intensity and match point. No full-length track contained a 100 ms block below −50 dB RMS in the normal render. No aligned five-second PCM blocks repeated exactly within any track. The tests also check distinct section melodies, bass patterns, drum parts and harmonic progressions. Musical repetition and enjoyment still need listening feedback.
- Chromium checks covered gesture unlock, track preview, volume and shuffle persistence after reload, pause, track changes, mute, rotation, six staged result/rematch transitions and navigation. A short 667×375 browser comparison recorded 43 FPS twice with music and 41 and 42 FPS muted. Different phases and the test environment limit comparisons.
- Physical iPhone Safari, standalone PWA, Bluetooth route changes, phone calls, low-power performance, long sessions and speaker balance still need device testing.
