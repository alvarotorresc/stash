import { KIND_LABELS } from '@stash/ui';
import type { Category, ItemDetail } from '../service';

/** Example data for the mock: invented texts, as in the design proposal. */

const HOUR = 3_600_000;

export const SEED_ACCOUNT = { email: 'maria@ejemplo.com', password: 'calabaza-asada-2026' };

const category = (
  id: string,
  name: string,
  order: number,
  parentId: string | null = null,
): Category => ({ id, name, parentId, view: 'list', order });

export const SEED_CATEGORIES: Category[] = [
  category('cat-trabajo', 'Trabajo', 0),
  category('cat-casa', 'Casa', 1),
  category('cat-recetas', 'Recetas', 2),
  category('cat-madrid', 'Madrid', 3),
  category('cat-viajes', 'Viajes', 4),
  category('sub-postres', 'Postres', 0, 'cat-recetas'),
  category('sub-pasta', 'Pasta', 1, 'cat-recetas'),
];

type Seed = Pick<ItemDetail, 'id' | 'url' | 'title' | 'source' | 'origin' | 'type'> &
  Partial<ItemDetail>;

function item(now: number, seed: Seed, hoursAgo: number): ItemDetail {
  return {
    customTitle: null,
    description: '',
    summary: '',
    starred: false,
    categoryId: null,
    note: '',
    read: false,
    readAt: null,
    queued: false,
    status: 'ready',
    thumbnail: { tone: 1 },
    ...seed,
    typeLabel: KIND_LABELS[seed.type],
    savedAt: now - hoursAgo * HOUR,
  };
}

export function seedItems(now: number): ItemDetail[] {
  const make = (seed: Seed, hoursAgo: number) => item(now, seed, hoursAgo);
  return [
    make(
      {
        id: 'item-via-verde',
        url: 'https://rutasenbici.net/via-verde-del-aceite-jaen-alcaudete',
        title: 'Vía Verde del Aceite: tramo de Jaén a Alcaudete en bici',
        source: 'web',
        origin: 'rutasenbici.net',
        type: 'article',
        description: '55 kilómetros casi llanos entre olivares, con túneles y viaductos de hierro.',
        summary:
          'El tramo entre Jaén y Alcaudete sigue el antiguo trazado del tren del aceite: 55 kilómetros casi llanos entre olivares, con túneles iluminados y viaductos de hierro.\n\nConviene salir temprano en verano.',
        thumbnail: { tone: 2 },
      },
      2,
    ),
    make(
      {
        id: 'item-flan',
        url: 'https://www.instagram.com/reel/DFlanHuevo1/',
        title: 'Flan de huevo en cinco minutos, sin horno',
        source: 'instagram',
        origin: '@lacocinadeinma',
        type: 'reel',
        description:
          'Flan de huevo en cinco minutos, sin horno Cuatro huevos, leche y caramelo en el microondas. Reposa dos horas.',
        summary:
          'Flan de huevo en cinco minutos, sin horno\n\nIngredientes:\n- 4 huevos\n- 400 ml de leche\n- caramelo líquido\n\nMicroondas a media potencia y dos horas en la nevera.',
        thumbnail: { tone: 4 },
      },
      3,
    ),
    make(
      {
        id: 'item-despensa',
        url: 'https://lacocinaordenada.es/organizar-la-despensa',
        title: 'Cómo organizar la despensa para no tirar comida',
        source: 'web',
        origin: 'lacocinaordenada.es',
        type: 'article',
        starred: true,
        categoryId: 'cat-casa',
        description: 'Lo que caduca antes va delante; agrupa por uso y no por tipo.',
        summary:
          'Lo primero es sacar todo y mirar fechas. Lo que caduca antes va delante y a la altura de los ojos.\n\nDespués, agrupa por uso y no por tipo.',
      },
      20,
    ),
    make(
      {
        id: 'item-abono',
        url: 'https://www.reddit.com/r/askspain/comments/1g7abcd/compensa_el_abono_anual',
        title: '¿Compensa el abono transporte anual si teletrabajo dos días?',
        source: 'reddit',
        origin: 'r/askspain',
        type: 'post',
        starred: true,
        categoryId: 'cat-madrid',
        description: 'Voy a la oficina tres días por semana y en agosto casi nada.',
        summary:
          'Voy a la oficina tres días por semana y en agosto casi nada.\n\n¿Alguien ha hecho la cuenta?',
        thumbnail: { tone: 3 },
      },
      30,
    ),
    make(
      {
        id: 'item-vscode',
        url: 'https://x.com/martagil_dev/status/1846000000000000000',
        title: 'Los atajos de VS Code que más uso al revisar código',
        source: 'x',
        origin: '@martagil_dev',
        type: 'post',
        categoryId: 'cat-trabajo',
        description: 'Alt+clic para varios cursores, Ctrl+P para saltar a un archivo.',
        summary:
          'Alt+clic para varios cursores, Ctrl+P para saltar a un archivo y F8 al siguiente error.',
        thumbnail: { tone: 3 },
      },
      26,
    ),
    make(
      {
        id: 'item-calabaza',
        url: 'https://www.instagram.com/p/DAbCdEfGhIj/',
        title: 'Crema de calabaza asada con comino y yogur',
        source: 'instagram',
        origin: '@verduradetemporada',
        type: 'reel',
        categoryId: 'cat-recetas',
        description: 'Receta para cuatro personas.',
        summary: 'Crema de calabaza asada con comino y yogur.\n\nReceta para cuatro personas.',
        thumbnail: { tone: 4 },
      },
      4,
    ),
    make(
      {
        id: 'item-tarta',
        url: 'https://www.instagram.com/reel/DTartaQueso1/',
        title: 'Tarta de queso al horno sin base',
        source: 'instagram',
        origin: '@lacocinadeinma',
        type: 'reel',
        categoryId: 'sub-postres',
        starred: true,
        description: 'Cuatro ingredientes, horno a 200 grados y 25 minutos.',
        summary:
          'Tarta de queso al horno sin base\n\n- 4 ingredientes\n- horno a 200 grados\n- 25 minutos',
        thumbnail: { tone: 2 },
      },
      12,
    ),
    make(
      {
        id: 'item-carbonara',
        url: 'https://www.instagram.com/reel/DCarbonara01/',
        title: 'Carbonara sin nata en diez minutos',
        source: 'instagram',
        origin: '@pastaenlacasa',
        type: 'reel',
        categoryId: 'sub-pasta',
        read: true,
        readAt: now - 5 * HOUR,
        description: 'Huevo, queso y panceta; nada de nata.',
        thumbnail: { tone: 1 },
      },
      60,
    ),
    make(
      {
        id: 'item-madrid-2027',
        url: 'https://www.reddit.com/r/Madrid/comments/1g9efgh/cambios_en_el_transporte_2027',
        title: 'Cambios en el transporte de Madrid para 2027',
        source: 'reddit',
        origin: 'r/Madrid',
        type: 'post',
        categoryId: 'cat-madrid',
        description: 'El abono joven se mantiene y el anual pasa a poder pausarse un mes al año.',
        thumbnail: { tone: 3 },
      },
      50,
    ),
    make(
      {
        id: 'item-pan',
        url: 'https://lacocinaordenada.es/pan-de-masa-madre-sin-amasar',
        title: 'Pan de masa madre sin amasar, paso a paso',
        source: 'web',
        origin: 'lacocinaordenada.es',
        type: 'article',
        categoryId: 'cat-recetas',
        read: true,
        readAt: now - 150 * HOUR,
        description: 'Mezcla, espera doce horas, pliega dos veces y al horno en olla.',
        thumbnail: { tone: 4 },
      },
      200,
    ),
    make(
      {
        id: 'item-cola',
        url: 'https://www.reddit.com/r/Madrid/comments/1h2kmnop/mercadillos_de_navidad',
        title: 'reddit.com/r/Madrid/comments/1h2kmnop/mercadillos_de_navidad',
        source: 'reddit',
        origin: 'r/Madrid',
        type: 'post',
        queued: true,
        status: 'queued',
        thumbnail: { tone: 2 },
      },
      0.5,
    ),
  ];
}
