import type { Domain } from '../domain/types.ts';
/** Search pages only. Skillexp never invents a link to a specific course or article. */
export function researchLinks(domain: Domain, topic: string, node: string): { name: string; url: string }[] {
  const tag = node.match(/^<([\w-]+)>$/)?.[1];
  const q = encodeURIComponent(tag ? `HTML ${tag} element` : `${topic} ${node}`);
  const heading = tag && /^h[1-6]$/.test(tag) ? 'Heading_Elements' : tag;
  return [
    ...(domain === 'web' ? [tag
      ? { name: 'MDN', url: `https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/${heading}` }
      : { name: 'MDN', url: `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(node)}` }] : []),
    { name: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}` },
    { name: 'Google', url: `https://www.google.com/search?q=${q}` },
  ];
}
