export function localMonthToIso(value: string): string {
  const match = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(value.trim());
  if (!match || match[2] === "0000") throw new Error("Periode bulan tidak valid. Gunakan BB/TTTT, contoh 12/2026.");
  return `${match[2]}-${match[1]}`;
}

export function localDateToIso(value: string): string {
  const match = /^(\d{2})\/(0[1-9]|1[0-2])\/(\d{4})$/.exec(value.trim());
  if (!match || match[3] === "0000") throw new Error("Tanggal jatuh tempo tidak valid. Gunakan HH/BB/TTTT, contoh 10/01/2027.");
  const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > days[month - 1]) throw new Error("Tanggal jatuh tempo tidak ada dalam kalender.");
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function isoMonthToLocal(value: string): string {
  const [year, month] = value.split("-");
  return `${month}/${year}`;
}

export function isoDateToLocal(value: string): string {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}
