<script lang="ts">
  import DiagramContextMenu from '#lib/components/DiagramContextMenu.svelte';
  import DirectionToolbar from '#lib/components/DirectionToolbar.svelte';
  import ExportToolbar from '#lib/components/ExportToolbar.svelte';
  import MarkdownFilePanel from '#lib/components/MarkdownFilePanel.svelte';
  import PanZoomToolbar from '#lib/components/PanZoomToolbar.svelte';
  import SyncRoughToolbar from '#lib/components/SyncRoughToolbar.svelte';
  import * as Resizable from '#lib/components/ui/resizable/index.js';
  import { Switch } from '#lib/components/ui/switch/index.js';
  import VersionSecurityToolbar from '#lib/components/VersionSecurityToolbar.svelte';
  import View from '#lib/components/View.svelte';
  import {
    loadMarkdownFile,
    loadServedMarkdownFile,
    markdownFile,
    selectStep
  } from '#lib/util/markdownFile.svelte.js';
  import { blockIndexBySid, resolveApiStepKeys, stepKey } from '#lib/util/reviewDoc.js';
  import {
    bindStepLinks,
    findStepElementInSvg,
    highlightStepInSvg,
    type StepRefKind
  } from '#lib/util/stepLinks.js';
  import { applyMigrations } from '#lib/util/migrations.svelte.js';
  import { notify } from '#lib/util/notify.js';
  import { PanZoomState } from '#lib/util/panZoom.js';
  import { validatedState, verifyState } from '#lib/util/state.svelte.js';
  import { onMount, untrack } from 'svelte';

  const panZoomState = new PanZoomState();

  let width = $state(0);
  let isMobile = $derived(width < 640);
  let isViewMode = $state(false);
  let isDraggingFile = $state(false);

  onMount(() => {
    applyMigrations();
    verifyState();
    loadServedMarkdownFile().catch((error: unknown) => {
      console.error(error);
      notify(error instanceof Error ? error.message : 'Could not read the file.');
    });
  });

  let filePane: Resizable.Pane | undefined;
  $effect(() => {
    if (isMobile) {
      filePane?.resize(50);
    }
  });

  let renderedSvg: SVGSVGElement | undefined = $state.raw();

  $effect(() => {
    const svg = renderedSvg;
    if (!svg) {
      return;
    }
    const block = markdownFile.selectedBlock;
    const steps = markdownFile.steps;
    const blocks = markdownFile.blocks;
    const apiIndex = markdownFile.apiStepIndex;
    const sid = block && !block.sidInherited ? block.sid : undefined;
    const getStepRef = (step: string): { key: string; kind: StepRefKind } => {
      if (!sid) {
        return { key: '', kind: 'none' };
      }
      const key = stepKey(sid, step);
      const hasDetail = key in steps;
      const hasZoom = blockIndexBySid(blocks, `${sid}.${step}`) !== -1;
      if (hasDetail && hasZoom) {
        return { key, kind: 'both' };
      }
      if (hasDetail) {
        return { key, kind: 'data' };
      }
      if (hasZoom) {
        return { key, kind: 'zoom' };
      }
      return { key, kind: 'none' };
    };
    const cleanup = bindStepLinks(svg, {
      getSelectedKey: () => markdownFile.selectedStepKey,
      getStepRef,
      onFocusElement: (element) => panZoomState.focusElement(element),
      onSelectKey: (key) => selectStep(key),
      resolveTextKeys: (text) => resolveApiStepKeys(text, apiIndex)
    });
    untrack(() => highlightStepInSvg(svg, markdownFile.selectedStepKey));
    return cleanup;
  });

  $effect(() => {
    if (!renderedSvg) {
      return;
    }
    highlightStepInSvg(renderedSvg, markdownFile.selectedStepKey);
  });

  const onRender = (svg: SVGSVGElement) => {
    renderedSvg = svg;
  };

  const onFocusStep = (key: string) => {
    if (!renderedSvg) {
      return;
    }
    const element = findStepElementInSvg(renderedSvg, key);
    if (element) {
      panZoomState.focusElement(element);
    }
  };

  const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;

  const onDragOver = (event: DragEvent) => {
    if (hasFiles(event)) {
      event.preventDefault();
      isDraggingFile = true;
    }
  };

  const onDrop = (event: DragEvent) => {
    isDraggingFile = false;
    const file = event.dataTransfer?.files[0];
    if (!file) {
      return;
    }
    event.preventDefault();
    loadMarkdownFile(file).catch((error: unknown) => {
      console.error(error);
      notify('Could not read the dropped file.');
    });
  };
</script>

<div
  class="flex h-full flex-col overflow-hidden"
  role="application"
  ondragover={onDragOver}
  ondragleave={() => (isDraggingFile = false)}
  ondrop={onDrop}>
  {#if isMobile}
    <div class="flex items-center justify-center gap-2 py-2">
      File <Switch id="viewMode" class="data-[state=checked]:bg-accent" bind:checked={isViewMode} /> View
    </div>
  {/if}

  <div class="relative flex flex-1 flex-col overflow-hidden" bind:clientWidth={width}>
    <div
      class={[
        'size-full',
        isMobile && ['w-[200%] duration-300', isViewMode && '-translate-x-1/2']
      ]}>
      <Resizable.PaneGroup
        direction="horizontal"
        autoSaveId="markdownViewer"
        class="gap-4 p-2 sm:gap-0 sm:p-3">
        <Resizable.Pane bind:this={filePane} defaultSize={30} minSize={15}>
          <div class="flex h-full flex-col gap-4 sm:gap-6">
            <MarkdownFilePanel {onFocusStep} />
          </div>
        </Resizable.Pane>
        <Resizable.Handle class="mr-1 hidden opacity-0 sm:block" />
        <Resizable.Pane minSize={15} class="relative flex h-full flex-1 flex-col overflow-hidden">
          <DiagramContextMenu {panZoomState}>
            <View
              expectedCode={markdownFile.selectedBlock?.code}
              {panZoomState}
              shouldShowGrid={validatedState.current.grid}
              updatePanZoomState={false}
              {onRender} />
          </DiagramContextMenu>
          <div class="absolute top-0 right-0 flex gap-2">
            {#if markdownFile.selectedBlock}
              <DirectionToolbar />
              <ExportToolbar />
            {/if}
            <PanZoomToolbar {panZoomState} />
          </div>
          <div class="absolute right-0 bottom-0"><VersionSecurityToolbar /></div>
          <div class="absolute bottom-0 left-0 sm:left-5"><SyncRoughToolbar /></div>
        </Resizable.Pane>
      </Resizable.PaneGroup>
    </div>
    {#if isDraggingFile}
      <div
        class="pointer-events-none absolute inset-2 z-40 flex items-center justify-center rounded-2xl border-4 border-dashed border-accent bg-background/80 text-xl">
        Drop a markdown file to view its diagrams
      </div>
    {/if}
  </div>
</div>
