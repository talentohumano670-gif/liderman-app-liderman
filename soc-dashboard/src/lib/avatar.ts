/**
 * Local replacement for the prototype's ui-avatars.com URLs: an initials avatar as an SVG data URL,
 * so no personal names are sent to a third-party service.
 */
export function avatarUrl(name: string, color = '6A5AE0'): string {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('');
  const bg = color.startsWith('#') ? color : `#${color}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="${bg}"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="Segoe UI,Roboto,sans-serif" font-size="52" font-weight="600" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('');
