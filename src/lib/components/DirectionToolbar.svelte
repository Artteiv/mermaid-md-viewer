<script lang="ts">
  import FloatingToolbar from '#lib/components/FloatingToolbar.svelte';
  import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
  import { TID } from '#lib/constants.js';
  import { detectDirection, type Direction } from '#lib/util/diagramDirection.js';
  import { markdownFile, setSelectedDirection } from '#lib/util/markdownFile.svelte.js';
  import { notify } from '#lib/util/notify.js';

  const direction = $derived(
    markdownFile.selectedBlock ? detectDirection(markdownFile.selectedBlock.code) : undefined
  );
  let saving = $state(false);
  // The toggle flips itself on click; keep it on the diagram's real direction,
  // so a refused save does not leave it showing a direction the file does not have.
  let shown = $derived(direction ?? '');

  const save = async (value: Direction) => {
    saving = true;
    try {
      const saved = await setSelectedDirection(value);
      notify(
        saved
          ? `Saved ${markdownFile.name} with this diagram ${value}.`
          : 'Changed in the viewer only: a dropped-in file cannot be saved. Open it with Open file or mermaid-md-viewer to save.'
      );
    } catch (error) {
      console.error(error);
      notify(error instanceof Error ? error.message : 'Could not change the direction.');
    } finally {
      saving = false;
    }
  };

  const change = async (value: string) => {
    // Clicking the selected item clears it; that is not a direction to save.
    if (value && value !== direction && !saving) {
      await save(value as Direction);
    }
    shown = direction ?? '';
  };
</script>

<FloatingToolbar>
  <ToggleGroup.Root
    type="single"
    size="sm"
    bind:value={shown}
    disabled={!direction || saving}
    title={direction
      ? 'Change the diagram direction in the markdown file'
      : 'This diagram type has no direction'}
    onValueChange={(value) => change(value)}
    data-testid={TID.diagramDirection}>
    <ToggleGroup.Item value="LR">LR</ToggleGroup.Item>
    <ToggleGroup.Item value="TD">TD</ToggleGroup.Item>
  </ToggleGroup.Root>
</FloatingToolbar>
