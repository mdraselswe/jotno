# 0016. Emoji and voice messages in chat

Date: 2026-11-30 · Status: accepted

## Context

Owners and vets asked for emoji and for voice messages in the consult chat. Jotno runs on free tiers (Supabase Free: about 1 GB of storage and 5 GB of downloads a month), most people are on phones and slow mobile data, and the owner did not want any new paid service.

## Decision

**Emoji: a small hand-picked grid, no library** (`features/consults/emoji.ts`, `components/emoji-picker.tsx`). Phones already have an emoji keyboard, so the smiley button in the message box mostly serves desktops. About 90 emoji in four groups (faces, hands and hearts, animals, health and care), only from Unicode 12 or older, so older Android phones draw them. The last few used come first (localStorage, `recent-emoji`). Emoji go in at the caret, and the grid stays open for several in a row. It works with arrow keys, and on a phone it doesn't pop the keyboard up after each one. Emoji are plain text, so they cost nothing to store. A full picker library would add hundreds of KB of data.

**Voice: the browser's own recorder, files in the private bucket** (`features/consults/voice.ts`, `components/use-voice-recorder.ts`, `voice-bar.tsx`, `voice-player.tsx`).

- `MediaRecorder` records at 24 kbps mono, about 180 KB a minute. AAC in MP4 wins where it can be recorded, because it plays on every phone. Otherwise it records Opus in WebM. No transcoding and no server work: the file goes from the browser straight to Storage with a signed upload URL, like a chat photo (`chatVoice` upload kind, `chatVoice/<userId>/<uuid>.<ext>`, at most `voice.maxMb`).
- `messages.audio_path` and `messages.audio_ms`. The length is measured while recording, because Chrome's WebM files carry none (the player would show "Infinity"). A voice message has no text or photo with it. It counts as a message for quick help's limits.
- Tap the mic to record, then stop to listen back, or send at once. Delete throws it away. Recording stops by itself at `voice.maxSeconds` (2 minutes) and when the phone locks or the tab hides, keeping what was said. Anything under `voice.minSeconds` is dropped as a mistaken tap. The microphone is let go as soon as it stops.
- Playback downloads nothing until play is tapped (`preload="none"`), so a chat full of voice messages opens as fast as a text chat. The short-lived signed URL is fetched then (`chatAudioUrl`, participants and admins with a reading grant only) and fetched again once if it expired. One voice plays at a time, and speed steps 1× → 1.5× → 2×.
- Switches: `business.consult.voice` (`enabled`, `maxSeconds`, `minSeconds`, `maxMb`).

## Consequences

- 1 GB of storage holds roughly 5,500 minutes of voice. Nothing deletes voice files yet. If storage gets tight, a daily job can delete voice files from chats closed more than N days ago (prescriptions stay as text).
- An old iPhone (iOS 16 or older) may not play a WebM voice recorded on Android Chrome. The player then says so and offers to open the file. Newer iPhones play both.
- Recording doesn't work inside the Facebook/Messenger in-app browsers (no microphone there), same as calls. The app says to open the page in Chrome.
- The migration widens the `private` bucket's allowed types to `audio/mp4`, `audio/webm` and `audio/ogg`. It must reach both the live and the demo database before the push to `main` (docs/launch.md → Migrations).
