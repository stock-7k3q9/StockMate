import { AccentKey, ThemeMode } from './types';

export const ACCENTS: Record<AccentKey, { label: string; hsl: [number, number] }> = {
  navy: { label: 'Navy', hsl: [215, 42] },
  green: { label: 'Green', hsl: [152, 46] },
  purple: { label: 'Purple', hsl: [266, 42] },
  amber: { label: 'Amber', hsl: [30, 68] },
  slate: { label: 'Slate', hsl: [212, 16] },
};

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sn = s / 100;
  const ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

function relLum(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const la = relLum(a);
  const lb = relLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Finds an HSL lightness that hits >= 4.8:1 contrast against surfaces and foreground. */
export function fitLightness(
  h: number,
  s: number,
  dark: boolean,
  bgs: [number, number, number][],
  on: [number, number, number]
): number {
  let l = dark ? 52 : 38;
  for (let i = 0; i < 42; i++) {
    const c = hslToRgb(h, s, l);
    if (bgs.every((bg) => contrastRatio(c, bg) >= 4.8) && contrastRatio(c, on) >= 4.8) {
      return l;
    }
    l += dark ? 2 : -2;
    if (l > 88 || l < 10) break;
  }
  return Math.max(10, Math.min(88, l));
}

export function resolveAccentHsl(accent: AccentKey, customAccent?: [number, number]): [number, number] {
  if (customAccent && Number.isFinite(customAccent[0]) && Number.isFinite(customAccent[1])) {
    const h = ((Math.round(customAccent[0]) % 360) + 360) % 360;
    const s = Math.max(0, Math.min(72, Math.round(customAccent[1])));
    return [h, s];
  }
  return ACCENTS[accent].hsl;
}

export function getAccentPreviewColor(hue: number, sat: number, dark: boolean): string {
  const s2 = Math.min(sat + 16, 80);
  const on: [number, number, number] = dark ? [11, 20, 15] : [255, 255, 255];
  const l = fitLightness(hue, s2, dark, [], on);
  return `hsl(${hue} ${s2}% ${l}%)`;
}

export function getSwatchColor(key: AccentKey, dark: boolean): string {
  const [h, s] = ACCENTS[key].hsl;
  return getAccentPreviewColor(h, s, dark);
}

export function isDarkEffective(theme: ThemeMode): boolean {
  if (theme === 'oled' || theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function applyThemeTokens(
  theme: ThemeMode,
  accent: AccentKey,
  customAccent?: [number, number]
): boolean {
  const root = document.documentElement;
  const oled = theme === 'oled';
  const dark = isDarkEffective(theme);
  const [h, sa] = resolveAccentHsl(accent, customAccent);

  const palette: Record<string, [number, number]> = oled
    ? {
        bg: [0, 0],
        card: [sa * 0.25, 5],
        field: [sa * 0.25, 2],
        line: [sa * 0.35, 16],
        fline: [sa * 0.4, 42],
        sec: [sa * 0.35, 11],
        ink: [sa * 0.2, 94],
        muted: [sa * 0.22, 68],
      }
    : dark
    ? {
        bg: [sa * 0.55, 8],
        card: [sa * 0.5, 13],
        field: [sa * 0.55, 9],
        line: [sa * 0.45, 24],
        fline: [sa * 0.48, 48],
        sec: [sa * 0.5, 19],
        ink: [sa * 0.25, 94],
        muted: [sa * 0.25, 70],
      }
    : {
        bg: [sa * 0.5, 94],
        card: [0, 100],
        field: [0, 100],
        line: [sa * 0.4, 86],
        fline: [sa * 0.38, 54],
        sec: [sa * 0.45, 91],
        ink: [sa * 0.45, 11],
        muted: [sa * 0.22, 38],
      };

  const on: [number, number, number] = dark ? [11, 20, 15] : [255, 255, 255];
  const bgs = ['bg', 'card', 'sec'].map((k) => hslToRgb(h, Math.round(palette[k][0]), palette[k][1]));

  Object.entries(palette).forEach(([k, [s, l]]) => {
    root.style.setProperty(`--${k}`, `hsl(${h} ${Math.round(s)}% ${l}%)`);
  });

  const accentSat = Math.min(sa + 16, 80);
  const accentL = fitLightness(h, accentSat, dark, bgs, on);
  root.style.setProperty('--accent', `hsl(${h} ${accentSat}% ${accentL}%)`);
  root.style.setProperty('--danger', `hsl(5 ${dark ? 84 : 76}% ${fitLightness(5, dark ? 84 : 76, dark, bgs, on)}%)`);
  root.style.setProperty('--warn', `hsl(34 ${dark ? 74 : 90}% ${fitLightness(34, dark ? 74 : 90, dark, bgs, on)}%)`);
  root.style.setProperty('--ok', `hsl(150 ${dark ? 62 : 62}% ${fitLightness(150, 62, dark, bgs, on)}%)`);
  root.style.setProperty('--on-accent', dark ? '#0b140f' : '#ffffff');
  root.style.colorScheme = dark ? 'dark' : 'light';

  root.classList.toggle('dark', dark);
  root.dataset.theme = dark ? 'dark' : 'light';
  if (oled) root.dataset.oled = '1';
  else delete root.dataset.oled;

  const meta = document.getElementById('meta-theme-color');
  if (meta) {
    const [mr, mg, mb] = oled
      ? [0, 0, 0]
      : hslToRgb(h, Math.round(sa * (dark ? 0.55 : 0.5)), dark ? 8 : 94);
    const hex = `#${[mr, mg, mb].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    meta.setAttribute('content', hex);
  }
  return dark;
}
