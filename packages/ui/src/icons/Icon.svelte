<script lang="ts">
  import { icons, type IconName } from './icons';

  interface Props {
    name: IconName;
    /** Filled variant: marks a state, like the important star. */
    filled?: boolean;
    size?: number;
    /** Accessible name. Without it the icon is decorative and hidden. */
    label?: string;
  }

  let { name, filled = false, size = 24, label }: Props = $props();
</script>

<svg
  class="icon"
  class:filled
  width={size}
  height={size}
  viewBox="0 0 24 24"
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}
  focusable="false"
>
  {#each icons[name] as shape, index (index)}
    {#if shape.tag === 'path'}
      <path d={shape.d} />
    {:else if shape.tag === 'circle'}
      <circle cx={shape.cx} cy={shape.cy} r={shape.r} />
    {:else}
      <rect x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={shape.rx} />
    {/if}
  {/each}
</svg>

<style>
  .icon {
    display: block;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.75;
    stroke-linecap: butt;
    stroke-linejoin: miter;
  }
  .filled {
    fill: currentColor;
  }
</style>
