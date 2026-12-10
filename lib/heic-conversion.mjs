export const HEIC_CONVERSION_TIMEOUT_MS=40_000;

export async function convertWithTimeout(filename, convert, timeoutMs = HEIC_CONVERSION_TIMEOUT_MS) {
 let timer;
 try {
  const result = await Promise.race([
   Promise.resolve().then(convert),
   new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('HEIC conversion timed out.')), timeoutMs);
   })
  ]);
  return Array.isArray(result) ? result[0] : result;
 } catch {
  throw new Error(`Could not convert ${filename}. Save it as JPEG and try again.`);
 } finally {
  clearTimeout(timer);
 }
}
