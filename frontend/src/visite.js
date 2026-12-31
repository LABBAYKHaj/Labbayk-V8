// R4 : le registre reste la seule autorité. R3 ne publie pas ce réglage.
export const catalogueClosed = (settings, person) =>
  settings?.['public.browse'] === 0 && !person?.account && !person?.admin;
