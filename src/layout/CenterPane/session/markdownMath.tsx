import DOMPurify from "dompurify";
import katex from "katex";
import type { TokenizerExtension } from "marked";
import { createMarkdownEngine } from "../../../markdownEngine";
import { COPY_MATH_ATTRIBUTE } from "./selectionCopy";

export interface MathToken {
  type: "inlineMath" | "displayMath";
  raw: string;
  text: string;
}

const inlinePatterns = [
  /^\\\(((?:\\(?!\))[^\n]|[^\\\n])+?)\\\)/,
  /^\$(?![\s$])((?:\\[^\n]|[^\\$\n`])+?)(?<!\s)\$(?![\d$])/,
];
const displayPatterns = [
  /^ {0,3}\\\[([\s\S]*?)\\\][ \t]*(?=\n|$)/,
  /^ {0,3}\$\$(?!\$)([\s\S]*?)\$\$[ \t]*(?=\n|$)/,
];

function mathExtension(
  name: MathToken["type"],
  level: "inline" | "block",
  opener: RegExp,
  patterns: RegExp[],
): TokenizerExtension {
  function tokenize(source: string): MathToken | undefined {
    for (const pattern of patterns) {
      const match = pattern.exec(source);
      const text = match?.[1].trim();
      if (match && text) return { type: name, raw: match[0], text };
    }
  }

  return {
    name,
    level,
    start(source) {
      for (const match of source.matchAll(opener)) {
        const index = match.index;
        if (level === "inline" && /[\\$]/.test(source.charAt(index - 1))) continue;
        if (tokenize(source.slice(index))) return index;
      }
    },
    tokenizer: tokenize,
  };
}

export const chatMarkdown = createMarkdownEngine().use({
  extensions: [
    mathExtension("inlineMath", "inline", /\\\(|\$/g, inlinePatterns),
    mathExtension("displayMath", "block", /(?<=\n) {0,3}(?=\\\[|\$\$)/g, displayPatterns),
  ],
});

export function MathFormula({ token }: { token: MathToken }) {
  const displayMode = token.type === "displayMath";
  const Element = displayMode ? "div" : "span";
  const style = displayMode ? { overflowX: "auto" as const, marginBlock: "0.5em" } : undefined;
  try {
    const mathML = katex.renderToString(token.text, {
      displayMode,
      output: "mathml",
      trust: false,
      maxExpand: 100,
      maxSize: 20,
    });
    const markup = DOMPurify.sanitize(mathML, {
      USE_PROFILES: { mathMl: true },
      FORBID_TAGS: ["annotation", "annotation-xml"],
      ADD_FORBID_CONTENTS: ["annotation", "annotation-xml"],
    });
    return (
      <Element
        style={style}
        {...{ [COPY_MATH_ATTRIBUTE]: token.raw }}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    );
  } catch {
    return <Element style={style}>{token.raw}</Element>;
  }
}
