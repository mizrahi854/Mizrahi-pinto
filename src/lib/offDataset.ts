/** Native: the Open Food Facts (Israel) dataset ships inside the app bundle. */
export async function loadOffRaw(): Promise<unknown> {
  return require('../../public/data/off-il.json');
}
