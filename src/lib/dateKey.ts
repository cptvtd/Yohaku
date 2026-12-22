export const DEFAULT_DAY_CUTOFF_HOUR = 4;

/**
 * Membatasi nilai dayCutoffHour pada rentang jam yang valid (0–12).
 */
export function normalizeCutoffHour(dayCutoffHour: number = DEFAULT_DAY_CUTOFF_HOUR): number {
  if (!Number.isFinite(dayCutoffHour)) return DEFAULT_DAY_CUTOFF_HOUR;
  return Math.max(0, Math.min(12, Math.floor(dayCutoffHour)));
}

/**
 * Memformat objek Date lokal menjadi kunci tanggal `YYYY-MM-DD` (tanpa UTC shift).
 */
export function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Menghasilkan dateKey lokal dengan mempertimbangkan `dayCutoffHour`.
 * Contoh: bila `dayCutoffHour = 4`, pukul 00:30 atau 03:59 tetap dihitung
 * ke tanggal hari sebelumnya.
 */
export function getDateKey(
  date: Date = new Date(),
  dayCutoffHour: number = DEFAULT_DAY_CUTOFF_HOUR
): string {
  const cutoff = normalizeCutoffHour(dayCutoffHour);
  const shifted = new Date(date.getTime());
  shifted.setHours(shifted.getHours() - cutoff);
  return formatLocalDateKey(shifted);
}

/**
 * Mengurai `YYYY-MM-DD` menjadi objek Date pada pukul 00:00 waktu lokal.
 */
export function parseDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1, 0, 0, 0, 0);
}

/**
 * Menggeser dateKey sejumlah hari ke depan (+) atau ke belakang (-).
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + deltaDays);
  return formatLocalDateKey(date);
}

/**
 * Mengembalikan daftar `N` dateKey berurutan dari yang paling lama ke hari ini.
 */
export function getLastNDaysKeys(
  days: number,
  fromDate: Date = new Date(),
  dayCutoffHour: number = DEFAULT_DAY_CUTOFF_HOUR
): string[] {
  const todayKey = getDateKey(fromDate, dayCutoffHour);
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    keys.push(shiftDateKey(todayKey, -i));
  }
  return keys;
}

/**
 * Mengecek apakah waktu saat ini berada di jendela setelah tengah malam
 * namun masih sebelum `dayCutoffHour`.
 */
export function isBeforeDayCutoff(
  date: Date = new Date(),
  dayCutoffHour: number = DEFAULT_DAY_CUTOFF_HOUR
): boolean {
  return date.getHours() < normalizeCutoffHour(dayCutoffHour);
}

/**
 * Memformat dateKey menjadi tanggal berbahasa Indonesia yang ringkas.
 */
export function formatDisplayDate(
  dateKey: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }
): string {
  return new Intl.DateTimeFormat('id-ID', options).format(parseDateKey(dateKey));
}
