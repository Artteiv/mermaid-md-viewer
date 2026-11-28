<script lang="ts">
  import BlockTree from '#lib/components/BlockTree.svelte';
  import Card from '#lib/components/Card/Card.svelte';
  import MarkdownDoc from '#lib/components/MarkdownDoc.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import * as Resizable from '#lib/components/ui/resizable/index.js';
  import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
  import { TID } from '#lib/constants.js';
  import {
    MARKDOWN_EXTENSIONS,
    loadMarkdownFile,
    markdownFile,
    pickMarkdownFile,
    reloadMarkdownFile,
    selectBlock,
    selectStep,
    setPanelTab,
    type PanelTab
  } from '#lib/util/markdownFile.svelte.js';
  import { notify } from '#lib/util/notify.js';
  import { renderMarkdown } from '#lib/util/renderMarkdown.js';
  import { blockIndexBySid, stepRefsForBlock } from '#lib/util/reviewDoc.js';
  import { validatedState } from '#lib/util/state.svelte.js';
  import ChevronIcon from '~icons/material-symbols/chevron-right-rounded';
  import ExclamationCircleIcon from '~icons/material-symbols/error-outline-rounded';
  import OpenIcon from '~icons/material-symbols/folder-open-outline-rounded';
  import MarkdownIcon from '~icons/material-symbols/markdown-outline-rounded';
  import ReloadIcon from '~icons/material-symbols/refresh-rounded';

  let {
    onFocusStep
  }: {
    /** Called on double-click of a step reference to center/zoom the SVG on it. */
    onFocusStep?: (key: string) => void;
  } = $props();

  let fileInput: HTMLInputElement | undefined = $state();
  let refsOpen = $state(true);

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
  const stepRefs = $derived(
    selected
      ? stepRefsForBlock(
          selected.sidInherited ? undefined : selected.sid,
          markdownFile.steps,
          markdownFile.blocks,
          selected.code,
          markdownFile.apiStepIndex
        )
      : []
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
      <Resizable.PaneGroup
        direction="vertical"
        autoSaveId="markdownPanelVertical"
        class="min-h-0 flex-1">
        <Resizable.Pane defaultSize={26} minSize={8}>
          <div class="h-full overflow-auto">
            <BlockTree />
          </div>
        </Resizable.Pane>
        <Resizable.Handle withHandle class="bg-muted transition-colors hover:bg-amber-500/50" />
        <Resizable.Pane defaultSize={74} minSize={25}>
          <div class="flex h-full flex-col">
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
            {#if markdownFile.panelTab === 'code'}
              <div class="min-h-0 flex-1 overflow-auto">
                <pre
                  class="p-3 font-mono text-xs"
                  data-testid={TID.markdownBlockCode}>{selected?.code}</pre>
              </div>
            {:else if markdownFile.panelTab === 'doc'}
              <div class="min-h-0 flex-1 overflow-auto">
                <MarkdownDoc />
              </div>
            {:else}
              {#if stepRefs.length > 0}
                <div class="flex-none border-b border-muted">
                  <button
                    type="button"
                    class="flex w-full items-center justify-between px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    onclick={() => (refsOpen = !refsOpen)}>
                    <span class="flex items-center gap-1">
                      <ChevronIcon
                        class={['size-4 transition-transform', refsOpen && 'rotate-90']} />
                      References ({stepRefs.length})
                    </span>
                    <span class="text-[11px] opacity-60">dbl-click to focus</span>
                  </button>
                  {#if refsOpen}
                    <div class="max-h-36 overflow-auto px-2 pb-2">
                      <div class="flex flex-col gap-1">
                        {#each stepRefs as ref (ref.key)}
                          {@const isSelected = ref.key === markdownFile.selectedStepKey}
                          <div class="flex items-center gap-1">
                            <button
                              type="button"
                              class={[
                                'flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-muted',
                                isSelected
                                  ? 'bg-amber-500/20 font-medium text-amber-300'
                                  : 'text-foreground/90'
                              ]}
                              onclick={() => selectStep(ref.key)}
                              ondblclick={() => {
                                selectStep(ref.key);
                                onFocusStep?.(ref.key);
                              }}>
                              <span
                                class={[
                                  'flex h-5 min-w-5 flex-none items-center justify-center rounded-full px-1 text-[11px] font-semibold',
                                  isSelected
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'bg-amber-500/20 text-amber-400'
                                ]}>{ref.step}</span>
                              <span class="truncate">{ref.label}</span>
                            </button>
                            {#if ref.zoomIndex !== -1 && ref.zoomSid}
                              <button
                                type="button"
                                class="flex-none rounded bg-muted px-1.5 py-0.5 text-[11px] text-amber-400 hover:bg-amber-500/20"
                                title="Open diagram {ref.zoomSid}"
                                onclick={() => selectBlock(ref.zoomIndex)}>
                                ↗ {ref.zoomSid}
                              </button>
                            {/if}
                          </div>
                        {/each}
                      </div>
                    </div>
                  {/if}
                </div>
              {/if}
              <div class="min-h-0 flex-1 overflow-auto">
                {#if step}
                  <div
                    class="prose prose-sm max-w-none p-3 dark:prose-invert prose-pre:text-xs"
                    data-testid={TID.markdownStepDetail}>
                    <h3>{step.title}</h3>
                    <!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitized by DOMPurify in renderMarkdown -->
                    {@html renderMarkdown(step.body)}
                  </div>
                {:else if zoomIndex === -1}
                  <p class="p-3 opacity-60" data-testid={TID.markdownStepDetail}>
                    {stepRefs.length > 0
                      ? 'Select a step above or click a highlighted step in the diagram.'
                      : 'This diagram has no step details yet.'}
                  </p>
                {/if}
                {#if zoomIndex !== -1}
                  <button
                    type="button"
                    class="mx-3 my-3 text-amber-500 hover:underline"
                    onclick={() => selectBlock(zoomIndex)}>
                    ▶ Zoom in: {markdownFile.blocks[zoomIndex].sid}
                  </button>
                {/if}
              </div>
            {/if}
          </div>
        </Resizable.Pane>
      </Resizable.PaneGroup>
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
