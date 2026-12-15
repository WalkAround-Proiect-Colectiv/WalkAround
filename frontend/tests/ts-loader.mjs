import { registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const secureStoreStub = `
const store = new Map();
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 1;
export async function getItemAsync(key) {
  return store.has(key) ? store.get(key) : null;
}
export async function setItemAsync(key, value) {
  store.set(key, String(value));
}
export async function deleteItemAsync(key) {
  store.delete(key);
}
`;

const secureStoreUrl = 'data:text/javascript,' + encodeURIComponent(secureStoreStub);

const reactNativeStub = `
export const Platform = { OS: 'web' };
`;

const reactNativeUrl = 'data:text/javascript,' + encodeURIComponent(reactNativeStub);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'expo-secure-store') {
      return { shortCircuit: true, url: secureStoreUrl };
    }
    if (specifier === 'react-native') {
      return { shortCircuit: true, url: reactNativeUrl };
    }
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith('file:')
    ) {
      const candidate = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier + '.ts');
      if (fs.existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});
