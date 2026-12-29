import { existsSync } from 'node:fs';
import { join } from 'node:path';

const RECALL = 'node_modules/@recallai/desktop-sdk';

/** Only the release is signed. Microsoft's service does it, signed in through the AZURE_ variables. */
const signed = process.env.PREPWON_SIGN === '1';
const azureSignOptions = {
  // The name on the certificate, which Windows shows. Installed apps refuse an update signed by anyone else.
  publisherName: 'Otaku Financial Management LLC',
  endpoint: 'https://eus.codesigning.azure.net',
  codeSigningAccountName: 'otakusigning',
  certificateProfileName: 'otaku-public-trust',
};

/** The Windows installer. `npm run dist` makes it; the version comes with the release. */
export default {
  appId: 'com.prepwon.desktop',
  productName: 'Prepwon',
  copyright: 'Otaku Solutions',
  // It names the folder Prepwon is installed in.
  extraMetadata: { name: 'prepwon' },
  directories: { output: 'dist' },
  files: ['src/**', 'assets/**', 'package.json'],
  // Windows can't run a program from inside the archive.
  asarUnpack: [`${RECALL}/**`],
  npmRebuild: false,
  // Recall asks for its libraries to be signed too, not only its programs.
  win: { target: [{ target: 'nsis', arch: ['x64'] }], icon: 'assets/icon.png', ...(signed && { azureSignOptions, signExts: ['.dll'] }) },
  forceCodeSigning: signed,
  nsis: { artifactName: 'Prepwon-Setup.${ext}', include: 'build/installer.nsh', deleteAppDataOnUninstall: true, differentialPackage: false },
  // Our own address, so where the files are kept can change without stranding the apps already installed.
  publish: { provider: 'generic', url: 'https://app.prepwon.com/desktop' },
  /** npm goes on without Recall's program when its download fails. An app without it can't record. */
  afterPack({ appOutDir, electronPlatformName }) {
    if (electronPlatformName !== 'win32') return;
    const program = join(appOutDir, 'resources/app.asar.unpacked', RECALL);
    const missing = ['desktop-sdk.exe', 'agent-windows.exe'].every((name) => !existsSync(join(program, name)));
    if (missing) throw new Error(`Recall's Windows program is not in ${program}. Run npm ci on Windows again.`);
  },
};
