const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { main } = require('../cli.cjs');

const launcher = path.resolve(__dirname, '../../../bin/superweave');

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'superweave-cli-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const shortcuts = path.join(root, 'source.js');
  const titlebar = path.join(root, 'titlebar-source.js');
  fs.writeFileSync(shortcuts, '// shortcut fixture\n');
  fs.writeFileSync(titlebar, '// titlebar fixture\n');
  const output = path.join(root, 'output');
  const args = ['https://example.com/path', '--name', 'Example', '--output', output];
  const runs = [], lookups = [];
  let stdout = '', stderr = '';
  const overrides = {
    shortcuts, titlebar, platform: 'linux',
    stdout: { write(chunk) { stdout += chunk; return true; } },
    stderr: { write(chunk) { stderr += chunk; return true; } },
    which(name) { lookups.push(name); return '/usr/bin/pake'; },
    run(command, options) {
      runs.push({ command, options });
      return { status: 0, signal: null, error: undefined };
    },
  };
  function invoke(extra = [], changes = {}) {
    return main([...args, ...extra], { ...overrides, ...changes });
  }
  function error(argv = args, changes = {}) {
    stderr = '';
    assert.equal(main(argv, { ...overrides, ...changes }), 2);
    assert.notEqual(stderr.trim(), '', 'errors should explain the failure');
    assert.doesNotMatch(stderr, /Traceback|\n\s+at /);
    return stderr;
  }
  return {
    root, shortcuts, titlebar, output, args, runs, lookups, overrides, invoke, error,
    config: () => JSON.parse(fs.readFileSync(path.join(output, 'app.json'), 'utf8')),
    stdout: () => stdout,
    stderr: () => stderr,
  };
}

test('generate-only writes the default config and copies shortcuts without running Pake', (t) => {
  const f = setup(t);
  assert.equal(f.invoke(['--generate-only']), 0);
  assert.deepEqual(f.runs, []);
  assert.deepEqual(f.lookups, []);
  assert.deepEqual(f.config(), {
    url: 'https://example.com/path', name: 'Example',
    enableFind: true, disabledWebShortcuts: true, hideOnClose: false,
    inject: [path.join(f.output, 'shortcuts.js')], bundle: false,
  });
  assert.deepEqual(fs.readFileSync(path.join(f.output, 'shortcuts.js')),
    fs.readFileSync(f.shortcuts));
});

test('default build inherits stdio, uses the output cwd, and returns the child exit code', (t) => {
  const f = setup(t);
  const calls = [];
  assert.equal(f.invoke([], { run(command, options) {
    calls.push({ command, options });
    return { status: 17, signal: null };
  } }), 17);
  assert.deepEqual(f.lookups, ['pake']);
  assert.deepEqual(calls, [{
    command: ['/usr/bin/pake', '--config', path.join(f.output, 'app.json'), '--json'],
    options: { cwd: f.output, stdio: 'inherit' },
  }]);
});

test('missing default Pake uses npx pake-cli and propagates its exit code', (t) => {
  const f = setup(t);
  const lookups = [], calls = [];
  assert.equal(f.invoke([], {
    which(name) { lookups.push(name); return null; },
    run(command, options) {
      calls.push({ command, options });
      return { status: 19, signal: null };
    },
  }), 19);
  assert.deepEqual(lookups, ['pake', 'npx']);
  assert.deepEqual(calls, [{
    command: ['npx', 'pake-cli', '--config', path.join(f.output, 'app.json'), '--json'],
    options: { cwd: f.output, stdio: 'inherit' },
  }]);
});

test('explicit Pake does not probe PATH or fall back when it cannot run', (t) => {
  const f = setup(t);
  const calls = [];
  f.error([...f.args, '--pake', 'custom-pake'], {
    which() { assert.fail('explicit executables must not probe PATH'); },
    run(command) {
      calls.push(command);
      throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    },
  });
  assert.deepEqual(calls, [
    ['custom-pake', '--config', path.join(f.output, 'app.json'), '--json'],
  ]);
});

test('optional config fields and custom executable are preserved', (t) => {
  const f = setup(t);
  const icon = path.join(f.root, 'icon.png');
  fs.writeFileSync(icon, 'icon');
  assert.equal(f.invoke([
    '--icon', icon, '--width', '900', '--height', '600', '--targets', 'app',
    '--identifier', 'org.example.app', '--activation-shortcut', 'Alt+Space',
    '--pake', 'custom-pake',
  ]), 0);
  assert.equal(f.runs[0].command[0], 'custom-pake');
  const config = f.config();
  for (const [key, value] of Object.entries({
    icon, width: 900, height: 600, targets: 'app', identifier: 'org.example.app',
    activationShortcut: 'Alt+Space',
  })) assert.equal(config[key], value);
});

for (const options of [['--bundle'], ['--targets', 'rpm']]) {
  test(`Linux packaging is opt-in via ${options.join(' ')}`, (t) => {
    const f = setup(t);
    assert.equal(f.invoke(['--generate-only', ...options]), 0);
    assert.equal(f.config().bundle, true);
  });
}

test('non-Linux keeps native packaging defaults', (t) => {
  const f = setup(t);
  assert.equal(f.invoke(['--generate-only'], { platform: 'darwin' }), 0);
  assert.equal(Object.hasOwn(f.config(), 'bundle'), false);
});

test('titlebar workaround injection is opt-in and uses the supplied asset', (t) => {
  const f = setup(t);
  assert.equal(f.invoke(['--generate-only', '--wayland-titlebar-workaround']), 0);
  assert.deepEqual(f.config().inject, [
    path.join(f.output, 'shortcuts.js'), path.join(f.output, 'titlebar.js'),
  ]);
  assert.deepEqual(fs.readFileSync(path.join(f.output, 'titlebar.js')),
    fs.readFileSync(f.titlebar));
  assert.equal(f.invoke(['--generate-only', '--force']), 0);
  assert.deepEqual(f.config().inject, [path.join(f.output, 'shortcuts.js')]);
});

test('existing titlebar script is preserved without force', (t) => {
  const f = setup(t);
  fs.mkdirSync(f.output);
  const existing = path.join(f.output, 'titlebar.js');
  fs.writeFileSync(existing, 'keep');
  f.error([...f.args, '--generate-only', '--wayland-titlebar-workaround']);
  assert.equal(fs.readFileSync(existing, 'utf8'), 'keep');
  assert.equal(fs.existsSync(path.join(f.output, 'app.json')), false);
});

test('titlebar workaround requires Linux before creating output', (t) => {
  const f = setup(t);
  f.error([...f.args, '--generate-only', '--wayland-titlebar-workaround'],
    { platform: 'darwin' });
  assert.equal(fs.existsSync(f.output), false);
});

test('URL icons are unchanged and relative output paths become absolute', (t) => {
  const f = setup(t);
  assert.equal(main([
    ...f.args.slice(0, -1), path.relative(process.cwd(), f.output),
    '--generate-only', '--icon', 'https://example.com/icon.png',
  ], f.overrides), 0);
  assert.equal(f.config().icon, 'https://example.com/icon.png');
  assert.deepEqual(f.config().inject, [path.join(f.output, 'shortcuts.js')]);
});

test('relative icon and executable paths resolve before the build changes cwd', (t) => {
  const f = setup(t);
  const icon = path.join(f.root, 'icon.png');
  const executable = path.join(f.root, 'pake');
  fs.writeFileSync(icon, 'icon');
  assert.equal(f.invoke([
    '--icon', path.relative(process.cwd(), icon),
    '--pake', path.relative(process.cwd(), executable),
  ]), 0);
  assert.equal(f.runs[0].command[0], executable);
  assert.equal(f.config().icon, icon);
});

test('required and invalid arguments return friendly errors without creating output', (t) => {
  const f = setup(t);
  const invalid = [
    [], f.args.slice(0, 1), f.args.slice(0, -2),
    ...['file:///tmp/x', 'https:///path', 'https://[broken'].map(
      (url) => [url, ...f.args.slice(1)]),
    ...[['--width', '0'], ['--height', '-1'], ['--width', 'nan'],
      ['--icon', '/missing/icon.png']].map((options) => [...f.args, ...options]),
  ];
  for (const args of invalid) f.error(args);
  assert.equal(fs.existsSync(f.output), false);
  assert.deepEqual(f.runs, []);
});

for (const name of ['app.json', 'shortcuts.js']) {
  test(`existing ${name} is preserved without force`, (t) => {
    const f = setup(t);
    fs.mkdirSync(f.output);
    const existing = path.join(f.output, name);
    fs.writeFileSync(existing, 'keep');
    assert.match(f.error([...f.args, '--generate-only']), /--force/);
    assert.equal(fs.readFileSync(existing, 'utf8'), 'keep');
    assert.deepEqual(fs.readdirSync(f.output), [name]);
  });
}

test('force replaces generated files, not unrelated files or symlink targets', (t) => {
  const f = setup(t);
  fs.mkdirSync(f.output);
  const unrelated = path.join(f.output, 'keep.txt');
  const victim = path.join(f.root, 'victim');
  const config = path.join(f.output, 'app.json');
  fs.writeFileSync(unrelated, 'keep');
  fs.writeFileSync(victim, 'keep');
  fs.symlinkSync(victim, config);
  fs.writeFileSync(path.join(f.output, 'shortcuts.js'), 'old');
  assert.equal(f.invoke(['--generate-only', '--force']), 0);
  assert.equal(fs.lstatSync(config).isSymbolicLink(), false);
  assert.equal(f.config().name, 'Example');
  assert.deepEqual(fs.readFileSync(path.join(f.output, 'shortcuts.js')),
    fs.readFileSync(f.shortcuts));
  assert.equal(fs.readFileSync(victim, 'utf8'), 'keep');
  assert.equal(fs.readFileSync(unrelated, 'utf8'), 'keep');
});

test('broken symlinks count as existing files', (t) => {
  const f = setup(t);
  fs.mkdirSync(f.output);
  const script = path.join(f.output, 'shortcuts.js');
  fs.symlinkSync(path.join(f.root, 'missing'), script);
  f.error([...f.args, '--generate-only']);
  assert.equal(fs.lstatSync(script).isSymbolicLink(), true);
  assert.equal(fs.existsSync(path.join(f.output, 'app.json')), false);
});

test('force cannot replace a directory with a generated file', (t) => {
  const f = setup(t);
  const script = path.join(f.output, 'shortcuts.js');
  fs.mkdirSync(script, { recursive: true });
  f.error([...f.args, '--generate-only', '--force']);
  assert.equal(fs.statSync(script).isDirectory(), true);
  assert.equal(fs.existsSync(path.join(f.output, 'app.json')), false);
});

for (const code of ['ENOENT', 'EACCES']) {
  for (const mode of ['throw', 'return']) {
    test(`runner ${mode} error ${code} produces a friendly Pake error`, (t) => {
      const f = setup(t);
      const error = Object.assign(new Error(code === 'ENOENT' ? 'missing' : 'denied'), { code });
      const message = f.error(f.args, { run() {
        if (mode === 'throw') throw error;
        return { status: null, signal: null, error };
      } });
      assert.match(message, /pake/i);
    });
  }
}

test('missing shortcut source produces a friendly filesystem error', (t) => {
  const f = setup(t);
  fs.unlinkSync(f.shortcuts);
  f.error([...f.args, '--generate-only']);
  assert.equal(fs.existsSync(f.output), false);
});

test('missing requested titlebar source fails before writing any generated files', (t) => {
  const f = setup(t);
  fs.unlinkSync(f.titlebar);
  f.error([...f.args, '--generate-only', '--wayland-titlebar-workaround']);
  assert.equal(fs.existsSync(f.output), false);
});

test('help works without required arguments or filesystem changes', (t) => {
  const f = setup(t);
  assert.equal(main(['--help'], f.overrides), 0);
  assert.match(f.stdout(), /Usage: superweave/);
  assert.equal(fs.existsSync(f.output), false);
});

test('child signal exits become conventional shell exit codes', (t) => {
  const f = setup(t);
  assert.equal(f.invoke([], { run: () => ({ status: null, signal: 'SIGTERM' }) }),
    128 + os.constants.signals.SIGTERM);
});

test('build umask is 022 and is restored even after a launch error', {
  skip: process.platform === 'win32',
}, (t) => {
  const f = setup(t);
  const previous = process.umask(0o077);
  try {
    f.error(f.args, { run() {
      assert.equal(process.umask(), 0o022);
      throw new Error('launch failure');
    } });
    assert.equal(process.umask(), 0o077);
  } finally {
    process.umask(previous);
  }
});

test('relative PATH entries select Pake before changing build directories', {
  skip: process.platform === 'win32',
}, (t) => {
  const f = setup(t);
  const bin = path.join(f.root, 'tools');
  fs.mkdirSync(bin);
  // Use an absolute Node shebang so this fixture needs no other PATH entries.
  fs.writeFileSync(path.join(bin, 'pake'),
    `#!${process.execPath}\nrequire('node:fs').writeFileSync('built', process.cwd()); process.exitCode = 17;\n`,
    { mode: 0o755 });
  const result = spawnSync(process.execPath, [launcher, ...f.args], {
    cwd: f.root, env: { ...process.env, PATH: './tools' }, encoding: 'utf8', timeout: 10000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 17, result.stderr);
  assert.equal(fs.readFileSync(path.join(f.output, 'built'), 'utf8'), f.output);
});

for (const externalSymlink of [false, true]) {
  test(`launcher generates files ${externalSymlink ? 'through an external symlink' : 'directly'}`, (t) => {
    const f = setup(t);
    let entry = launcher;
    if (externalSymlink) {
      entry = path.join(f.root, 'superweave');
      fs.symlinkSync(launcher, entry);
    }
    const result = spawnSync(process.execPath, [entry, ...f.args, '--generate-only'], {
      cwd: f.root, encoding: 'utf8', timeout: 10000,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(f.config().inject, [path.join(f.output, 'shortcuts.js')]);
    assert.deepEqual(fs.readFileSync(path.join(f.output, 'shortcuts.js')),
      fs.readFileSync(path.resolve(__dirname, '../shortcuts.js')));
  });
}
