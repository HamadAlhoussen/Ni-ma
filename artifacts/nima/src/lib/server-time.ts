let offset = 0;

/** Every response carrying serverTime corrects for a wrong device clock. */
export function syncServerTime(data: unknown) {
  if (typeof data !== 'object' || data === null || !('serverTime' in data))
    return;
  const time = Date.parse(String(data.serverTime));
  if (Number.isFinite(time)) offset = time - Date.now();
}

export const serverNow = () => Date.now() + offset;
