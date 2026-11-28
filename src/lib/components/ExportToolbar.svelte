<script lang="ts">
  import FloatingToolbar from '#lib/components/FloatingToolbar.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { TID } from '#lib/constants.js';
  import { copyPNG, downloadPNG, downloadSVG, isClipboardAvailable } from '#lib/util/export.js';
  import { notify } from '#lib/util/notify.js';
  import { validatedState } from '#lib/util/state.svelte.js';
  import CopyIcon from '~icons/material-symbols/content-copy-outline-rounded';
  import DownloadIcon from '~icons/material-symbols/download';

  const disabled = $derived(
    validatedState.current.error !== undefined || !validatedState.current.code
  );

  const run = (action: () => unknown, success?: string) => async () => {
    try {
      await action();
      if (success) {
        notify(success);
      }
    } catch (error) {
      console.error(error);
      notify('Could not export the diagram.');
    }
  };
</script>

<FloatingToolbar>
  {#if isClipboardAvailable()}
    <Button
      variant="ghost"
      size="sm"
      title="Copy the diagram as a PNG image"
      {disabled}
      onclick={run(copyPNG, 'Diagram copied to clipboard')}>
      <CopyIcon /> Copy
    </Button>
  {/if}
  <Button
    variant="ghost"
    size="sm"
    title="Download PNG"
    data-testid={TID.downloadPNG}
    {disabled}
    onclick={run(downloadPNG)}>
    <DownloadIcon /> PNG
  </Button>
  <Button
    variant="ghost"
    size="sm"
    title="Download SVG"
    data-testid={TID.downloadSVG}
    {disabled}
    onclick={run(downloadSVG)}>
    <DownloadIcon /> SVG
  </Button>
</FloatingToolbar>
