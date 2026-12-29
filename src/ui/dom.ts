type Child = Node | string | null;

/** Cria um elemento. Texto entra sempre como texto, nunca como HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  for (const child of children) if (child !== null) el.append(child);
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Desenho decorativo que estica até o tamanho do elemento; o valor precisa estar em texto ao lado. */
export function ink(cls: string, width: number, height: number, ...paths: string[]): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

export const twoDigits = (n: number): string => String(n).padStart(2, '0');

/** 1234.5 → "1.234,5" */
export function fmt(value: number, decimals = 0): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** 2026-12-15 → "15/12/2026" */
export const fmtDate = (iso: string): string => iso.split('-').reverse().join('/');
