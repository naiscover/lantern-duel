// Names people choose. They show on a public board, so they are kept short, plain and clean.
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from "obscenity";
const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

/** Returns { name } tidied up, or { error } to show the player. */
export function checkName(raw) {
  const name = typeof raw === "string" ? raw.normalize("NFKC").trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 16) return { error: "Use 2 to 16 characters." };
  if (!/^[a-z0-9 _.'-]+$/i.test(name) || !/[a-z]/i.test(name)) return { error: "Use English letters, numbers and spaces." };
  if (rude.hasMatch(name) || rude.hasMatch(name.replace(/[^a-z0-9]/gi, ""))) return { error: "Please pick a different name." }; // the second look catches words spaced out
  return { name };
}
