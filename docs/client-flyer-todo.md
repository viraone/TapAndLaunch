# Client chat flyer post: to-do list

Feature: Viradeth taps **Ok** under a client's flyer in the Rickshaw client chat, and the MacBook saves the
flyer and stages the Instagram post on the emulator up to Add audio. Code lives in
`src/lib/client-requests/flyer-*.ts`, `FlyerButton.tsx` and `scripts/flyer-macbook/`.

## To do

### Qwen summary above the Ok button (asked by Viradeth, 2026-12-19)

Above the **Ok** button, Qwen shows a short summary that says:

1. **What was sent**: the flyer (show name, date and time as read from it) and whether the client also
   sent a caption with it.
2. **What will happen when Ok is pressed**: where the flyer and caption will be saved
   (`Desktop/RickShawHAHA/MM-DD-YYYY/`), which caption will be used (the client's words or one Qwen
   writes from the flyer), that the post is staged on the emulator with the Rickshaw location and no
   music, and that it stops at Add audio. Share is never pressed.

Same look as the existing "Qwen · only you see this" card. Only the owner sees it.

Not started. Viradeth said "put this as a feature later".

### Artist box above the Ok button (asked by Viradeth, 2026-12-19)

Above the **Ok** button, a text box where Viradeth can type an artist, for example `Drake`.

- When the emulator reaches Add audio, it searches for that artist and picks the **first** song in the
  results.
- This replaces "stop at Add audio" only when an artist was typed. Box left empty: stop at Add audio as
  now, and Viradeth picks the song.
- Share is still never pressed. Viradeth presses it.
- The summary card above should then say which artist will be searched.

To decide when building: whether "first one" means the first result in the search list (assumed here),
and what to do when the search finds nothing (suggested: stop at Add audio and say so on the chat card).

Not started. Viradeth said "again this is a feature later".

## Open bug

- 2026-12-19: first real Ok tap failed with `'list' object has no attribute 'get'`. Qwen answered with a
  list holding a plan object instead of the `{show_date, caption}` object, and guessed the year 2024
  because the flyer prints no year. Fix not yet made.

## Notes

- The live service reads `/etc/tapandlaunch/env`. `env.json` is only read at deploy time for the public
  build values. A setting must be in `env` for the running site to see it.
