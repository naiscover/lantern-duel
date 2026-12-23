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

## Run it

```
npm install
npm run dev
npm test
```

The camera needs `localhost` or HTTPS. Video is processed in the browser and is never uploaded. The hand tracking model is
fetched from Google's servers the first time you turn hand signs on.

## How it works

- `src/engine.js`: duel rules and the computer opponent. Pure logic, stepped at 60 Hz. The computer picks from past turns only and never sees your current pick.
- `src/gesture.js`: turns 21 hand points into a sign, and ignores single bad frames.
- `src/vision.js`: camera and MediaPipe Hand Landmarker.
- `src/render.js`: the 320x180 stage, sprites and effects.
- `art-source/`: the Python scripts that draw the sprites (needs Pillow).

## Credits

Original characters and stage. Impact, snowflake and fire effects are from [pixelfx](https://github.com/patch-gg/pixelfx) (MIT,
see `public/fx/LICENSE-pixelfx.txt`). Hand tracking is [MediaPipe](https://github.com/google-ai-edge/mediapipe). Font: Pixelify Sans.
