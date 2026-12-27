const TOP_LIMIT = 3;

export function topRowsAndViewer<T extends { isViewer: boolean }>(rows: T[]) {
  return rows.filter((row, index) => index < TOP_LIMIT || row.isViewer);
}
