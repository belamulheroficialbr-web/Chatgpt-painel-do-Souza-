import React from 'react';

interface FormattedChatTextProps {
  text: string;
  className?: string;
}

function renderInlineFormatting(line: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(line.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-[#FFF4D6]">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded bg-black/35 border border-[#D4AF37]/20 font-mono text-[0.9em] text-[#F3D578]"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else {
      tokens.push(raw);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push(line.slice(lastIndex));
  }
  return tokens;
}

export function FormattedChatText({
  text,
  className = '',
}: FormattedChatTextProps) {
  const normalized = (text || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return null;

  const lines = normalized.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: Array<{ ordered: boolean; num?: string; content: string }> = [];
  let keyIdx = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const items = listItems;
    listItems = [];

    if (isOrdered) {
      blocks.push(
        <ol key={`ol-${keyIdx++}`} className="space-y-1 pl-1">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 leading-relaxed">
              <span className="font-mono text-[11px] font-semibold text-[#E6C567] mt-[2px] shrink-0">
                {item.num || `${idx + 1}.`}
              </span>
              <span className="min-w-0 flex-1 break-words">
                {renderInlineFormatting(item.content)}
              </span>
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`ul-${keyIdx++}`} className="space-y-1 pl-1">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 leading-relaxed">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] mt-[7px] shrink-0"
              />
              <span className="min-w-0 flex-1 break-words">
                {renderInlineFormatting(item.content)}
              </span>
            </li>
          ))}
        </ul>
      );
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList();
      listItems.push({ ordered: false, content: bulletMatch[1] });
      continue;
    }

    const orderedMatch = /^(\d+[.)])\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList();
      listItems.push({
        ordered: true,
        num: orderedMatch[1],
        content: orderedMatch[2],
      });
      continue;
    }

    flushList();

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <div
          key={`h-${keyIdx++}`}
          className="font-display font-semibold text-[#F8E49D] pt-0.5"
        >
          {renderInlineFormatting(headingMatch[1])}
        </div>
      );
      continue;
    }

    blocks.push(
      <p key={`p-${keyIdx++}`} className="leading-relaxed break-words">
        {renderInlineFormatting(trimmed)}
      </p>
    );
  }

  flushList();

  return <div className={`space-y-1.5 ${className}`}>{blocks}</div>;
}
