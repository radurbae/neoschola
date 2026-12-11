import { tr } from "../../i18n/runtime";

export function localMonthToIso(value: string): string {
  const match = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(value.trim());
  if (!match || match[2] === "0000") throw new Error(tr("bulk.invalidMonth"));
  return `${match[2]}-${match[1]}`;
}

export function localDateToIso(value: string): string {
  const match = /^(\d{2})\/(0[1-9]|1[0-2])\/(\d{4})$/.exec(value.trim());
  if (!match || match[3] === "0000") throw new Error(tr("bulk.invalidDueDate"));
  const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > days[month - 1]) throw new Error(tr("bulk.invalidCalendarDate"));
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
