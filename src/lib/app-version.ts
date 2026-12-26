import packageJson from '../../package.json';

/**
 * Versao atual do app (fonte unica: campo "version" do package.json,
 * mesma fonte usada por app-version-label.tsx).
 */
export const APP_VERSION: string = packageJson.version;
