import { execFileSync } from 'child_process';
import path from 'path';

/**
 * React Native's CLI and uniwind must load the same copy of Metro.
 *
 * uniwind's Metro config swaps in its own transformer, which loads
 * `metro-transform-worker` (and patches `metro`, uses `metro-cache`) from
 * wherever *uniwind* resolves them. Its peer dependencies accept any version,
 * so without the pins in package.json npm installs the newest Metro beside
 * React Native's own. Then one Metro transforms and another serialises, and
 * `bundleRelease` fails with "Unexpected module with full source map found".
 *
 * Fix a failure by pinning `metro`, `metro-cache` and `metro-transform-worker`
 * in devDependencies to the Metro version React Native's CLI uses
 * (`npm view @react-native/community-cli-plugin@<rn version> dependencies.metro`).
 */

const ROOT = path.resolve(__dirname, '..');

type Copy = { dir: string; version: string };
type Resolution = Record<string, { reactNative: Copy; uniwind: Copy }>;

// Resolution runs in plain Node, as Metro does, not through Jest's resolver.
const RESOLVE = `
const { createRequire } = require('module');
const fs = require('fs');
const path = require('path');
const copy = (req, name) => {
  const pkg = req.resolve(name + '/package.json');
  return {
    dir: path.relative(process.cwd(), fs.realpathSync(path.dirname(pkg))),
    version: JSON.parse(fs.readFileSync(pkg, 'utf8')).version,
  };
};
const root = createRequire(path.join(process.cwd(), 'package.json'));
const rn = createRequire(root.resolve('react-native/package.json'));
const cli = createRequire(rn.resolve('@react-native/community-cli-plugin/package.json'));
const metro = createRequire(cli.resolve('metro/package.json'));
const uniwind = createRequire(root.resolve('uniwind/metro'));
const out = {};
out['metro'] = { reactNative: copy(cli, 'metro'), uniwind: copy(uniwind, 'metro') };
for (const name of ['metro-transform-worker', 'metro-cache']) {
  out[name] = { reactNative: copy(metro, name), uniwind: copy(uniwind, name) };
}
process.stdout.write(JSON.stringify(out));
`;

const resolution: Resolution = JSON.parse(
  execFileSync(process.execPath, ['-e', RESOLVE], {
    cwd: ROOT,
    encoding: 'utf8',
  }),
);

describe('one Metro for React Native and uniwind', () => {
  it.each(['metro', 'metro-transform-worker', 'metro-cache'])(
    '%s resolves to the same copy from both',
    name => {
      const { reactNative, uniwind } = resolution[name];
      expect(uniwind).toEqual(reactNative);
    },
  );
});
