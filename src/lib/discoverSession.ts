/* Discover search session: survives opening/saving a result (which unmounts
   Discover when the recipe detail takes over the screen), cleared when the
   user leaves the Discover tab or runs a new search replaces it. */
export type DiscoverSession<R> = {
  q: string;
  focus: string;
  results: R[];
  because: string;
  page: number;
  chefFound: string;
  usePantry: boolean;
  scrollY: number;
};

let current: DiscoverSession<unknown> | null = null;

export function getDiscoverSession<R>(): DiscoverSession<R> | null {
  return current as DiscoverSession<R> | null;
}

export function setDiscoverSession<R>(patch: Partial<DiscoverSession<R>>): void {
  current = {
    q: '', focus: 'Any', results: [], because: '', page: 0,
    chefFound: '', usePantry: false, scrollY: 0,
    ...(current ?? {}), ...patch,
  } as DiscoverSession<unknown>;
}

export function clearDiscoverSession(): void {
  current = null;
}

/* A result already in the recipe box (e.g. just saved from this list)
   stays on the list, marked saved, instead of vanishing. */
export function savedMatchFor<T extends { title: string; sourceUrl?: string; archived?: boolean }>(
  saved: T[], url: string, title: string, norm: (s: string) => string,
): T | undefined {
  return saved.find(r => !r.archived && ((r.sourceUrl && url && r.sourceUrl === url) || (!r.sourceUrl && !url && norm(r.title) === norm(title))));
}
