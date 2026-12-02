/** Design tokens taken from the prototype palette. */
export const C = {
  bg: '#0B0F1A',
  card: '#1D2A44',
  border: '#3C2C85',
  primary: '#6A5AE0',
  soft: '#B9B0FF',
  text: '#F3F0FF',
  muted: '#6b7690',
  dim: '#5f6b8a',
  success: '#16c98d',
  warning: '#f6b93b',
  danger: '#f1556c',
  hover: '#1a2338',
  chip: '#161d30',
  login: '#1B1440',
  loginInput: '#2A2166',
} as const;

/** Translucent tint used for badges: `#RRGGBB` + `26` alpha (~15%). */
export const tint = (hex: string) => `${hex}26`;
