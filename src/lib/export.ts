import TurndownService from 'turndown';
import type { WritingDocument } from '@/types';

const ALLOWED_TAGS = new Set([
  'P',
  'BR',
  'STRONG',
  'B',
  'EM',
  'I',
  'BLOCKQUOTE',
  'H2',
  'H3',
  'HR',
  'UL',
  'OL',
  'LI',
]);

function normalizeInlineNode(node: Node, targetDoc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return targetDoc.createTextNode(node.textContent ?? '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();

  if (tag === 'BR') {
    return targetDoc.createElement('br');
  }

  // Konversi inline style font-weight / font-style menjadi semantik <strong> / <em>
  const isBold =
    tag === 'STRONG' ||
    tag === 'B' ||
    (el.style?.fontWeight &&
      (el.style.fontWeight === 'bold' || Number(el.style.fontWeight) >= 600));
  const isItalic =
    tag === 'EM' || tag === 'I' || el.style?.fontStyle === 'italic';

  const fragment = targetDoc.createDocumentFragment();
  el.childNodes.forEach((child) => {
    const cleaned = normalizeInlineNode(child, targetDoc);
    if (cleaned) fragment.appendChild(cleaned);
  });

  if (isBold && isItalic) {
    const strong = targetDoc.createElement('strong');
    const em = targetDoc.createElement('em');
    em.appendChild(fragment);
    strong.appendChild(em);
    return strong;
  }
  if (isBold) {
    const strong = targetDoc.createElement('strong');
    strong.appendChild(fragment);
    return strong;
  }
  if (isItalic) {
    const em = targetDoc.createElement('em');
    em.appendChild(fragment);
    return em;
  }

  return fragment;
}

/**
 * Membersihkan HTML hasil paste dari WhatsApp/Docs/browser:
 * membuang seluruh inline style, class, span, font, warna, dan background;
 * hanya menyisakan bold, italic, blockquote, heading, hr, dan struktur paragraf.
 */
export function sanitizePastedHtml(rawHtml: string): string {
  if (!rawHtml || typeof DOMParser === 'undefined') return rawHtml;

  const parsed = new DOMParser().parseFromString(rawHtml, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const outBody = outDoc.body;

  const mapBlockTag = (tag: string): string => {
    if (tag === 'H1' || tag === 'H2') return 'h2';
    if (tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6') return 'h3';
    if (tag === 'BLOCKQUOTE') return 'blockquote';
    if (tag === 'HR') return 'hr';
    return 'p';
  };

  const processChildren = (parent: Node, targetParent: Node) => {
    let inlineBuffer: DocumentFragment | null = null;

    const flushBuffer = () => {
      if (!inlineBuffer) return;
      const text = inlineBuffer.textContent ?? '';
      if (text.trim().length > 0) {
        const p = outDoc.createElement('p');
        p.appendChild(inlineBuffer);
        targetParent.appendChild(p);
      }
      inlineBuffer = null;
    };

    parent.childNodes.forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName.toUpperCase();

        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'META' || tag === 'TITLE') {
          return;
        }

        if (tag === 'HR') {
          flushBuffer();
          targetParent.appendChild(outDoc.createElement('hr'));
          return;
        }

        if (tag === 'UL' || tag === 'OL') {
          flushBuffer();
          const list = outDoc.createElement(tag.toLowerCase());
          el.querySelectorAll(':scope > li').forEach((li) => {
            const cleanLi = outDoc.createElement('li');
            li.childNodes.forEach((liChild) => {
              const cleaned = normalizeInlineNode(liChild, outDoc);
              if (cleaned) cleanLi.appendChild(cleaned);
            });
            if ((cleanLi.textContent ?? '').trim().length > 0) {
              list.appendChild(cleanLi);
            }
          });
          if (list.childNodes.length > 0) targetParent.appendChild(list);
          return;
        }

        if (
          tag === 'P' ||
          tag === 'DIV' ||
          tag === 'H1' ||
          tag === 'H2' ||
          tag === 'H3' ||
          tag === 'H4' ||
          tag === 'H5' ||
          tag === 'H6' ||
          tag === 'BLOCKQUOTE' ||
          tag === 'SECTION' ||
          tag === 'ARTICLE'
        ) {
          flushBuffer();

          // Bila div/section berisi elemen blok lain, urai isinya langsung
          const hasBlockChild = Array.from(el.children).some((c) =>
            ['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'UL', 'OL', 'HR'].includes(
              c.tagName.toUpperCase()
            )
          );

          if ((tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') && hasBlockChild) {
            processChildren(el, targetParent);
            return;
          }

          const mapped = mapBlockTag(tag);
          const blockEl = outDoc.createElement(mapped);

          if (mapped === 'blockquote') {
            if (hasBlockChild) {
              processChildren(el, blockEl);
            } else {
              const innerP = outDoc.createElement('p');
              el.childNodes.forEach((c) => {
                const cleaned = normalizeInlineNode(c, outDoc);
                if (cleaned) innerP.appendChild(cleaned);
              });
              if ((innerP.textContent ?? '').trim().length > 0) {
                blockEl.appendChild(innerP);
              }
            }
          } else {
            el.childNodes.forEach((c) => {
              const cleaned = normalizeInlineNode(c, outDoc);
              if (cleaned) blockEl.appendChild(cleaned);
            });
          }

          const hasMeaningfulContent =
            (blockEl.textContent ?? '').trim().length > 0 || blockEl.querySelector('br') !== null;
          if (hasMeaningfulContent) {
            targetParent.appendChild(blockEl);
          }
          return;
        }
      }

      if (!inlineBuffer) inlineBuffer = outDoc.createDocumentFragment();
      const cleaned = normalizeInlineNode(child, outDoc);
      if (cleaned) inlineBuffer.appendChild(cleaned);
    });

    flushBuffer();
  };

  processChildren(parsed.body, outBody);
  return outBody.innerHTML || '';
}

/**
 * Membersihkan HTML TipTap untuk tempel ke Substack (tanpa atribut/style/double <br>).
 */
export function buildSubstackHtml(
  doc: Pick<WritingDocument, 'title' | 'subtitle' | 'contentHtml'>,
  options: { includeHeader: boolean }
): { html: string; plain: string } {
  const parsed = new DOMParser().parseFromString(doc.contentHtml || '<p></p>', 'text/html');

  // Buang atribut asing & elemen kosong ganda
  const stripAttrs = (root: Element) => {
    Array.from(root.querySelectorAll('*')).forEach((el) => {
      const tag = el.tagName.toUpperCase();
      if (!ALLOWED_TAGS.has(tag)) {
        el.replaceWith(...Array.from(el.childNodes));
        return;
      }
      Array.from(el.attributes).forEach((attr) => el.removeAttribute(attr.name));
    });
  };
  stripAttrs(parsed.body);

  // Hapus <p> kosong dan rapikan <br> ganda beruntun di ujung paragraf
  Array.from(parsed.body.querySelectorAll('p')).forEach((p) => {
    const inner = p.innerHTML
      .replace(/(<br\s*\/?>\s*){2,}/gi, '<br>')
      .replace(/^(<br\s*\/?>)+|(<br\s*\/?>)+$/gi, '')
      .trim();
    if (!inner && (p.textContent ?? '').trim().length === 0) {
      p.remove();
    } else {
      p.innerHTML = inner;
    }
  });

  // Konversi H3 menjadi H2 agar rapi di editor Substack (tetap simpan H2/H3 bersih)
  const parts: string[] = [];
  if (options.includeHeader) {
    if (doc.title.trim()) {
      parts.push(`<h1>${escapeHtml(doc.title.trim())}</h1>`);
    }
    if (doc.subtitle.trim()) {
      parts.push(`<p><em>${escapeHtml(doc.subtitle.trim())}</em></p>`);
    }
  }
  parts.push(parsed.body.innerHTML.trim());

  const html = parts.filter(Boolean).join('\n');
  const plainParts: string[] = [];
  if (options.includeHeader) {
    if (doc.title.trim()) plainParts.push(doc.title.trim());
    if (doc.subtitle.trim()) plainParts.push(doc.subtitle.trim());
  }

  const plainBody = htmlToCleanPlainText(parsed.body.innerHTML);
  if (plainBody) plainParts.push(plainBody);

  return {
    html,
    plain: plainParts.join('\n\n'),
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function htmlToCleanPlainText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks: string[] = [];

  Array.from(doc.body.children).forEach((el) => {
    const tag = el.tagName.toUpperCase();
    if (tag === 'HR') {
      blocks.push('---');
      return;
    }
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    const text = (clone.textContent ?? '').trim();
    if (!text) return;
    if (tag === 'BLOCKQUOTE') {
      blocks.push(
        text
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n')
      );
    } else {
      blocks.push(text);
    }
  });

  return blocks.join('\n\n');
}

/**
 * Menyalin Rich HTML (text/html) beserta fallback text/plain ke clipboard.
 */
export async function copySubstackToClipboard(
  doc: Pick<WritingDocument, 'title' | 'subtitle' | 'contentHtml'>,
  options: { includeHeader: boolean }
): Promise<void> {
  const { html, plain } = buildSubstackHtml(doc, options);

  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    const item = new ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([plain], { type: 'text/plain' }),
    });
    await navigator.clipboard.write([item]);
    return;
  }

  await navigator.clipboard.writeText(plain);
}

const turndown = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  emDelimiter: '*',
  strongDelimiter: '**',
  bulletListMarker: '-',
});

turndown.addRule('lineBreak', {
  filter: 'br',
  replacement: () => '  \n',
});

function yamlEscape(value: string): string {
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped}"`;
}

/**
 * Menghasilkan file Markdown lengkap dengan YAML frontmatter sesuai PRD.
 */
export function buildMarkdownWithFrontmatter(doc: WritingDocument): string {
  const tagsYaml =
    doc.tags.length > 0
      ? `[${doc.tags.map((t) => yamlEscape(t)).join(', ')}]`
      : '[]';

  const frontmatter = [
    '---',
    `title: ${yamlEscape(doc.title || 'Tanpa Judul')}`,
    `subtitle: ${yamlEscape(doc.subtitle || '')}`,
    `type: ${doc.type}`,
    `status: ${doc.status}`,
    `tags: ${tagsYaml}`,
    `createdAt: ${doc.createdAt}`,
    `updatedAt: ${doc.updatedAt}`,
    '---',
  ].join('\n');

  const body = turndown.turndown(doc.contentHtml || '').trim();
  return `${frontmatter}\n\n${body}\n`;
}

export function slugifyFilename(title: string): string {
  const base = (title || 'tanpa-judul')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${base || 'tanpa-judul'}.md`;
}

export function downloadMarkdownFile(doc: WritingDocument): string {
  const markdown = buildMarkdownWithFrontmatter(doc);
  const filename = slugifyFilename(doc.title);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return filename;
}
