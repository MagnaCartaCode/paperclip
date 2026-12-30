# Studio Recorder

Films one take for YouTube (16:9) and Instagram (9:16) at the same time, each with its own camera, and saves it on this
Mac. Nothing is uploaded. It is a standalone tool: it is not a pnpm workspace package, and Paperclip does not depend on
it.

## Run it

1. `npm ci && npm run build` writes the page to `app/`.
2. Put `app/`, `server.py` and `Studio Recorder.command` in one folder on the Mac.
3. Double-click `Studio Recorder.command`. It opens <http://localhost:47811/> in Chrome.

Keep that address. Chrome ties the settings, the chosen main folder and unsaved takes to it.

`server.py` answers only this Mac. It also passes on cameras that macOS has but Chrome does not list, such as some
iPhones. That needs `ffmpeg` (`brew install ffmpeg`).

## What a take becomes

```text
Main folder/
  2026-12-31 Pythagoras/
    Take 1/
      Pythagoras - T1 - YouTube.mp4
      Pythagoras - T1 - Instagram.mp4
      Pythagoras - T1 - Screen.mp4
    Edited/
```

- The same title continues in its own folder, also on another day. Numbers of deleted takes are not used again.
- The screen file exists only when a screen was shown and Instagram records only the person.
- While recording, takes are written to Chrome's private storage, so they survive a crash. Saving rewrites them as
  standard MP4 files without encoding them again.

## Where things live

| Part | Files in `src/` |
| --- | --- |
| Cameras, microphone, shared screens | `cameras`, `mac-cameras`, `jpeg-stream`, `microphone`, `shares`, `video-source` |
| Layout and drawing | `geometry`, `compositor`, `frame-loop` |
| Sound | `audio`, `sound-tap.worklet` |
| Recording | `recording`, `recording-output`, `take-store`, `take-writer.worker` |
| Saving | `main-folder`, `take-location`, `take-saver`, `save-dialog` |
| Controls and settings | `controls`, `camera-panels`, `settings-panels`, `settings`, `shortcut-keys`, `shortcuts` |

Colors are defined once, as tokens at the top of `public/styles.css`. Colors drawn into the video are constants in
`compositor.ts`.

The short field names in `Settings` and `Take` are what earlier versions already saved in the browser. Rename them only
together with a migration.

## Check a change

`npm run typecheck && npm test`

The unit tests cover layout, folder names, shortcuts, saved settings, recovery of takes and the camera stream. They do
not cover real cameras or recording, so also record and save a short take in Chrome.
