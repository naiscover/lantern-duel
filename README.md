# Lantern Duel

A pixel art magic duel played with hand signs. Mizore the white fox faces Vesper the devil at a night festival.

**[Play it in your browser](https://naiscover.github.io/lantern-duel/)**, with buttons, keys or a webcam.

| Move | Hand sign | Player 1 | Player 2 | Beats |
|---|---|---|---|---|
| Strike | Fox sign or devil horns | A | J | Charge |
| Guard | Open palm | S | K | Strike |
| Charge | Closed fist | D | L | Guard |

Each turn you have four seconds to pick in secret with buttons, keys or hand signs. Both picks are then revealed together.
Two safe charges fill the meter and turn your next win into a super. Best of three rounds. Esc pauses.

Online, you are matched with someone near your rating, and wins move you up the leaderboard. You start with a random name and can choose
your own after your first duel. Your player is kept in your browser, so there is no sign-up.

## Run it

```
npm install
npm run dev
npm test
```

Online duels need the server too, in a second terminal:

```
npm install
cd server
npm install
npm run dev
```

To play yourself, use two browsers, or one normal and one private window. `npm run deploy` in `server/` puts it on Cloudflare. Then put
its address in `.env.production`. Without it, the online button stays hidden.

The camera needs `localhost` or HTTPS. Video is processed in the browser and is never uploaded. The hand tracking model is
fetched from Google's servers the first time you turn hand signs on.

## How it works

- `src/engine.js`: duel rules and the computer opponent. Pure logic, stepped at 60 Hz. The computer picks from past turns only and never sees your current pick.
- `server/room.js`: one online duel. The server runs the engine and decides everything. Browsers only send picks.
- `server/matchmaking.js`: pairing by rating, which widens the longer you wait, and Elo points.
- `server/names.js`: checks chosen names, using [obscenity](https://github.com/jo3-l/obscenity) to keep the board clean.
- `server/worker.js`: Cloudflare Durable Objects. One holds the queue and leaderboard (SQLite), and each match gets its own.
- `src/replica.js`: the browser copy of an online duel.
- `src/online.js`: sockets, reconnects and the leaderboard request.
- `src/gesture.js`: turns 21 hand points into a sign, and ignores single bad frames.
- `src/vision.js`: camera and MediaPipe Hand Landmarker.
- `src/render.js`: the 320x180 stage, sprites and effects.
- `art-source/`: the Python scripts that draw the sprites (needs Pillow).

### Keeping two screens in step

- **Picks stay secret.** While the timer runs, the server only says that someone locked in, never what they picked. Both picks go out together.
- **Few messages.** Both browsers run the same engine, so the server sends only the picks and the start of each turn, not 60 updates a second.
- **Self-correcting.** Each turn starts with the full match state. A slow browser hurries to catch up, or jumps to that state.
- **Slow connections.** A pick sent just before the bell still counts if it arrives within 0.4 seconds.
- **Dropouts.** The browser reconnects by itself. After 15 seconds away, or three missed turns in a row, you forfeit.

## Credits

Original characters and stage. Impact, snowflake and fire effects are from [pixelfx](https://github.com/patch-gg/pixelfx) (MIT,
see `public/fx/LICENSE-pixelfx.txt`). Hand tracking is [MediaPipe](https://github.com/google-ai-edge/mediapipe). Font: Pixelify Sans.
