const openingTag = "<oai-mem-citation>";
const citationBlock = /^<oai-mem-citation>\r?\n<citation_entries>\r?\n(?:.*\r?\n)*?<\/citation_entries>\r?\n<rollout_ids>\r?\n(?:.*\r?\n)*?<\/rollout_ids>\r?\n<\/oai-mem-citation>\s*$/;

export function hideCodexMemoryCitation(text: string, streaming?: boolean): string {
  const start = text.lastIndexOf(openingTag);
  if (start >= 0 && (start === 0 || text[start - 1] === "\n")) {
    const suffix = text.slice(start);
    if (citationBlock.test(suffix) || (streaming && !suffix.includes("</oai-mem-citation>"))) {
      return text.slice(0, start).trimEnd();
    }
  }
  if (streaming) {
    const lastLineStart = text.lastIndexOf("\n") + 1;
    const lastLine = text.slice(lastLineStart);
    if (lastLine && openingTag.startsWith(lastLine)) return text.slice(0, lastLineStart).trimEnd();
  }
  return text;
}
