/**
 * Writes the licenses of the npm packages that end up in a bundle next to it.
 *
 * MIT and similar licenses require their copyright notice to travel with the
 * code. The list comes from the modules the bundler actually included, so it
 * stays right when dependencies change.
 */
const fs = require('fs');
const path = require('path');

const MARKER = `${path.sep}node_modules${path.sep}`;

/** Root folder of the npm package a module belongs to, or null for our own code. */
function packageRoot(file) {
  const at = file.lastIndexOf(MARKER);
  if (at < 0) {
    return null;
  }
  const start = at + MARKER.length;
  const parts = file.slice(start).split(path.sep);
  return file.slice(0, start) + parts.slice(0, parts[0].startsWith('@') ? 2 : 1).join(path.sep);
}

/** License text covering the given module files, or '' when none is third-party. */
function licenseText(files) {
  const roots = [...new Set(files.map(packageRoot).filter(Boolean))].sort();
  /** Packages that share one text, such as Mermaid's, are listed together. */
  const byText = new Map();

  for (const root of roots) {
    const { name, version, license } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const texts = fs
      .readdirSync(root)
      .filter(file => /^(?:licen[sc]e|copying|notice)/i.test(file))
      .sort()
      .map(file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n').trim());
    if (texts.length === 0) {
      console.warn(`No license file in ${name}@${version} (declares: ${license})`);
      texts.push('The package contains no license file.');
    }
    const text = texts.join('\n\n');
    byText.set(text, [...(byText.get(text) ?? []), `${name} ${version} (${license})`]);
  }

  if (byText.size === 0) {
    return '';
  }
  const rule = '-'.repeat(78);
  return (
    'This bundle includes the following third-party packages.\n' +
    [...byText].map(([text, names]) => `\n${rule}\n${names.join('\n')}\n${rule}\n\n${text}\n`).join('')
  );
}

/** For esbuild: writes `<outfile>.LICENSES.txt`. Needs `metafile: true`. */
function writeBundledLicenses(result, options) {
  const base = options.absWorkingDir ?? process.cwd();
  const text = licenseText(Object.keys(result.metafile.inputs).map(file => path.resolve(base, file)));
  if (text) {
    fs.writeFileSync(`${path.resolve(base, options.outfile)}.LICENSES.txt`, text);
  }
}

/** For Vite: adds `THIRD_PARTY_LICENSES.txt` to the build output. */
function bundledLicenses() {
  return {
    name: 'bundled-licenses',
    generateBundle(_options, bundle) {
      const files = Object.values(bundle).flatMap(chunk => (chunk.type === 'chunk' ? Object.keys(chunk.modules) : []));
      const source = licenseText(files.map(file => path.normalize(file.replace(/^\0/, '').split('?')[0])));
      if (source) {
        this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_LICENSES.txt', source });
      }
    }
  };
}

module.exports = { bundledLicenses, licenseText, writeBundledLicenses };
