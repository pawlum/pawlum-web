/**
 * Wraps multi-line text for Canvas rendering and caps lines cleanly with an ellipsis.
 */
export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized || maxLines <= 0) {
    return [];
  }

  const measure = (value: string): number =>
    typeof ctx.measureText === 'function' ? ctx.measureText(value).width : value.length * 16;

  const lines: string[] = [];
  const paragraphs = normalized.split('\n');

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (lines.length > 0 && lines.length < maxLines) {
        lines.push('');
      }
      continue;
    }

    let currentLine = '';
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          if (lines.length >= maxLines) {
            return applyEllipsisToLastLine(lines, maxLines, maxWidth, measure);
          }
          currentLine = word;
        } else {
          lines.push(truncateSingleToken(word, maxWidth, measure));
          if (lines.length >= maxLines) {
            return applyEllipsisToLastLine(lines, maxLines, maxWidth, measure);
          }
          currentLine = '';
        }
      }
    }

    if (currentLine) {
      lines.push(currentLine);
      if (lines.length >= maxLines) {
        return applyEllipsisToLastLine(lines, maxLines, maxWidth, measure);
      }
    }
  }

  return lines.slice(0, maxLines);
}

function truncateSingleToken(
  token: string,
  maxWidth: number,
  measure: (value: string) => number
): string {
  if (measure(token) <= maxWidth) {
    return token;
  }
  let trimmed = token;
  while (trimmed.length > 1 && measure(`${trimmed}…`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function applyEllipsisToLastLine(
  lines: string[],
  maxLines: number,
  maxWidth: number,
  measure: (value: string) => number
): string[] {
  const capped = lines.slice(0, maxLines);
  const lastIndex = capped.length - 1;
  if (lastIndex < 0) {
    return capped;
  }
  let last = capped[lastIndex].replace(/…+$/, '').trimEnd();
  if (!last) {
    return capped;
  }
  while (last.length > 1 && measure(`${last}…`) > maxWidth) {
    last = last.slice(0, -1).trimEnd();
  }
  capped[lastIndex] = `${last}…`;
  return capped;
}
