// Packages Nova as a portable Windows app and embeds the Nova icon into Nova.exe.
// Windows pins the icon stored inside the .exe, so without this step the taskbar
// shows the default Electron icon. Usage: npm run build:win
const fs = require('fs');
const path = require('path');
const packager = require('@electron/packager');
const ResEdit = require('resedit');

const root = path.join(__dirname, '..');
const electronVersion = require(path.join(root, 'node_modules', 'electron', 'package.json')).version;

(async () => {
  const [outDir] = await packager({
    dir: root,
    name: 'Nova',
    platform: 'win32',
    arch: 'x64',
    out: path.join(root, 'out'),
    overwrite: true,
    electronVersion,
    ignore: [/^\/node_modules/, /^\/out/, /^\/docs/, /^\/scripts/, /^\/\.git/, /^\/README/, /^\/LICENSE/, /^\/THIRD_PARTY/, /^\/package-lock/]
  });
  const exePath = path.join(outDir, 'Nova.exe');

  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(root, 'icon.ico')));
  ResEdit.Resource.IconGroupEntry.fromEntries(res.entries).forEach((g) =>
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, ico.icons.map((i) => i.data)));
  const infos = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  if (infos.length) {
    infos[0].setStringValues({ lang: 1033, codepage: 1200 }, {
      FileDescription: 'Nova', ProductName: 'Nova', CompanyName: 'Nova',
      OriginalFilename: 'Nova.exe', InternalName: 'Nova', LegalCopyright: ''
    });
    infos[0].outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('\nBuilt: ' + exePath + '\nZip the whole folder to share it.');
})().catch((e) => { console.error(e); process.exit(1); });
