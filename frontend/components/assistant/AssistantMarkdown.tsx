import type { ReactNode } from "react";

/**
 * The tiny Markdown subset the assistant is asked to use: bold, italic,
 * inline code and simple lists. Written by hand on purpose — the answer is
 * rendered as React nodes, never as HTML, so nothing the model writes can
 * inject markup.
 */

function inline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g).filter(Boolean);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={key} className="rounded bg-primary-tint px-1 py-0.5 text-[0.92em] text-primary">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return <span key={key}>{part}</span>;
  });
}

export function AssistantMarkdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let ordered = false;

  const flush = () => {
    if (list.length === 0) return;
    const items = list.map((item, i) => (
      <li key={`li-${blocks.length}-${i}`} className="leading-relaxed">
        {inline(item, `li-${blocks.length}-${i}`)}
      </li>
    ));
    blocks.push(
      ordered ? (
        <ol key={`ol-${blocks.length}`} className="my-1.5 ml-4 list-decimal space-y-1">
          {items}
        </ol>
      ) : (
        <ul key={`ul-${blocks.length}`} className="my-1.5 ml-4 list-disc space-y-1">
          {items}
        </ul>
      ),
    );
    list = [];
  };

  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      return;
    }
    const bullet = line.match(/^\s*[-•*]\s+(.*)$/);
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    if (bullet) {
      if (ordered) flush();
      ordered = false;
      list.push(bullet[1]);
      return;
    }
    if (numbered) {
      if (!ordered) flush();
      ordered = true;
      list.push(numbered[2]);
      return;
    }
    flush();
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    blocks.push(
      <p key={`p-${index}`} className={heading ? "mt-2 font-semibold text-ink" : "leading-relaxed"}>
        {inline(heading ? heading[1] : line, `p-${index}`)}
      </p>,
    );
  });
  flush();

  return <div className="space-y-1.5 break-words text-[13.5px] text-ink/90">{blocks}</div>;
}
