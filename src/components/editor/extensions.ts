import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { countLineSyllables } from '@/lib/syllables';
import type { DocType } from '@/types';

export interface ContextualBehaviorOptions {
  getDocType: () => DocType;
  onToggleIndent: () => void;
}

/**
 * Extension TipTap untuk perilaku Enter & Tab kontekstual:
 * - Mode `essay` / `prose_poem`:
 *   - Enter -> paragraf baru konsisten (tanpa <br> ganda)
 *   - Tab -> toggle indentasi awal paragraf (useParagraphIndent)
 * - Mode `poem` / `lyrics`:
 *   - Enter -> line break rapat (<br>) di dalam bait yang sama
 *   - Enter dua kali -> hapus <br> terakhir lalu buat bait baru (<p>)
 */
export const ContextualWritingBehavior = Extension.create<ContextualBehaviorOptions>({
  name: 'contextualWritingBehavior',

  addOptions() {
    return {
      getDocType: () => 'essay',
      onToggleIndent: () => {},
    };
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const docType = this.options.getDocType();
        if (docType !== 'poem' && docType !== 'lyrics') {
          return false; // Biarkan perilaku paragraf default TipTap
        }

        const { state } = editor;
        const { selection } = state;

        // Di dalam heading atau blockquote, tetap pakai perilaku default
        const $from = selection.$from;
        if ($from.parent.type.name !== 'paragraph') {
          return false;
        }

        // Bila sudah berada tepat setelah HardBreak di akhir atau sesudah <br> (Enter kedua),
        // hapus HardBreak tersebut lalu pecah menjadi bait baru (<p>).
        const nodeBefore = $from.nodeBefore;
        if (selection.empty && nodeBefore?.type.name === 'hardBreak') {
          const fromPos = $from.pos - nodeBefore.nodeSize;
          const toPos = $from.pos;
          return editor
            .chain()
            .command(({ tr, dispatch }) => {
              if (dispatch) {
                tr.delete(fromPos, toPos);
              }
              return true;
            })
            .splitBlock()
            .run();
        }

        // Enter pertama di dalam bait -> sisipkan line break rapat
        return editor.commands.setHardBreak();
      },

      Tab: () => {
        const docType = this.options.getDocType();
        if (docType === 'essay' || docType === 'prose_poem') {
          this.options.onToggleIndent();
          return true;
        }
        // Cegah fokus meloncat keluar saat mengetik puisi/lirik
        return true;
      },

      'Shift-Tab': () => {
        return true;
      },
    };
  },
});

export interface SyllableGuideOptions {
  isEnabled: () => boolean;
}

export const syllablePluginKey = new PluginKey('yohakuSyllableGuide');

/**
 * Menampilkan estimasi jumlah suku kata per baris sebagai widget non-destruktif
 * (tidak mengubah HTML dokumen maupun hasil copy ke Substack).
 */
export const SyllableGuide = Extension.create<SyllableGuideOptions>({
  name: 'syllableGuide',

  addOptions() {
    return {
      isEnabled: () => false,
    };
  },

  addProseMirrorPlugins() {
    const isEnabled = this.options.isEnabled;

    return [
      new Plugin({
        key: syllablePluginKey,
        props: {
          decorations(state) {
            if (!isEnabled()) return DecorationSet.empty;

            const decorations: Decoration[] = [];

            state.doc.descendants((node, pos) => {
              if (node.type.name !== 'paragraph' && node.type.name !== 'blockquote') {
                return true;
              }
              if (node.type.name === 'blockquote') return true;

              // Pecah isi paragraf berdasarkan node hardBreak untuk mendapat tiap baris
              let currentText = '';
              let lineEndPos = pos + 1;

              const flushLine = (endPos: number) => {
                const count = countLineSyllables(currentText);
                if (count > 0) {
                  const badge = document.createElement('span');
                  badge.className = 'yohaku-syllable-badge';
                  badge.textContent = String(count);
                  badge.title = `Estimasi ritme: ~${count} suku kata`;
                  badge.setAttribute('contenteditable', 'false');
                  badge.setAttribute('aria-hidden', 'true');
                  decorations.push(
                    Decoration.widget(endPos, badge, {
                      side: 1,
                      key: `syl-${endPos}-${count}`,
                    })
                  );
                }
                currentText = '';
              };

              node.forEach((child, offset) => {
                const childStart = pos + 1 + offset;
                if (child.type.name === 'hardBreak') {
                  flushLine(childStart);
                  lineEndPos = childStart + child.nodeSize;
                } else if (child.isText && child.text) {
                  currentText += child.text;
                  lineEndPos = childStart + child.nodeSize;
                } else {
                  currentText += child.textContent;
                  lineEndPos = childStart + child.nodeSize;
                }
              });

              flushLine(lineEndPos);
              return false;
            });

            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
