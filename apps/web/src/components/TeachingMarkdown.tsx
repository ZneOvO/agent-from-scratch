import type { ReactNode } from 'react';
function inline(text: string): ReactNode[] {
  return text.split(/(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*)/g).map((part, index) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) {
      const href = link[2]!;
      if (/^https?:\/\//i.test(href) || /^\/(?!\/)/.test(href)) return <a key={index} href={href} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
    }
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return part;
  });
}
/** Text-only Markdown subset. Raw HTML is displayed as text and never inserted into the DOM. */
export function TeachingMarkdown({ markdown }: { markdown: string }) {
  const blocks: ReactNode[] = []; const lines = markdown.split('\n'); let code: string[] | undefined;
  for (const [index, line] of lines.entries()) {
    if (line.startsWith('```')) { if (code) { blocks.push(<pre key={index}><code>{code.join('\n')}</code></pre>); code = undefined; } else code = []; continue; }
    if (code) { code.push(line); continue; }
    if (/^### /.test(line)) blocks.push(<h4 key={index}>{inline(line.slice(4))}</h4>);
    else if (/^## /.test(line)) blocks.push(<h3 key={index}>{inline(line.slice(3))}</h3>);
    else if (/^# /.test(line)) blocks.push(<h2 key={index}>{inline(line.slice(2))}</h2>);
    else if (line.trim()) blocks.push(<p key={index}>{inline(line)}</p>);
  }
  if (code) blocks.push(<pre key="unclosed-code">{code.join('\n')}</pre>);
  return <div>{blocks}</div>;
}
