<script lang="ts">
  import DiagramContextMenu from '#lib/components/DiagramContextMenu.svelte';
  import ExportToolbar from '#lib/components/ExportToolbar.svelte';
  import MarkdownFilePanel from '#lib/components/MarkdownFilePanel.svelte';
  import Navbar from '#lib/components/Navbar.svelte';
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
  import { blockIndexBySid, stepKey } from '#lib/util/reviewDoc.js';
  import { bindStepLinks } from '#lib/util/stepLinks.js';
  import { applyMigrations } from '#lib/util/migrations.svelte.js';
  import { notify } from '#lib/util/notify.js';
  import { PanZoomState } from '#lib/util/panZoom.js';
  import { validatedState, verifyState } from '#lib/util/state.svelte.js';
  import { onMount } from 'svelte';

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

  const onRender = (svg: SVGSVGElement) => {
    const sid = markdownFile.selectedBlock?.sid;
    if (!sid || markdownFile.selectedBlock?.sidInherited) {
      return;
    }
    bindStepLinks(
      svg,
      (step) =>
        stepKey(sid, step) in markdownFile.steps ||
        blockIndexBySid(markdownFile.blocks, `${sid}.${step}`) !== -1,
      (step) => selectStep(stepKey(sid, step))
    );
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
  {#snippet mobileToggle()}
    <div class="flex items-center gap-2">
      File <Switch id="viewMode" class="data-[state=checked]:bg-accent" bind:checked={isViewMode} /> View
    </div>
  {/snippet}

  <Navbar hidePromotion mobileToggle={isMobile ? mobileToggle : undefined} />

  <div class="relative flex flex-1 flex-col overflow-hidden" bind:clientWidth={width}>
    <div
      class={[
        'size-full',
        isMobile && ['w-[200%] duration-300', isViewMode && '-translate-x-1/2']
      ]}>
      <Resizable.PaneGroup
        direction="horizontal"
        autoSaveId="markdownViewer"
        class="gap-4 p-2 pt-0 sm:gap-0 sm:p-6 sm:pt-0">
        <Resizable.Pane bind:this={filePane} defaultSize={30} minSize={15}>
          <div class="flex h-full flex-col gap-4 sm:gap-6">
            <MarkdownFilePanel />
          </div>
        </Resizable.Pane>
        <Resizable.Handle class="mr-1 hidden opacity-0 sm:block" />
        <Resizable.Pane minSize={15} class="relative flex h-full flex-1 flex-col overflow-hidden">
          <DiagramContextMenu {panZoomState}>
            <View
              {panZoomState}
              shouldShowGrid={validatedState.current.grid}
              updatePanZoomState={false}
              {onRender} />
          </DiagramContextMenu>
          <div class="absolute top-0 right-0 flex gap-2">
            {#if markdownFile.selectedBlock}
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
