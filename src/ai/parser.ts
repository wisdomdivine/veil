export type FindingSeverity = 'high' | 'medium' | 'low';

export interface FindingItem {
  id: string;
  severity: FindingSeverity;
  title: string;
  quote: string;
  reason: string;
}

export interface ParsedAnalysis {
  summary: string;
  keyDetails: string[];
  findings: FindingItem[];
  questions: string[];
  parsedCleanly: boolean;
  rawMarkdown: string;
}

function cleanBulletPrefix(line: string): string {
  return line.replace(/^\s*(?:[-*•]+|\d+[.)])\s*/, '').trim();
}

function parseFindingLine(line: string, index: number): FindingItem | null {
  const cleaned = cleanBulletPrefix(line);
  if (!cleaned) return null;

  const sevMatch = cleaned.match(/^\[?(HIGH|MEDIUM|LOW)\]?\s*[:\-]?\s*(.+)$/i);
  if (!sevMatch) return null;

  const severity = sevMatch[1].toLowerCase() as FindingSeverity;
  const body = sevMatch[2].trim();

  // Match: Short title: "exact quote". Why it matters
  const quotedMatch = body.match(/^([^:]+?)\s*:\s*["'“]([^"'”]+)["'”]\s*[.,:;]?\s*(.*)$/);
  if (quotedMatch) {
    return {
      id: `finding-${index}`,
      severity,
      title: quotedMatch[1].trim(),
      quote: quotedMatch[2].trim(),
      reason: quotedMatch[3].trim() || 'Worth checking closely before proceeding.',
    };
  }

  const colonIdx = body.indexOf(':');
  if (colonIdx > 0 && colonIdx < 60) {
    return {
      id: `finding-${index}`,
      severity,
      title: body.slice(0, colonIdx).trim(),
      quote: '',
      reason: body.slice(colonIdx + 1).trim(),
    };
  }

  return {
    id: `finding-${index}`,
    severity,
    title: body.slice(0, 64),
    quote: '',
    reason: body,
  };
}

export function parseAnalysisMarkdown(
  markdown: string,
  extraToolFindings: FindingItem[] = []
): ParsedAnalysis {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let currentSection: 'none' | 'summary' | 'details' | 'watch' | 'questions' = 'none';

  const summaryLines: string[] = [];
  const detailLines: string[] = [];
  const watchLines: string[] = [];
  const questionLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      const h = headingMatch[1].toLowerCase();
      if (h.includes('summary')) currentSection = 'summary';
      else if (h.includes('key')) currentSection = 'details';
      else if (h.includes('watch') || h.includes('flag')) currentSection = 'watch';
      else if (h.includes('question') || h.includes('ask') || h.includes('next')) {
        currentSection = 'questions';
      }
      continue;
    }

    if (!trimmed) continue;

    switch (currentSection) {
      case 'summary':
        summaryLines.push(trimmed);
        break;
      case 'details':
        detailLines.push(cleanBulletPrefix(trimmed));
        break;
      case 'watch':
        watchLines.push(trimmed);
        break;
      case 'questions':
        questionLines.push(cleanBulletPrefix(trimmed));
        break;
      default:
        break;
    }
  }

  const parsedFindings: FindingItem[] = [];
  watchLines.forEach((line, idx) => {
    const parsed = parseFindingLine(line, idx);
    if (parsed) {
      parsedFindings.push(parsed);
    } else {
      const fallbackText = cleanBulletPrefix(line);
      if (fallbackText && !/^none\b/i.test(fallbackText)) {
        parsedFindings.push({
          id: `finding-fallback-${idx}`,
          severity: 'low',
          title: 'Note',
          quote: '',
          reason: fallbackText,
        });
      }
    }
  });

  // Merge tool-emitted findings, avoiding duplicates by normalized title/quote
  const mergedFindings = [...parsedFindings];
  for (const toolItem of extraToolFindings) {
    const exists = mergedFindings.some(
      (f) =>
        (toolItem.quote && f.quote && f.quote.toLowerCase() === toolItem.quote.toLowerCase()) ||
        f.title.toLowerCase() === toolItem.title.toLowerCase()
    );
    if (!exists) {
      mergedFindings.push(toolItem);
    } else if (toolItem.quote) {
      const target = mergedFindings.find(
        (f) => f.title.toLowerCase() === toolItem.title.toLowerCase() && !f.quote
      );
      if (target) target.quote = toolItem.quote;
    }
  }

  const severityRank: Record<FindingSeverity, number> = { high: 0, medium: 1, low: 2 };
  mergedFindings.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  const summary = summaryLines.join(' ').trim();
  const parsedCleanly = Boolean(summary || detailLines.length || mergedFindings.length || questionLines.length);

  return {
    summary,
    keyDetails: detailLines.filter(Boolean),
    findings: mergedFindings,
    questions: questionLines.filter(Boolean),
    parsedCleanly,
    rawMarkdown: markdown,
  };
}
