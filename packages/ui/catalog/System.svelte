<script lang="ts">
  import {
    BottomBar,
    BottomSheet,
    Button,
    ChipRow,
    DestinationButton,
    DetailBlock,
    FilterChip,
    Icon,
    SavedCard,
    Shelf,
    SHELF_TABS,
    UndoToast,
    icons,
    type IconName,
    type ShelfTab,
    type UndoToastData,
  } from '../src/index';

  // Review page only. Every text, number and picture here is sample content.
  const noop = () => {};
  const picture = (color: string) =>
    `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${color}"/></svg>`,
    )}`;
  const colors = ['#d9a878', '#a9c28a', '#e3b0a8', '#e8cf85', '#9fc3c8', '#c79c86'];
  const covers = colors.map(picture);

  const tokens = [
    ['bg', 'Fondo'],
    ['surface', 'Superficie'],
    ['shelf', 'Estante'],
    ['board', 'Tabla'],
    ['line', 'Línea'],
    ['ink', 'Texto'],
    ['muted', 'Texto 2'],
    ['accent', 'Acento'],
    ['unseen', 'Sin ver'],
    ['important', 'Importante'],
    ['danger', 'Peligro'],
    ['mark', 'Marca'],
  ];

  // Seen toggles in the showcase work like the app would drive them.
  let seen = $state<Record<string, boolean>>({ list: false, read: true, grid: false });
  let tab = $state<ShelfTab>('inbox');
  let filters = $state({ unseen: true, star: false, kind: false });
  let sub = $state('all');
  let sheetOpen = $state(false);
  let toast = $state<UndoToastData | null>(null);
  let toastSeq = 0;
  const showToast = () => (toast = { id: ++toastSeq, message: 'Colocada en Recetas, Postres' });

  const subs = [
    { id: 'postres', name: 'Postres', count: 10, unseen: 4 },
    { id: 'cenas', name: 'Cenas', count: 8, unseen: 3 },
    { id: 'pasta', name: 'Pasta', count: 6, unseen: 0 },
  ];
  const bar = $derived(SHELF_TABS.map((t) => (t.id === 'inbox' ? { ...t, count: 4 } : t)));
</script>

<section aria-labelledby="s-d2">
  <h2 class="sec" id="s-d2">Sistema visual</h2>

  <h3>Color</h3>
  <ul class="swatches">
    {#each tokens as [token, name] (token)}
      <li>
        <span class="chip" style:background="var(--{token})"></span>
        {name}
        <code>--{token}</code>
      </li>
    {/each}
  </ul>

  <h3>Tipografía</h3>
  <div class="stack">
    <p class="serif" style:font-size="28px">Categorías</p>
    <p class="serif" style:font-size="23px">Desarrollo</p>
    <p style:font-weight="700" style:font-size="16px">Brownie de frijoles negros</p>
    <p style:font-weight="500" style:font-size="16px" style:color="var(--muted)">
      Natillas caseras de vainilla
    </p>
    <p style:font-size="14px" style:color="var(--muted)">
      Cuatro ingredientes y horno a 200 grados.
    </p>
  </div>

  <h3>Iconos</h3>
  <ul class="icons">
    {#each Object.keys(icons) as IconName[] as name (name)}
      <li><Icon {name} />{name}</li>
    {/each}
  </ul>

  <h3>Tarjeta de guardado, en lista</h3>
  <ul class="cards">
    <SavedCard
      kind="reel"
      title="Flan de huevo en cinco minutos, sin horno"
      description="Cuatro huevos, leche y caramelo en el microondas. Reposa dos horas."
      source="Instagram, @lacocinadeinma"
      date="hace 2 h"
      image={covers[3]}
      seen={seen.list}
      onopen={noop}
      onopenoriginal={noop}
      ontoggleseen={(value) => (seen.list = value)}
    />
    <SavedCard
      kind="reel"
      title="Natillas caseras de vainilla, como las de antes"
      description="Sin gelatina ni maicena de más: yemas, leche entera y fuego muy bajo."
      source="Instagram, @abuelaencasa_"
      date="hace 6 d"
      image={covers[5]}
      seen={seen.read}
      onopen={noop}
      onopenoriginal={noop}
      ontoggleseen={(value) => (seen.read = value)}
    />
    <SavedCard
      kind="reel"
      title="Tarta de queso al horno sin base"
      description="Cuatro ingredientes, horno a 200 grados y 25 minutos."
      source="Instagram, @lacocinadeinma"
      date="hace 3 d"
      image={covers[0]}
      important
      onopen={noop}
      onopenoriginal={noop}
      ontoggleseen={noop}
    />
    <SavedCard
      kind="article"
      title="Runas en Svelte 5: migrar un proyecto sin romper nada"
      description="Orden de cambios para pasar de stores a $state y $derived."
      source="svelte-notas.dev"
      date="hace 5 h"
      initial="S"
      onopen={noop}
      onopenoriginal={noop}
      ontoggleseen={noop}
    />
    <SavedCard
      kind="link"
      status="unreadable"
      title="instagram.com/reel/C8w1RtYb3Zd"
      description="No se pudo leer el enlace. Puedes ponerle un título tú."
      source="Instagram"
      date="hace 3 h"
      onopen={noop}
      ontoggleseen={noop}
      onretry={noop}
    />
    <SavedCard
      kind="link"
      status="queued"
      title="instagram.com/reel/C9xk2LmQp7a"
      description="Sin conexión. Se subirá y se leerá al volver."
      source="Pendiente de subir"
      date="hace 1 min"
      onopen={noop}
      ontoggleseen={noop}
    />
    <SavedCard
      kind="reel"
      title="Ruta de tres días por la Ribeira Sacra en coche"
      description="Miradores, un catamarán por el Sil y dónde comer sin reserva."
      source="Instagram, @viajeslentos_"
      date="hace 2 d"
      image={covers[4]}
      onopen={noop}
      onopenoriginal={noop}
      ontoggleseen={noop}
    >
      {#snippet footer()}
        <Button variant="secondary" icon="shelf" onclick={noop}>Colocar</Button>
      {/snippet}
    </SavedCard>
  </ul>

  <h3>Tarjeta de guardado, en rejilla</h3>
  <ul class="grid">
    <SavedCard
      variant="grid"
      kind="reel"
      title="Brownie de frijoles negros sin harina"
      source="@dulcedehoy_"
      image={covers[2]}
      seen={seen.grid}
      onopen={noop}
      onopenoriginal={noop}
      ontoggleseen={(value) => (seen.grid = value)}
    />
    <SavedCard
      variant="grid"
      kind="reel"
      title="Natillas caseras de vainilla, como las de antes"
      source="@abuelaencasa_"
      image={covers[5]}
      seen
      onopen={noop}
      onopenoriginal={noop}
      ontoggleseen={noop}
    />
    <SavedCard
      variant="grid"
      kind="reel"
      title="Tarta de queso al horno sin base"
      source="@lacocinadeinma"
      image={covers[0]}
      important
      onopen={noop}
      onopenoriginal={noop}
      ontoggleseen={noop}
    />
    <SavedCard
      variant="grid"
      kind="article"
      title="Masa madre para principiantes: calendario de siete días"
      source="cuadernodecocina.es"
      initial="C"
      onopen={noop}
      onopenoriginal={noop}
      ontoggleseen={noop}
    />
    <SavedCard
      variant="grid"
      kind="link"
      status="unreadable"
      title="instagram.com/reel/C8w1RtYb3Zd"
      source="No se pudo leer."
      onopen={noop}
      ontoggleseen={noop}
      onretry={noop}
    />
    <SavedCard
      variant="grid"
      kind="link"
      status="queued"
      title="instagram.com/reel/C9xk2LmQp7a"
      source="Pendiente de subir"
      onopen={noop}
      ontoggleseen={noop}
    />
  </ul>

  <h3>Estantes</h3>
  <div class="shelves">
    <Shelf
      name="Recetas"
      count={28}
      unseen={11}
      covers={covers.slice(0, 4)}
      subcategories={subs}
      onopen={noop}
      onopensub={noop}
      onopenunseen={noop}
    />
    <Shelf name="Casa" count={5} unseen={1} covers={covers.slice(0, 3)} onopen={noop} />
    <Shelf name="Viajes" count={2} unseen={0} covers={covers.slice(4)} onopen={noop} />
    <Shelf name="Vacía" count={0} unseen={0} onopen={noop} />
  </div>

  <h3>Chips y filtros</h3>
  <div class="band">
    <ChipRow label="Filtros" sticky>
      <FilterChip
        label="No vistos"
        count={11}
        pressed={filters.unseen}
        onclick={() => (filters.unseen = !filters.unseen)}
      />
      <FilterChip
        label="Importantes"
        leading="star"
        pressed={filters.star}
        onclick={() => (filters.star = !filters.star)}
      />
      <FilterChip
        label={filters.kind ? 'Reel' : 'Tipo'}
        trailing="chevron_down"
        pressed={filters.kind}
        aria-haspopup="menu"
        onclick={() => (filters.kind = !filters.kind)}
      />
      <FilterChip label="Sin conexión" disabled />
    </ChipRow>
    <ChipRow label="Subcategorías" layout="wrap">
      <FilterChip label="Todas" count={28} pressed={sub === 'all'} onclick={() => (sub = 'all')} />
      <FilterChip
        label="Postres"
        count={10}
        pressed={sub === 'postres'}
        onclick={() => (sub = 'postres')}
      />
      <FilterChip label="Nueva" leading="plus" dashed onclick={noop} />
    </ChipRow>
  </div>

  <h3>Destinos de colocar</h3>
  <div class="dests">
    <DestinationButton label="Postres" hint="Recetas" onclick={noop} />
    <DestinationButton label="Kotlin" hint="Desarrollo" onclick={noop} />
    <DestinationButton label="Cenas" hint="Recetas" onclick={noop} />
    <DestinationButton label="Otra…" icon="shelf" other onclick={noop} />
  </div>

  <h3>Barra inferior</h3>
  <div class="frame">
    <BottomBar active={tab} tabs={bar} onnavigate={(next) => (tab = next)} />
  </div>

  <h3>Bloques de la ficha</h3>
  <div class="blocks">
    <DetailBlock>
      <p class="serif" style:font-size="26px">Tarta de queso al horno sin base</p>
      <p class="muted">@lacocinadeinma en Instagram, guardado hace 3 días</p>
    </DetailBlock>
    <DetailBlock label="Nota propia">Usar el molde de 20 cm.</DetailBlock>
    <DetailBlock variant="row" label="Recetas › Postres" hint="Cambiar" onclick={noop} />
    <DetailBlock variant="row" label="Visto" hint="Sin ver" />
  </div>

  <h3>Botones</h3>
  <div class="blocks">
    <Button variant="primary" block onclick={noop}>Abrir original</Button>
    <Button variant="secondary" block onclick={noop}>Guardar sin categoría</Button>
    <Button variant="danger-solid" block onclick={noop}>Borrar categoría</Button>
    <Button variant="danger" block onclick={noop}>Quitar de Recetas</Button>
    <Button variant="primary" block disabled>Guardar</Button>
  </div>

  <h3>Hoja y aviso de deshacer</h3>
  <div class="blocks">
    <Button variant="secondary" block onclick={() => (sheetOpen = true)}>Abrir la hoja</Button>
    <Button variant="secondary" block onclick={showToast}>Mostrar el aviso</Button>
  </div>
  <BottomSheet
    open={sheetOpen}
    onclose={() => (sheetOpen = false)}
    label="Colocar en"
    title="Colocar en"
  >
    <div class="dests">
      <DestinationButton label="Postres" hint="Recetas" onclick={() => (sheetOpen = false)} />
      <DestinationButton label="Otra…" icon="shelf" other onclick={() => (sheetOpen = false)} />
    </div>
  </BottomSheet>
  <UndoToast {toast} onundo={() => (toast = null)} onexpire={() => (toast = null)} />
</section>

<style>
  .sec {
    margin: 24px 16px 0;
    padding-top: 16px;
    border-top: 1px solid var(--line);
    font-size: 20px;
  }
  h3 {
    margin: 12px 16px 0;
    font-size: 22px;
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
    margin: 0;
    padding: 0 16px;
    list-style: none;
    font-size: var(--fs-desc);
  }
  .swatches li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .chip {
    width: 18px;
    height: 18px;
    border: 1px solid var(--board);
    border-radius: 4px;
  }
  code {
    color: var(--muted);
    font-family: var(--font-mono);
    font-size: 12px;
  }
  .serif {
    margin: 0;
    font-family: var(--font-serif);
    font-weight: 600;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0 16px;
  }
  .stack p,
  .muted {
    margin: 0;
  }
  .muted {
    color: var(--muted);
    font-size: var(--fs-desc);
  }
  .icons {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: 8px;
    margin: 0;
    padding: 0 16px;
    list-style: none;
  }
  .icons li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 12px 4px;
    border-radius: var(--radius-control);
    background: var(--surface);
    color: var(--muted);
    font-size: 11px;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .icons :global(svg) {
    color: var(--ink);
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: var(--gap-list);
    margin: 0;
    padding: 4px 16px 0;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--gap-grid);
    margin: 0;
    padding: 8px 16px 0;
  }
  .shelves {
    display: flex;
    flex-direction: column;
    gap: var(--gap-shelf);
    padding: 0 16px;
  }
  .band {
    display: flex;
    flex-direction: column;
  }
  .band :global(.wrap) {
    padding: 0 16px;
  }
  .dests {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap-dest);
    padding: 0 16px;
  }
  .blocks {
    display: flex;
    flex-direction: column;
    gap: var(--gap-block);
    padding: 0 16px;
  }
  .frame {
    margin: 0 16px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-block);
  }
</style>
