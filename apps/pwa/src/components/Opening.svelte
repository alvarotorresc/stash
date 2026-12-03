<!-- The wait while the drawer opens: the shelf board with a stroke running along it. -->
<div class="opening" role="status">
  <div class="sweep" aria-hidden="true"></div>
  <p>Abriendo tu cajón</p>
</div>

<style>
  /* Only shown if the wait lasts more than 400 ms, so a quick open never flashes it. */
  .opening {
    display: flex;
    flex-direction: column;
    gap: 16px;
    align-items: center;
    padding: 96px 20px 0;
    opacity: 0;
    animation: appear var(--dur-fast) var(--ease-out) 400ms forwards;
  }
  .sweep {
    position: relative;
    width: 132px;
    height: 4px;
    overflow: hidden;
    border-radius: 2px;
    background: var(--shelf);
  }
  .sweep::after {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 35%;
    background: var(--board);
    transform: translateX(-100%);
    animation: sweep 1100ms var(--ease-in-out) infinite;
  }
  p {
    margin: 0;
    color: var(--muted);
    font-size: var(--fs-title);
  }
  @keyframes appear {
    to {
      opacity: 1;
    }
  }
  @keyframes sweep {
    to {
      transform: translateX(300%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .sweep::after {
      width: 100%;
      transform: none;
      animation: none;
      opacity: 0.6;
    }
  }
</style>
