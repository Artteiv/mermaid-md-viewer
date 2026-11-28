<script lang="ts">
  import Card from '#lib/components/Card/Card.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { TID } from '#lib/constants.js';
  import {
    MARKDOWN_EXTENSIONS,
    loadMarkdownFile,
    markdownFile,
    pickMarkdownFile,
    reloadMarkdownFile,
    selectBlock
  } from '#lib/util/markdownFile.svelte.js';
  import { notify } from '#lib/util/notify.js';
  import { validatedState } from '#lib/util/state.svelte.js';
  import ExclamationCircleIcon from '~icons/material-symbols/error-outline-rounded';
  import OpenIcon from '~icons/material-symbols/folder-open-outline-rounded';
  import MarkdownIcon from '~icons/material-symbols/markdown-outline-rounded';
  import ReloadIcon from '~icons/material-symbols/refresh-rounded';

  let fileInput: HTMLInputElement | undefined = $state();

  const reportFailure = (action: string) => (error: unknown) => {
    console.error(error);
    notify(`Could not ${action} the file. Choose it again.`);
  };

  const openFile = async () => {
    if (!(await pickMarkdownFile())) {
      fileInput?.click();
    }
  };

  const onFileChosen = () => {
    const file = fileInput?.files?.[0];
    if (!file || !fileInput) {
      return;
    }
    // Reset so choosing the same file again still fires `change`.
    fileInput.value = '';
    loadMarkdownFile(file).catch(reportFailure('read'));
  };

  const selected = $derived(markdownFile.selectedBlock);
  // Only show an error that belongs to the block on screen, not to a previous one.
  const error = $derived(
    selected && validatedState.current.code === selected.code
      ? validatedState.current.error
      : undefined
  );
</script>

<input
  bind:this={fileInput}
  type="file"
  class="hidden"
  accept={[...MARKDOWN_EXTENSIONS, 'text/markdown'].join(',')}
  data-testid={TID.markdownFileInput}
  onchange={onFileChosen} />

<Card
  isOpen
  isClosable={false}
  title={markdownFile.name ?? 'Markdown file'}
  icon={{ component: MarkdownIcon }}>
  {#snippet actions()}
    <div class="flex items-center gap-1">
      {#if markdownFile.name}
        <Button
          variant="ghost"
          size="sm"
          title="Read the file from disk again"
          data-testid={TID.markdownReloadButton}
          onclick={() => reloadMarkdownFile().catch(reportFailure('reload'))}>
          <ReloadIcon /> Reload
        </Button>
      {/if}
      <Button
        variant="accent"
        size="sm"
        data-testid={TID.markdownOpenButton}
        onclick={() => openFile().catch(reportFailure('open'))}>
        <OpenIcon /> Open file
      </Button>
    </div>
  {/snippet}

  <div class="flex h-full flex-col text-sm">
    {#if !markdownFile.name}
      <p class="m-auto p-6 text-center opacity-60">
        Open a markdown file, or drop one anywhere on this page, to see its Mermaid diagrams.
      </p>
    {:else if markdownFile.blocks.length === 0}
      <p class="m-auto p-6 text-center opacity-60" data-testid={TID.markdownNoBlocks}>
        No <code>```mermaid</code> blocks were found in this file.
      </p>
    {:else}
      <ul class="max-h-[40%] flex-none overflow-auto border-b-2 border-muted">
        {#each markdownFile.blocks as block, index (index)}
          <li>
            <button
              type="button"
              class={[
                'flex w-full items-baseline justify-between gap-3 px-3 py-2 text-left hover:bg-muted',
                index === markdownFile.selectedIndex && 'bg-muted font-semibold text-accent'
              ]}
              aria-current={index === markdownFile.selectedIndex}
              data-testid={TID.markdownBlockItem}
              onclick={() => selectBlock(index)}>
              <span class="truncate">
                {index + 1}. {block.heading ?? block.code.split('\n', 1)[0]}
              </span>
              <span class="flex-none text-xs font-normal opacity-60">line {block.line}</span>
            </button>
          </li>
        {/each}
      </ul>
      <pre
        class="flex-1 overflow-auto p-3 font-mono text-xs"
        data-testid={TID.markdownBlockCode}>{selected?.code}</pre>
      {#if error instanceof Error}
        <div class="flex flex-none flex-col" data-testid={TID.errorContainer}>
          <div class="flex items-center gap-2 bg-slate-900 p-2 text-white">
            <ExclamationCircleIcon class="size-6 text-destructive" aria-hidden="true" />
            <p>Syntax error</p>
          </div>
          <output class="max-h-32 overflow-auto bg-muted p-2">
            <pre>{error.toString()}</pre>
          </output>
        </div>
      {/if}
    {/if}
  </div>
</Card>
