<script lang="ts">
  /** The end of a batch: three books stand up, the fourth leans, then the text. */
  let skipped = $state(false);
</script>

<!-- A tap anywhere jumps to the final state. -->
<div class="empty" class:go={!skipped} role="presentation" onclick={() => (skipped = true)}>
  <svg
    viewBox="0 0 132 90"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    aria-hidden="true"
  >
    <path d="M14 78h104" stroke-width="4" />
    <path class="b1" d="M26 28h16v50H26z" />
    <path class="b2" d="M48 44h16v34H48z" />
    <path class="b3" d="M70 36h16v42H70z" />
    <path class="lean" d="M94 38h16v40H94z" />
  </svg>
  <div class="txt">
    <h2>Todo colocado</h2>
    <p>Lo que compartas sin categoría aparecerá aquí.</p>
  </div>
</div>

<style>
  .empty {
    padding: 72px 20px 0;
    text-align: center;
  }
  svg {
    display: block;
    width: 132px;
    margin: 0 auto 20px;
    overflow: visible;
    color: var(--muted);
  }
  svg * {
    stroke-linecap: butt;
    stroke-linejoin: miter;
  }
  .lean {
    transform: rotate(-12deg);
    transform-origin: 94px 78px;
  }
  h2 {
    margin: 0 0 6px;
    font: 600 var(--fs-shelf) var(--font-serif);
  }
  p {
    max-width: 30ch;
    margin: 0 auto;
    color: var(--muted);
    font-size: var(--fs-title);
  }
  .go .b1 {
    animation: rise var(--dur-base) var(--ease-out) both;
  }
  .go .b2 {
    animation: rise var(--dur-base) var(--ease-out) var(--stagger) both;
  }
  .go .b3 {
    animation: rise var(--dur-base) var(--ease-out) calc(var(--stagger) * 2) both;
  }
  .go .lean {
    animation: lean calc(var(--dur-moment) * 0.56) var(--ease-out) calc(var(--stagger) * 3) both;
  }
  .go .txt {
    animation: txt var(--dur-base) var(--ease-out) calc(var(--stagger) * 5) both;
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @keyframes lean {
    0% {
      opacity: 0;
      transform: translateY(-14px) rotate(0deg);
    }
    40% {
      opacity: 1;
      transform: translateY(0) rotate(0deg);
      animation-timing-function: var(--ease-pop);
    }
    100% {
      opacity: 1;
      transform: rotate(-12deg);
    }
  }
  @keyframes txt {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .go .b1,
    .go .b2,
    .go .b3,
    .go .lean,
    .go .txt {
      animation: fade var(--dur-moment) linear both;
    }
  }
</style>
