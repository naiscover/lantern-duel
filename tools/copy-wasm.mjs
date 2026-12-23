// The hand tracker's WASM is served by us, so only the model file comes from the network.
import { cpSync } from "node:fs";
cpSync("node_modules/@mediapipe/tasks-vision/wasm", "public/wasm", { recursive: true });
