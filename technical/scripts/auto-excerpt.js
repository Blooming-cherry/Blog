/* global hexo */
'use strict';

/**
 * 首页摘要兜底。
 *
 * NexT 的首页模板（themes/next/layout/_macro/post.swig）只在两种情况下渲染
 * 「摘要 + 阅读全文」：front-matter 写了 description（题记），或者正文里有
 * `<!-- more -->` 分隔标记。两者都没有时它把整篇 content 直接铺在首页。
 * 《己见》既没写题记也没放 more 标记，首页因此展开了全文。
 *
 * 这里在文章渲染完成后补一段摘要：取正文第一个有文字的段落，过长再截断。
 * 有题记、或写了 more 标记的文章不受影响，仍走原来的分支。
 */
const SUMMARY_LIMIT = 240;

function plainText(html) {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstParagraph(content) {
  const pattern = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let match;
  while ((match = pattern.exec(content))) {
    const text = plainText(match[1]);
    if (text) return text;
  }
  return plainText(content);
}

hexo.extend.filter.register('after_post_render', data => {
  if (data.description || data.excerpt) return;

  const text = firstParagraph(data.content || '');
  if (!text) return;

  const chars = Array.from(text);
  const summary = chars.length > SUMMARY_LIMIT
    ? chars.slice(0, SUMMARY_LIMIT).join('') + '……'
    : text;
  data.excerpt = `<p>${summary}</p>`;
}, 20);
