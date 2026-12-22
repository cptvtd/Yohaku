const DIPHTHONGS = new Set(['ai', 'au', 'oi', 'ei']);

/**
 * Estimasi jumlah suku kata untuk satu kata berbahasa Indonesia.
 * Aturan heuristik PRD:
 * - Hitung klaster vokal `[aiueo]+`
 * - Diftong (`ai`, `au`, `oi`, `ei`) dihitung sebagai 1 suku kata
 * - Pasangan vokal non-diftong dipecah sebagai suku kata terpisah
 * Hasil bersifat estimasi ritme untuk puisi dan lirik.
 */
export function countWordSyllables(word: string): number {
  const normalized = word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');

  if (!normalized) return 0;

  const clusters = normalized.match(/[aiueo]+/g);
  if (!clusters || clusters.length === 0) {
    // Kata singkatan/tanpa vokal yang punya huruf (mis. "yg", "dg") dihitung minimal 1
    return 1;
  }

  let total = 0;
  for (const cluster of clusters) {
    let i = 0;
    while (i < cluster.length) {
      if (i + 1 < cluster.length && DIPHTHONGS.has(cluster.slice(i, i + 2))) {
        total += 1;
        i += 2;
      } else {
        total += 1;
        i += 1;
      }
    }
  }

  return Math.max(1, total);
}

/**
 * Estimasi jumlah suku kata untuk satu baris teks.
 */
export function countLineSyllables(line: string): number {
  const words = line
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let total = 0;
  for (const word of words) {
    total += countWordSyllables(word);
  }
  return total;
}

export interface PoetryMetrics {
  lineCount: number;
  stanzaCount: number;
  syllablesPerLine: number[];
}

/**
 * Menghitung jumlah baris, bait (stanza), dan suku kata per baris dari HTML TipTap.
 * Setiap `<p>` diperlakukan sebagai satu bait, `<br>` memisahkan baris di dalam bait.
 */
export function analyzePoetryHtml(html: string): PoetryMetrics {
  if (!html) {
    return { lineCount: 0, stanzaCount: 0, syllablesPerLine: [] };
  }

  if (typeof DOMParser === 'undefined') {
    const roughLines = html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      lineCount: roughLines.length,
      stanzaCount: roughLines.length > 0 ? 1 : 0,
      syllablesPerLine: roughLines.map(countLineSyllables),
    };
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = Array.from(doc.body.querySelectorAll('p, h2, h3, blockquote'));

  let stanzaCount = 0;
  const syllablesPerLine: number[] = [];

  for (const block of blocks) {
    // Lewati <p> yang berada di dalam <blockquote> agar tidak terhitung dua kali
    if (block.tagName === 'P' && block.closest('blockquote')) continue;

    const clone = block.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    const lines = (clone.textContent ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length > 0) {
      stanzaCount += 1;
      for (const line of lines) {
        syllablesPerLine.push(countLineSyllables(line));
      }
    }
  }

  return {
    lineCount: syllablesPerLine.length,
    stanzaCount,
    syllablesPerLine,
  };
}

/**
 * Estimasi waktu baca (~200 kata per menit).
 */
export function estimateReadingMinutes(wordCount: number): number {
  if (wordCount <= 0) return 0;
  return Math.max(1, Math.ceil(wordCount / 200));
}
