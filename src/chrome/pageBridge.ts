import type { FindingSeverity } from '../ai/parser';

export interface ActiveTabInfo {
  tabId: number;
  url: string;
  title: string;
}

export interface PageTextResult {
  text: string;
  tab: ActiveTabInfo;
}

const RESTRICTED_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'edge://',
  'about:',
  'view-source:',
  'https://chromewebstore.google.com',
  'https://chrome.google.com/webstore',
];

function isRestrictedUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (RESTRICTED_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return true;
  }
  if (lower.endsWith('.pdf') && !lower.includes('html')) {
    return true;
  }
  return false;
}

export async function getActiveTabInfo(): Promise<ActiveTabInfo | null> {
  if (typeof chrome === 'undefined' || !chrome.tabs) return null;
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || typeof tab.id !== 'number') return null;
  return {
    tabId: tab.id,
    url: tab.url ?? '',
    title: tab.title ?? 'Current tab',
  };
}

export async function readActiveTabText(mode: 'page' | 'selection'): Promise<PageTextResult> {
  if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
    throw new Error('Tab reading only works inside the Chrome extension.');
  }

  const tab = await getActiveTabInfo();
  if (!tab) {
    throw new Error('Could not find an active browser tab.');
  }

  if (!tab.url || isRestrictedUrl(tab.url)) {
    throw new Error(
      'Chrome keeps browser settings, PDF viewers, and web store pages private. Copy the text and switch to the Paste tab.'
    );
  }

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.tabId },
      func: (extractMode: 'page' | 'selection') => {
        if (extractMode === 'selection') {
          return window.getSelection()?.toString() ?? '';
        }
        return document.body?.innerText ?? '';
      },
      args: [mode],
    });

    const text = String(results?.[0]?.result ?? '').trim();
    if (!text) {
      throw new Error(
        mode === 'selection'
          ? 'No text is highlighted on this page yet. Select a paragraph first or use This page.'
          : 'This page appears empty or blocks text reading. Try copying the text into the Paste tab.'
      );
    }

    return { text, tab };
  } catch (error) {
    if (error instanceof Error && error.message.includes('Paste tab')) {
      throw error;
    }
    throw new Error(
      'Could not read this page directly. Copy the text and paste it in the Paste tab instead.'
    );
  }
}

export interface PageHighlightTarget {
  quote: string;
  label: string;
  severity: FindingSeverity;
}

/**
 * Draws crisp Figma style selection frames and floating bot cursor tags around
 * matched quotes directly on the active webpage DOM.
 */
export async function highlightFindingOnActiveTab(
  target: PageHighlightTarget
): Promise<{ found: boolean }> {
  if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
    return { found: false };
  }

  const tab = await getActiveTabInfo();
  if (!tab || !tab.url || isRestrictedUrl(tab.url)) {
    return { found: false };
  }

  if (!target.quote.trim()) {
    return { found: false };
  }

  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId: tab.tabId },
      func: (quote: string, label: string, severity: 'high' | 'medium' | 'low') => {
        // Remove previous Veil markers cleanly
        document.querySelectorAll('[data-veil-overlay="true"]').forEach((el) => el.remove());

        const colorMap = {
          high: { stroke: '#DC2626', bg: 'rgba(220, 38, 38, 0.08)', pill: '#DC2626' },
          medium: { stroke: '#D97706', bg: 'rgba(217, 119, 6, 0.08)', pill: '#D97706' },
          low: { stroke: '#2563EB', bg: 'rgba(37, 99, 235, 0.08)', pill: '#2563EB' },
        };
        const palette = colorMap[severity] || colorMap.medium;

        const cleanNeedle = quote.replace(/\s+/g, ' ').trim();
        const shortNeedle = cleanNeedle.slice(0, Math.min(48, cleanNeedle.length)).toLowerCase();
        if (!shortNeedle) return { found: false };

        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            const tag = parent.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') {
              return NodeFilter.FILTER_REJECT;
            }
            if (!node.textContent || node.textContent.trim().length < 4) {
              return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
          },
        });

        let matchedRange: Range | null = null;
        let current: Node | null;
        while ((current = walker.nextNode())) {
          const content = current.textContent ?? '';
          const normalized = content.toLowerCase();
          const idx = normalized.indexOf(shortNeedle);
          if (idx >= 0) {
            const range = document.createRange();
            range.setStart(current, idx);
            range.setEnd(current, Math.min(content.length, idx + cleanNeedle.length));
            matchedRange = range;
            break;
          }
        }

        if (!matchedRange) return { found: false };

        const rect = matchedRange.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return { found: false };

        const scrollX = window.scrollX;
        const scrollY = window.scrollY;

        const box = document.createElement('div');
        box.setAttribute('data-veil-overlay', 'true');
        box.style.position = 'absolute';
        box.style.left = `${rect.left + scrollX - 6}px`;
        box.style.top = `${rect.top + scrollY - 4}px`;
        box.style.width = `${rect.width + 12}px`;
        box.style.height = `${rect.height + 8}px`;
        box.style.border = `1.5px solid ${palette.stroke}`;
        box.style.backgroundColor = palette.bg;
        box.style.borderRadius = '4px';
        box.style.pointerEvents = 'none';
        box.style.zIndex = '2147483646';
        box.style.boxSizing = 'border-box';

        // Four crisp corner handles like Figma selection frames
        const handleCoords = [
          ['-4px', '-4px'],
          ['calc(100% - 3px)', '-4px'],
          ['-4px', 'calc(100% - 3px)'],
          ['calc(100% - 3px)', 'calc(100% - 3px)'],
        ];
        for (const [hx, hy] of handleCoords) {
          const handle = document.createElement('div');
          handle.style.position = 'absolute';
          handle.style.left = hx;
          handle.style.top = hy;
          handle.style.width = '7px';
          handle.style.height = '7px';
          handle.style.background = '#FFFFFF';
          handle.style.border = `1.5px solid ${palette.stroke}`;
          handle.style.borderRadius = '1px';
          box.appendChild(handle);
        }

        // Floating cursor arrow + pill label
        const cursorWrap = document.createElement('div');
        cursorWrap.style.position = 'absolute';
        cursorWrap.style.left = `${Math.min(rect.width, 160)}px`;
        cursorWrap.style.top = '-28px';
        cursorWrap.style.display = 'flex';
        cursorWrap.style.alignItems = 'center';
        cursorWrap.style.gap = '4px';
        cursorWrap.style.fontFamily = 'Inter, system-ui, sans-serif';

        const svgNS = 'http://www.w3.org/2000/svg';
        const arrowSvg = document.createElementNS(svgNS, 'svg');
        arrowSvg.setAttribute('width', '16');
        arrowSvg.setAttribute('height', '16');
        arrowSvg.setAttribute('viewBox', '0 0 18 18');
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', 'M2 2L15 8.5L9.5 10.5L7.5 16L2 2Z');
        path.setAttribute('fill', palette.pill);
        path.setAttribute('stroke', '#FFFFFF');
        path.setAttribute('stroke-width', '1.5');
        arrowSvg.appendChild(path);

        const pill = document.createElement('span');
        pill.textContent = label;
        pill.style.background = palette.pill;
        pill.style.color = '#FFFFFF';
        pill.style.fontSize = '11px';
        pill.style.fontWeight = '600';
        pill.style.padding = '3px 8px';
        pill.style.borderRadius = '999px';
        pill.style.whiteSpace = 'nowrap';
        pill.style.boxShadow = '0 2px 6px rgba(0, 0, 0, 0.14)';

        cursorWrap.appendChild(arrowSvg);
        cursorWrap.appendChild(pill);
        box.appendChild(cursorWrap);
        document.body.appendChild(box);

        box.animate(
          [
            { opacity: 0, transform: 'scale(0.96)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );

        cursorWrap.animate(
          [
            { opacity: 0, transform: 'translate(-10px, -8px)' },
            { opacity: 1, transform: 'translate(0px, 0px)' },
          ],
          { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );

        window.scrollTo({
          top: Math.max(0, rect.top + scrollY - window.innerHeight * 0.35),
          behavior: 'smooth',
        });

        return { found: true };
      },
      args: [target.quote, target.label, target.severity],
    });

    return (res?.[0]?.result as { found: boolean } | undefined) ?? { found: false };
  } catch {
    return { found: false };
  }
}

export async function clearPageHighlights(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) return;
  const tab = await getActiveTabInfo();
  if (!tab || !tab.url || isRestrictedUrl(tab.url)) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.tabId },
      func: () => {
        document.querySelectorAll('[data-veil-overlay="true"]').forEach((el) => el.remove());
      },
    });
  } catch {
    // Ignore restricted pages
  }
}
