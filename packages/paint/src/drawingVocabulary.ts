/** Shared drawing vocabulary, with no renderer imports, for browser and Node configuration. */
export const drawingStyleKinds = ['sketch', 'outline', 'illustration', 'custom'] as const;

export const drawingPlaces = [
  'center',
  'top',
  'bottom',
  'left',
  'right',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
] as const;
