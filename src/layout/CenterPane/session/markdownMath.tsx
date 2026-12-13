import DOMPurify from "dompurify";
import katex from "katex";
import type { TokenizerExtension } from "marked";
import { memo } from "react";
import { createMarkdownEngine } from "../../../markdownEngine";
import { COPY_MATH_ATTRIBUTE, COPY_MATH_TEXT_ATTRIBUTE } from "./selectionCopy";

export interface MathToken {
  type: "inlineMath" | "displayMath";
  raw: string;
  text: string;
}

const inlinePatterns = [
  /^\\\(((?:\\(?!\))[^\n]|[^\\\n])+?)\\\)/,
  /^\\\[((?:\\(?!\])[^\n]|[^\\\n])+?)\\\]/,
  /^\$\$(?!\$)((?:\\[^\n]|[^\\\n`])+?)\$\$(?!\$)/,
  /^\$(?![\s$])((?:\\[^\n]|[^\\$\n`])+?)(?<!\s)\$(?![\w$])/,
];
const displayPatterns = [
  /^ {0,3}\\\[([\s\S]*?)\\\][ \t]*(?=\n|$)/,
  /^ {0,3}\$\$(?!\$)([\s\S]*?)\$\$[ \t]*(?=\n|$)/,
];

function isOddBackslashRun(source: string, index: number): boolean {
  let count = 0;
  for (let i = index - 1; i >= 0 && source.charAt(i) === "\\"; i -= 1) {
    count += 1;
  }
  return count % 2 === 1;
}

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
        if (level === "inline") {
          if (isOddBackslashRun(source, index)) continue;
          const prev = source.charAt(index - 1);
          if (match[0] === "$" && /[\w$]/.test(prev)) continue;
          if (match[0] === "$$" && prev === "$") continue;
        }
        if (tokenize(source.slice(index))) return index;
      }
    },
    tokenizer: tokenize,
  };
}

export const chatMarkdown = createMarkdownEngine().use({
  extensions: [
    mathExtension("inlineMath", "inline", /\\\(|\\\[|\$\$|\$/g, inlinePatterns),
    mathExtension("displayMath", "block", /(?<=\n) {0,3}(?=\\\[|\$\$)/g, displayPatterns),
  ],
});

const MATHML_CACHE_LIMIT = 512;
const mathMlCache = new Map<string, string | null>();

function renderSanitizedMathMl(tex: string, displayMode: boolean): string | null {
  const key = `${displayMode ? "D:" : "I:"}${tex}`;
  if (mathMlCache.has(key)) return mathMlCache.get(key) ?? null;
  let result: string | null = null;
  try {
    const mathML = katex.renderToString(tex, {
      displayMode,
      output: "mathml",
      trust: false,
      maxExpand: 100,
      maxSize: 20,
    });
    result = DOMPurify.sanitize(mathML, {
      USE_PROFILES: { mathMl: true },
      FORBID_TAGS: ["annotation", "annotation-xml"],
      ADD_FORBID_CONTENTS: ["annotation", "annotation-xml"],
    });
  } catch {
    result = null;
  }
  if (mathMlCache.size >= MATHML_CACHE_LIMIT) mathMlCache.clear();
  mathMlCache.set(key, result);
  return result;
}

export const MathFormula = memo(
  function MathFormula({ token }: { token: MathToken }) {
    const displayMode = token.type === "displayMath";
    const Element = displayMode ? "div" : "span";
    const style = displayMode ? { overflowX: "auto" as const, marginBlock: "0.5em" } : undefined;
    const markup = renderSanitizedMathMl(token.text, displayMode);
    if (markup === null) {
      return <Element style={style}>{token.raw}</Element>;
    }
    return (
      <Element
        style={style}
        {...{
          [COPY_MATH_ATTRIBUTE]: token.raw,
          [COPY_MATH_TEXT_ATTRIBUTE]: token.text,
        }}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    );
  },
  (prev, next) => prev.token.type === next.token.type && prev.token.raw === next.token.raw,
);
