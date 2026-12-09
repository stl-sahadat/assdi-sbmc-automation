/**
 * Shared inclusive UTC/local day-boundary parser for `from` & `to` YYYY-MM-DD query params.
 */
export function parseDateRangeBounds(
  fromParam: string | null,
  toParam: string | null
): {
  fromDate: Date | null;
  toDate: Date | null;
  prismaDateFilter: { gte: Date; lte: Date } | undefined;
} {
  if (!fromParam) {
    return { fromDate: null, toDate: null, prismaDateFilter: undefined };
  }
  const fromDate = new Date(`${fromParam}T00:00:00.000`);
  if (isNaN(fromDate.getTime())) {
    return { fromDate: null, toDate: null, prismaDateFilter: undefined };
  }
  const toRaw = toParam || fromParam;
  const toDate = new Date(`${toRaw}T23:59:59.999`);
  if (isNaN(toDate.getTime())) {
    const fallbackEnd = new Date(`${fromParam}T23:59:59.999`);
    return { fromDate, toDate: fallbackEnd, prismaDateFilter: { gte: fromDate, lte: fallbackEnd } };
  }
  return {
    fromDate,
    toDate,
    prismaDateFilter: { gte: fromDate, lte: toDate },
  };
}
