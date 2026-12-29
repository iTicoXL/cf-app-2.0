import * as SecureStore from 'expo-secure-store';

// Encode to ASCII and split below the size limit of older iOS keychains.
// Switch slots only after the new session has been completely written.
async function manifest(
  key: string,
): Promise<{ slot: number; count: number } | null> {
  const raw = await SecureStore.getItemAsync(key);
  return raw ? JSON.parse(raw) : null;
}

function clearParts(key: string, slot: number, count: number) {
  return Promise.all(
    Array.from({ length: count }, (_, i) =>
      SecureStore.deleteItemAsync(`${key}.${slot}.${i}`),
    ),
  );
}

export const secureStorage = {
  async getItem(key: string) {
    const info = await manifest(key);
    if (!info) return null;
    const parts = await Promise.all(
      Array.from({ length: info.count }, (_, i) =>
        SecureStore.getItemAsync(`${key}.${info.slot}.${i}`),
      ),
    );
    return parts.includes(null) ? null : decodeURIComponent(parts.join(''));
  },
  async setItem(key: string, value: string) {
    const old = await manifest(key);
    const slot = old?.slot === 1 ? 0 : 1;
    const parts = encodeURIComponent(value).match(/.{1,1800}/g) ?? [];
    await Promise.all(
      parts.map((part, i) =>
        SecureStore.setItemAsync(`${key}.${slot}.${i}`, part),
      ),
    );
    await SecureStore.setItemAsync(
      key,
      JSON.stringify({ slot, count: parts.length }),
    );
    if (old) await clearParts(key, old.slot, old.count);
  },
  async removeItem(key: string) {
    const old = await manifest(key);
    await SecureStore.deleteItemAsync(key);
    if (old) await clearParts(key, old.slot, old.count);
  },
};
