import type { WebpageResult } from '@agent-learning/contracts';

/** 网页正文就是各个内容块的文字：块之间空一行，列表一项一行。 */
export function blocksToText(blocks: WebpageResult['blocks']): string {
  return blocks.map(block => block.kind === 'list' ? block.items.join('\n') : block.text).join('\n\n').trim();
}

/** Converts only the Readability article subtree into safe textual blocks. */
export function extractWebpageBlocks(root: Element): WebpageResult['blocks'] {
    const blocks: WebpageResult['blocks'] = [];
    const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
    const walk = (element: Element): void => {
      const tag = element.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) { const text = clean(element.textContent ?? ''); if (text) blocks.push({ kind: 'heading', level: Number(tag[1]), text }); return; }
      if (tag === 'pre') { const text = (element.textContent ?? '').replace(/^\n|\n$/g, ''); const language = element.querySelector('code')?.className.match(/(?:language|lang)-([\w+-]+)/)?.[1]; if (text.trim()) blocks.push({ kind: 'code', text, ...(language ? { language } : {}) }); return; }
      if (tag === 'p') { const text = clean(element.textContent ?? ''); if (text) blocks.push({ kind: 'paragraph', text }); return; }
      if (tag === 'ul' || tag === 'ol') {
        let items: string[] = [];
        const flushList = () => { if (items.length) blocks.push({ kind: 'list', ordered: tag === 'ol', items }); items = []; };
        for (const item of [...element.children].filter(item => item.tagName.toLowerCase() === 'li')) {
          if (!item.querySelector('pre,ul,ol')) { const text = clean(item.textContent ?? ''); if (text) items.push(text); continue; }
          flushList();
          let prose = '';
          const flushProse = () => { const text = clean(prose); if (text) items.push(text); prose = ''; flushList(); };
          const part = (node: Node): void => {
            if (node.nodeType === 3) { prose += node.textContent ?? ''; return; }
            if (node.nodeType !== 1) return;
            const child = node as Element;
            if (['pre', 'ul', 'ol'].includes(child.tagName.toLowerCase())) { flushProse(); walk(child); return; }
            for (const nested of child.childNodes) part(nested);
            if (['p', 'div', 'br'].includes(child.tagName.toLowerCase())) prose += ' ';
          };
          for (const child of item.childNodes) part(child);
          flushProse();
        }
        flushList(); return;
      }
      for (const child of element.childNodes) {
        if (child.nodeType === 1) walk(child as Element);
        else if (child.nodeType === 3) { const text = clean(child.textContent ?? ''); if (text) blocks.push({ kind: 'paragraph', text }); }
      }
    };
    walk(root);
    return blocks;
}
