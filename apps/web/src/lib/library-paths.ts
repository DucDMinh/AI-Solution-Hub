// Nơi duy nhất ghi đường dẫn hai màn danh sách (CR-068). Redirect link cũ nằm ở next.config.ts.
export const HOME_PATH = '/';
export const LIBRARY_PATH = '/solutions';
export type ListPath = typeof HOME_PATH | typeof LIBRARY_PATH;

/** Biến thể do page.tsx truyền xuống: không suy từ pathname, vì `/solutions/[id]` có thể phủ lên Home. */
export type LibraryVariant = 'home' | 'library';

export const LIST_PATH: Record<LibraryVariant, ListPath> = { home: HOME_PATH, library: LIBRARY_PATH };

export const isListPath = (pathname: string): boolean => pathname === HOME_PATH || pathname === LIBRARY_PATH;

export const isDetailPath = (pathname: string): boolean => pathname.startsWith(`${LIBRARY_PATH}/`);
