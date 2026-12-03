/*
 * Stash's own icon set: 24 px grid, 1.75 stroke, square caps and mitered
 * corners, so it does not read as the usual rounded-stroke library. Fill is
 * used only where there is state (the important star). Drawn for this app.
 */

export type Shape =
  | { tag: 'path'; d: string }
  | { tag: 'circle'; cx: number; cy: number; r: number }
  | { tag: 'rect'; x: number; y: number; width: number; height: number; rx?: number };

const path = (d: string): Shape => ({ tag: 'path', d });
const circle = (cx: number, cy: number, r: number): Shape => ({ tag: 'circle', cx, cy, r });
const rect = (x: number, y: number, width: number, height: number, rx?: number): Shape => ({
  tag: 'rect',
  x,
  y,
  width,
  height,
  rx,
});

const visibility = [
  path('M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z'),
  circle(12, 12, 2.8),
];
const sliders = [path('M4 7h9M19 7h1M4 17h1M11 17h9'), circle(16, 7, 2.2), circle(8, 17, 2.2)];

const set = {
  // Navigation.
  inbox: [path('M3 13l3-8h12l3 8v6H3z'), path('M3 13h5l1 2h6l1-2h5')],
  shelf: [
    path('M5 5h4v13H5zM11 8h4v10h-4z'),
    path('M17 4.5l3.2.9-2.8 12.6-3.2-.9z'),
    path('M3 20.5h18'),
  ],
  all: [path('M4 6h16M4 12h16M4 18h10')],
  search: [circle(11, 11, 6), path('M15.5 15.5L20.5 20.5')],
  // State.
  star: [path('M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17l-5.3 3 1.1-6L3.4 9.8l6-.8z')],
  check: [path('M5 12.5l4.5 4.5L19 7.5')],
  circle: [circle(12, 12, 9)],
  check_circle: [circle(12, 12, 9), path('M7.8 12.4l3 3 5.4-6')],
  // Kinds of saved item.
  reel: [rect(6, 3, 12, 18, 2), path('M10.5 9.2v5.6l4.2-2.8z')],
  video: [rect(3, 6, 18, 12, 2), path('M10.2 9.4v5.2l4.4-2.6z')],
  post: [path('M4 5h16v11H9.5L4 20z'), path('M8 9.5h8M8 12.5h5')],
  article: [path('M6 3h9l4 4v14H6z'), path('M14.5 3v4.5H19M9 12.5h7M9 16.5h7')],
  external: [path('M14 4h6v6M20 4l-9 9M18 14v6H4V6h6')],
  cloud_off: [
    path('M7 18h10a4 4 0 0 0 .8-7.9A6 6 0 0 0 6.5 9 4.5 4.5 0 0 0 7 18z'),
    path('M4 4l16 16'),
  ],
  unlink: [
    path(
      'M10 14a4 4 0 0 1 0-5.6l2-2a4 4 0 0 1 5.6 5.6M14 10a4 4 0 0 1 0 5.6l-2 2a4 4 0 0 1-5.6-5.6',
    ),
    path('M4 20l2.5-2.5M20 4l-2.5 2.5'),
  ],
  // Actions.
  chevron_right: [path('M9 5l7 7-7 7')],
  chevron_left: [path('M15 5l-7 7 7 7')],
  chevron_down: [path('M6 9l6 6 6-6')],
  up: [path('M6 14l6-6 6 6')],
  down: [path('M6 10l6 6 6-6')],
  plus: [path('M12 5v14M5 12h14')],
  close: [path('M6 6l12 12M18 6L6 18')],
  sliders,
  trash: [path('M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13')],
  pencil: [path('M4 20l1-5L16 4l4 4L9 19z'), path('M14 6l4 4')],
  drag: [path('M5 8h14M5 12h14M5 16h14')],
  more: [circle(12, 5, 1.4), circle(12, 12, 1.4), circle(12, 19, 1.4)],
  card: [path('M5 4h14v16H5z'), path('M5 13h14M8.5 16.5h7')],
  grid: [path('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z')],
  // Account and utility icons the current screens still use.
  image: [rect(4, 5, 16, 14), circle(15, 9.5, 1.5), path('M4 16l5-5 4 4 3-3 4 4')],
  label: [path('M3 5h11l7 7-7 7H3z')],
  sell: [path('M4 4h8l8 8-8 8-8-8z'), circle(8.5, 8.5, 1.3)],
  lock: [rect(5, 11, 14, 9), path('M8 11V8a4 4 0 0 1 8 0v3')],
  logout: [path('M10 4H4v16h6M14 8l4 4-4 4M18 12H9')],
  schedule: [circle(12, 12, 9), path('M12 7v5l3.5 2')],
  visibility,
  visibility_off: [...visibility, path('M4 4l16 16')],
  download: [path('M12 4v11M7 11l5 5 5-5M5 20h14')],
  content_copy: [rect(8, 8, 12, 12), path('M16 8V4H4v12h4')],
  comments_disabled: [path('M4 5h16v11H9.5L4 20z'), path('M4 4l16 16')],
} satisfies Record<string, Shape[]>;

/*
 * Names the screens used before the new set. They point at the equivalent
 * drawing and go away once the screens use the new names.
 */
const aliases = {
  add: set.plus,
  arrow_back: set.chevron_left,
  delete: set.trash,
  edit: set.pencil,
  keyboard_arrow_down: set.chevron_down,
  keyboard_arrow_up: set.up,
  link_off: set.unlink,
  open_in_new: set.external,
  drag_indicator: set.drag,
  settings: set.sliders,
} satisfies Record<string, Shape[]>;

export const icons: Record<keyof typeof set | keyof typeof aliases, Shape[]> = {
  ...set,
  ...aliases,
};

export type IconName = keyof typeof icons;
