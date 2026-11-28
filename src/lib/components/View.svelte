<script lang="ts">
  import type { State, ValidatedState } from '#lib/types.js';
  import { recordRenderTime, shouldRefreshView } from '#lib/util/autoSync.js';
  import { PanZoomState, type NormalizedViewport } from '#lib/util/panZoom.js';
  import { renderAndPlaceDiagram } from '#lib/util/renderView.js';
  import { updateCodeStore, validatedState } from '#lib/util/state.svelte.js';
  import { saveStatistics } from '#lib/util/stats.js';
  import FontAwesome, { mayContainFontAwesome } from '#lib/components/FontAwesome.svelte';
  import uniqueID from 'lodash-es/uniqueId';
  import type { MermaidConfig } from 'mermaid';
  import { mode } from 'mode-watcher';
  import { onMount } from 'svelte';

  let {
    expectedCode,
    isLivePreview = false,
    normalizedViewport,
    onRender,
    panZoomState = new PanZoomState(),
    shouldShowGrid = true,
    updatePanZoomState = true
  }: {
    /** Latest diagram code requested by the host, used to show loading before parse finishes. */
    expectedCode?: string;
    isLivePreview?: boolean;
    normalizedViewport?: NormalizedViewport;
    /** Called with each newly rendered diagram. */
    onRender?: (svg: SVGSVGElement) => void;
    panZoomState?: PanZoomState;
    shouldShowGrid?: boolean;
    updatePanZoomState?: boolean;
  } = $props();
  let code = '';
  let config = '';
  let container: HTMLDivElement | undefined = $state();
  let rough: boolean;
  let view: HTMLDivElement | undefined = $state();
  let error = $state(false);
  let isRendering = $state(false);
  let renderedCode = $state('');
  let panZoom = true;
  let manualUpdate = true;
  let waitForFontAwesomeToLoad: FontAwesome['waitForFontAwesomeToLoad'] | undefined = $state();
  const isLoading = $derived(
    isRendering || (Boolean(expectedCode?.trim()) && !error && expectedCode !== renderedCode)
  );

  // Set up panZoom state observer to update the store when pan/zoom changes
  const setupPanZoomObserver = () => {
    panZoomState.onPanZoomChange = updatePanZoomState
      ? (pan, zoom) => {
          updateCodeStore({ pan, zoom });
        }
      : undefined;
  };

  const handlePanZoom = (
    state: State,
    graphDiv: SVGSVGElement,
    liveViewport: NormalizedViewport | undefined,
    livePreview: boolean
  ) => {
    try {
      panZoomState.updateElement(graphDiv, livePreview ? {} : state);
      if (livePreview && liveViewport) {
        panZoomState.restoreNormalizedViewport(liveViewport);
      }
    } catch (error) {
      console.error('PanZoom error:', error);
    }
  };

  const handleStateChange = async (
    state: ValidatedState,
    liveViewport: NormalizedViewport | undefined,
    livePreview: boolean
  ) => {
    const startTime = Date.now();
    if (!state.code.trim()) {
      // No block is selected (no file opened yet, or the file has none).
      // eslint-disable-next-line svelte/no-dom-manipulating -- the container only ever holds the rendered diagram, which Svelte does not manage
      container?.replaceChildren();
      code = '';
      renderedCode = '';
      error = false;
      return;
    }
    if (state.error !== undefined) {
      error = true;
      return;
    }
    error = false;
    let diagramType: string | undefined;
    try {
      if (container) {
        manualUpdate = true;
        // Do not render if there is no change in Code/Config/PanZoom
        if (
          code === state.code &&
          config === state.mermaid &&
          rough === state.rough &&
          panZoom === state.panZoom
        ) {
          renderedCode = code;
          if (livePreview && liveViewport) {
            panZoomState.restoreNormalizedViewport(liveViewport);
          }
          return;
        }

        if (!shouldRefreshView()) {
          return;
        }

        code = state.code;
        config = state.mermaid;
        rough = state.rough;
        panZoom = state.panZoom ?? true;
        isRendering = true;

        if (mayContainFontAwesome(code)) {
          await waitForFontAwesomeToLoad?.();
        }

        const scroll = view?.parentElement?.scrollTop;
        const { diagramType: detectedDiagramType, graphDiv } = await renderAndPlaceDiagram({
          code,
          config: JSON.parse(state.mermaid) as MermaidConfig,
          container,
          rough: state.rough,
          viewId: uniqueID('graph-')
        });
        diagramType = detectedDiagramType;
        if (graphDiv) {
          onRender?.(graphDiv);
        }
        if (graphDiv && state.panZoom) {
          handlePanZoom(state, graphDiv, liveViewport, livePreview);
        }
        if (view?.parentElement && scroll) {
          view.parentElement.scrollTop = scroll;
        }
        renderedCode = code;
        error = false;
      } else if (manualUpdate) {
        manualUpdate = false;
      }
    } catch (error_) {
      console.error('view fail', error_);
      error = true;
    } finally {
      isRendering = false;
    }
    const renderTime = Date.now() - startTime;
    saveStatistics({ code, diagramType, isRough: state.rough, renderTime });
    recordRenderTime(renderTime, () => {
      updateCodeStore({ updateDiagram: true });
    });
  };

  onMount(() => {
    setupPanZoomObserver();
    return () => {
      panZoomState.onPanZoomChange = undefined;
    };
  });

  // Queue state changes to avoid race condition
  let pendingStateChange = Promise.resolve();
  $effect(() => {
    const state = validatedState.current;
    const liveViewport = normalizedViewport;
    const livePreview = isLivePreview;
    pendingStateChange = pendingStateChange.then(() =>
      handleStateChange(state, liveViewport, livePreview).catch(() => undefined)
    );
  });
</script>

<FontAwesome bind:waitForFontAwesomeToLoad />

<div
  id="view"
  bind:this={view}
  class={['relative h-full w-full', shouldShowGrid && `grid-bg-${mode.current}`]}>
  <div
    id="container"
    bind:this={container}
    class={[
      'h-full overflow-auto transition-opacity duration-150',
      (error || isLoading) && 'opacity-40'
    ]}>
  </div>
  {#if isLoading}
    <div
      class="pointer-events-none absolute inset-0 flex items-center justify-center"
      role="status"
      aria-live="polite">
      <div
        class="flex items-center gap-2.5 rounded-full border border-border/80 bg-background/90 px-4 py-2 text-xs font-medium text-foreground shadow-lg backdrop-blur-sm">
        <span
          class="size-3.5 animate-spin rounded-full border-2 border-amber-400 border-t-transparent">
        </span>
        <span>Rendering diagram…</span>
      </div>
    </div>
  {/if}
</div>

<style>
  .grid-bg-light {
    background-size: 30px 30px;
    background-image: radial-gradient(circle, #e4e4e48c 2px, #0000 2px);
  }

  .grid-bg-dark {
    background-size: 30px 30px;
    background-image: radial-gradient(circle, #46464646 2px, #0000 2px);
  }
</style>
