<script lang="ts">
  import BlockTree from '#lib/components/BlockTree.svelte';
  import Card from '#lib/components/Card/Card.svelte';
  import MarkdownDoc from '#lib/components/MarkdownDoc.svelte';
  import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import { TID } from '#lib/constants.js';
  import {
    MARKDOWN_EXTENSIONS,
    loadMarkdownFile,
    markdownFile,
    pickMarkdownFile,
    reloadMarkdownFile,
    selectBlock,
    setPanelTab,
    type PanelTab
  } from '#lib/util/markdownFile.svelte.js';
  import { renderMarkdown } from '#lib/util/renderMarkdown.js';
  import { blockIndexBySid } from '#lib/util/reviewDoc.js';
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

  // A broken diagram is easiest to fix from its code.
  $effect(() => {
    if (error instanceof Error) {
      setPanelTab('code');
    }
  });

  const step = $derived(
    markdownFile.selectedStepKey ? markdownFile.steps[markdownFile.selectedStepKey] : undefined
  );
  // `S1-2` is the data of step 2 of S1; the diagram zooming into it is `S1.2`.
  const zoomIndex = $derived.by(() => {
    const key = markdownFile.selectedStepKey;
    if (!key) {
      return -1;
    }
    const dash = key.lastIndexOf('-');
    return blockIndexBySid(markdownFile.blocks, `${key.slice(0, dash)}.${key.slice(dash + 1)}`);
  });

  const tabs: { label: string; testId: string; value: PanelTab }[] = [
    { label: 'Step', testId: TID.markdownTabStep, value: 'step' },
    { label: 'Document', testId: TID.markdownTabDoc, value: 'doc' },
    { label: 'Code', testId: TID.markdownTabCode, value: 'code' }
  ];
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
      <div class="max-h-[40%] flex-none overflow-auto border-b-2 border-muted">
        <BlockTree />
      </div>
      <ToggleGroup.Root
        type="single"
        variant="outline"
        class="m-2 flex-none"
        value={markdownFile.panelTab}
        onValueChange={(value) => value && setPanelTab(value as PanelTab)}>
        {#each tabs as tab (tab.value)}
          <ToggleGroup.Item value={tab.value} class="flex-1" data-testid={tab.testId}>
            {tab.label}
          </ToggleGroup.Item>
        {/each}
      </ToggleGroup.Root>
      <div class="min-h-0 flex-1 overflow-auto">
        {#if markdownFile.panelTab === 'code'}
          <pre
            class="p-3 font-mono text-xs"
            data-testid={TID.markdownBlockCode}>{selected?.code}</pre>
        {:else if markdownFile.panelTab === 'doc'}
          <MarkdownDoc />
        {:else if step}
          <div
            class="prose prose-sm max-w-none p-3 dark:prose-invert prose-pre:text-xs"
            data-testid={TID.markdownStepDetail}>
            <h3>{step.title}</h3>
            <!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitized by DOMPurify in renderMarkdown -->
            {@html renderMarkdown(step.body)}
          </div>
        {:else}
          <p class="p-3 opacity-60" data-testid={TID.markdownStepDetail}>
            {markdownFile.selectedStepKey
              ? 'This step has no data yet.'
              : 'Click a step number in the diagram. Highlighted numbers have data.'}
          </p>
        {/if}
        {#if markdownFile.panelTab === 'step' && zoomIndex !== -1}
          <button
            type="button"
            class="mx-3 mb-3 text-amber-500 hover:underline"
            onclick={() => selectBlock(zoomIndex)}>
            ▶ Zoom in: {markdownFile.blocks[zoomIndex].sid}
          </button>
        {/if}
      </div>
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
