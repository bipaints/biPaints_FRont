import { Fragment } from "react";
import type { Variants } from "framer-motion";
import { motion } from "framer-motion";
import { EASE_OUT } from "../lib/motion";
import { useGoogleTranslate } from "../i18n/useGoogleTranslate";
import { SOURCE_LANGUAGE } from "../i18n/languages";

// Pass-through variant for wrapper tags (h1/h2/p) that hold TypingReveal
// spans — no visual change of their own, just propagates the ancestor's
// "hidden"/"visible" state down to each letter/word span.
export const passThroughVariants: Variants = { hidden: {}, visible: {} };

// A slow, GPU-only (opacity + y) cascade text reveal — split "letter" for
// short display text, "word" for longer copy so a full sentence doesn't
// take too long. Must be nested under an ancestor motion component that
// declares "hidden"/"visible" states (initial/animate or whileInView) —
// each span inherits that state and applies its own per-character delay.
export interface TypingRevealProps {
  text: string;
  /** "letter" for short display text, "word" for longer copy */
  split: "letter" | "word";
  /** Seconds between consecutive letters/words */
  charDelay: number;
  /** Seconds each letter/word takes to appear */
  charDuration: number;
  /** Seconds before the first letter/word starts */
  baseDelay: number;
}

export function TypingReveal({
  text,
  split,
  charDelay,
  charDuration,
  baseDelay,
}: TypingRevealProps) {
  const { language, pendingLanguage } = useGoogleTranslate();
  const isTranslated = (pendingLanguage || language) !== SOURCE_LANGUAGE;

  const letterSpan = (key: string | number, char: string, delayIndex: number) => (
    <motion.span
      key={key}
      variants={{
        hidden: { opacity: 0, y: 6 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: charDuration, ease: EASE_OUT, delay: baseDelay + delayIndex * charDelay },
        },
      }}
      style={{ display: "inline-block" }}
    >
      {char}
    </motion.span>
  );

  // While the page is (being) machine-translated, keep the text in ONE node:
  // split letters/words would be translated one by one and become gibberish.
  if (isTranslated) return letterSpan("whole", text, 0);

  // Indic letters (Hindi, Gujarati, …) must stay together to shape
  // correctly, so per-letter splitting falls back to per-word for those strings.
  const isIndic = /[ऀ-෿]/.test(text);

  if (split === "word" || isIndic) {
    const words = text.split(" ");
    return (
      <>
        {words.map((word, i) => (
          <Fragment key={i}>
            {letterSpan(i, word, i)}
            {i < words.length - 1 ? " " : ""}
          </Fragment>
        ))}
      </>
    );
  }

  // Letter mode: each atomic inline-block letter is a valid line-break point
  // to the browser, so wrap every word's letters in a nowrap group — the
  // (unanimated, plain-text) space between groups stays the only break point.
  const words = text.split(" ");
  const wordStartIndexes = words.reduce<number[]>((acc, _word, wi) => {
    acc.push(wi === 0 ? 0 : (acc[wi - 1] ?? 0) + (words[wi - 1]?.length ?? 0));
    return acc;
  }, []);
  return (
    <>
      {words.map((word, wi) => {
        const startIndex = wordStartIndexes[wi] ?? 0;
        return (
          <Fragment key={wi}>
            <span style={{ display: "inline-block", whiteSpace: "nowrap" }}>
              {Array.from(word).map((letter, li) => letterSpan(li, letter, startIndex + li))}
            </span>
            {wi < words.length - 1 ? " " : ""}
          </Fragment>
        );
      })}
    </>
  );
}

export default TypingReveal;
