declare module 'chartsheet' {
  export function addChart(
    workbook: ArrayBuffer | Uint8Array,
    spec: Record<string, unknown>,
  ): Promise<Uint8Array>;
}
