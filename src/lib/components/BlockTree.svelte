<script lang="ts">
  import { TID } from '#lib/constants.js';
  import {
    focusBlockInDocument,
    markdownFile,
    selectBlock
  } from '#lib/util/markdownFile.svelte.js';
  import type { TreeNode } from '#lib/util/reviewDoc.js';
  import { SvelteSet } from 'svelte/reactivity';
  import ChevronIcon from '~icons/material-symbols/chevron-right-rounded';

  const collapsed = new SvelteSet<number>();

  const stepCount = (sid: string | undefined) =>
    sid ? Object.keys(markdownFile.steps).filter((key) => key.startsWith(`${sid}-`)).length : 0;
</script>

{#snippet branch(nodes: TreeNode[], depth: number)}
  {#each nodes as node (node.index)}
    {@const block = markdownFile.blocks[node.index]}
    {@const isSelected = node.index === markdownFile.selectedIndex}
    {@const count = block.sidInherited ? 0 : stepCount(block.sid)}
    <li>
      <div
        class={[
          'flex w-full items-center gap-1 pr-3 hover:bg-muted',
          isSelected && 'bg-muted font-semibold text-accent'
        ]}
        style:padding-left="{0.25 + depth * 1.1}rem">
        {#if node.children.length > 0}
          <button
            type="button"
            class="flex-none rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label={collapsed.has(node.index) ? 'Expand' : 'Collapse'}
            aria-expanded={!collapsed.has(node.index)}
            data-testid={TID.markdownTreeToggle}
            onclick={() =>
              collapsed.has(node.index) ? collapsed.delete(node.index) : collapsed.add(node.index)}>
            <ChevronIcon
              class={['transition-transform', !collapsed.has(node.index) && 'rotate-90']} />
          </button>
        {:else}
          <span class="w-5 flex-none"></span>
        {/if}
        <button
          type="button"
          class="flex min-w-0 flex-1 items-baseline justify-between gap-3 py-2 text-left"
          aria-current={isSelected}
          data-testid={TID.markdownBlockItem}
          title="Click to show the diagram, double-click to also find it in the document"
          onclick={() => selectBlock(node.index)}
          ondblclick={() => focusBlockInDocument(node.index)}>
          <span class="truncate">
            {node.index + 1}. {block.heading ?? block.code.split('\n', 1)[0]}
          </span>
          {#if count > 0}
            <span
              class="flex-none rounded-full bg-amber-500/20 px-1.5 text-xs font-normal text-amber-500"
              title="{count} steps with data">{count}</span>
          {/if}
        </button>
      </div>
      {#if node.children.length > 0 && !collapsed.has(node.index)}
        <ul>{@render branch(node.children, depth + 1)}</ul>
      {/if}
    </li>
  {/each}
{/snippet}

<ul>{@render branch(markdownFile.tree, 0)}</ul>
