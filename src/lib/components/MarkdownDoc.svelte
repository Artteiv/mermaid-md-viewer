<script lang="ts">
  import { TID } from '#lib/constants.js';
  import { markdownFile, selectBlock } from '#lib/util/markdownFile.svelte.js';
  import { renderMarkdown } from '#lib/util/renderMarkdown.js';

  let root: HTMLDivElement | undefined = $state();

  // Each diagram becomes a button that shows it on the right.
  const html = $derived.by(() => {
    const used: number[] = [];
    return renderMarkdown(markdownFile.text, (code, fallbackIndex) => {
      let blockIndex = markdownFile.blocks.findIndex(
        (candidate, candidateIndex) => !used.includes(candidateIndex) && candidate.code === code
      );
      if (blockIndex === -1) {
        blockIndex = fallbackIndex;
      }
      used.push(blockIndex);
      const block = markdownFile.blocks[blockIndex];
      const label = block?.sid ?? `#${blockIndex + 1}`;
      return `<button type="button" class="not-prose my-2 block w-full rounded-lg border border-dashed border-muted-foreground/40 px-3 py-2 text-left text-amber-500 hover:bg-muted" data-block="${blockIndex}" data-testid="${TID.markdownDocGoto}">▶ Show diagram ${label}</button>`;
    });
  });

  const onclick = (event: MouseEvent) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-block]');
    if (button) {
      selectBlock(Number(button.dataset.block));
    }
  };

  // Scroll to the heading last focused from the tree (double click), never to
  // whichever diagram is merely selected, so the reader keeps their place.
  $effect(() => {
    const heading = markdownFile.docFocus?.heading;
    void html;
    if (!root || !heading) {
      return;
    }
    for (const element of root.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
      const isCurrent = element.textContent?.trim() === heading.replaceAll(/[`*_]/g, '').trim();
      element.classList.toggle('text-accent', isCurrent);
      if (isCurrent) {
        element.scrollIntoView({ block: 'start' });
      }
    }
  });
</script>

<!-- Clicks are delegated to the buttons inside. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
  bind:this={root}
  class="prose prose-sm max-w-none p-3 dark:prose-invert prose-pre:text-xs"
  {onclick}>
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitized by DOMPurify in renderMarkdown -->
  {@html html}
</div>
