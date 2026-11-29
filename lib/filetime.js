export const WINDOWS_FILETIME_EPOCH_DIFF = 116444736000000000n; // 100ns intervals between 1601-01-01 and 1970-01-01

export function fileTimeToDate(fileTimeStr) {
  const ft = BigInt(fileTimeStr.trim());
  const unixMs = (ft - WINDOWS_FILETIME_EPOCH_DIFF) / 10000n;
  return new Date(Number(unixMs));
}

export function dateToFileTime(date) {
  return BigInt(date.getTime()) * 10000n + WINDOWS_FILETIME_EPOCH_DIFF;
}

