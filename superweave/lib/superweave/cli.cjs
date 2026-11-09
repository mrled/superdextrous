'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { sync: spawnSync } = require('cross-spawn');

const HELP = `Usage: superweave <url> --name <name> --output <directory> [options]

Generate a Pake app configuration and optionally build it.

Options:
  -h, --help                     Show this help
  --name <name>                  Application name (required)
  --output <directory>           Output directory (required)
  --generate-only                Generate files without building
  --force                        Replace generated files, not unrelated files
  --pake <executable>            Default: pake on PATH, otherwise npx pake-cli
  --icon <file-or-url>            Local icon or HTTP(S) URL
  --width <pixels>               Positive window width
  --height <pixels>              Positive window height
  --targets <targets>            Packaging targets; implies --bundle on Linux
  --bundle                       Build Linux installers instead of a raw executable
  --identifier <identifier>      Application identifier
  --activation-shortcut <keys>   Global activation shortcut
  --wayland-titlebar-workaround  Linux startup maximize/restore cycle
`;

function expandHome(value) {
  return value === '~' ? os.homedir()
    : value.startsWith(`~${path.sep}`) || value.startsWith('~/')
      ? path.join(os.homedir(), value.slice(2)) : value;
}

// Resolve existing symlink ancestors even when the final destination is new.
function resolvePath(value) {
  const absolute = path.resolve(expandHome(value));
  try {
    return fs.realpathSync(absolute);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const parent = path.dirname(absolute);
    if (parent === absolute) return absolute;
    return path.join(resolvePath(parent), path.basename(absolute));
  }
}

function webUrl(value) {
  try {
    // WHATWG URL repairs https:///host; reject it rather than changing user input.
    if (!/^https?:\/\/[^/\\\s]/i.test(value)) throw new Error();
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) throw new Error();
    return value;
  } catch {
    throw new Error('expected an http(s) URL with a hostname');
  }
}

function which(name) {
  const extensions = process.platform === 'win32'
    ? (process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';') : [''];
  for (const directory of (process.env.PATH || '').split(path.delimiter)) {
    for (const extension of extensions) {
      const candidate = path.resolve(directory, name + extension);
      try {
        fs.accessSync(candidate, fs.constants.X_OK);
        if (fs.statSync(candidate).isFile()) return candidate;
      } catch { /* Try the next PATH entry. */ }
    }
  }
  return null;
}

function lstat(file) {
  try { return fs.lstatSync(file); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function main(argv = process.argv.slice(2), overrides = {}) {
  const platform = overrides.platform ?? process.platform;
  const stderr = overrides.stderr ?? process.stderr;
  const stdout = overrides.stdout ?? process.stdout;
  try {
    const options = {};
    for (const name of ['name', 'output', 'pake', 'icon', 'width', 'height',
      'targets', 'identifier', 'activation-shortcut']) options[name] = { type: 'string' };
    for (const name of ['generate-only', 'force', 'bundle', 'wayland-titlebar-workaround']) {
      options[name] = { type: 'boolean' };
    }
    options.help = { type: 'boolean', short: 'h' };
    const { values, positionals } = parseArgs({ args: argv, options, allowPositionals: true });
    if (values.help) {
      stdout.write(HELP);
      return 0;
    }
    if (positionals.length !== 1 || values.name === undefined || values.output === undefined) {
      throw new Error('expected one URL and required --name and --output; see --help');
    }
    const url = webUrl(positionals[0]);
    if (values['wayland-titlebar-workaround'] && platform !== 'linux') {
      throw new Error('--wayland-titlebar-workaround requires Linux');
    }
    for (const key of ['width', 'height']) {
      if (values[key] === undefined) continue;
      const number = Number(values[key]);
      if (!/^\+?\d+$/.test(values[key]) || !Number.isSafeInteger(number) || number <= 0) {
        throw new Error(`--${key}: expected a positive integer`);
      }
      values[key] = number;
    }
    if (values.icon !== undefined) {
      if (/^https?:\/\//i.test(values.icon)) values.icon = webUrl(values.icon);
      else {
        values.icon = resolvePath(values.icon);
        if (!fs.statSync(values.icon).isFile()) {
          throw new Error('icon must be a local file or an http(s) URL');
        }
      }
    }

    const output = resolvePath(values.output);
    const configPath = path.join(output, 'app.json');
    const scripts = [[path.join(output, 'shortcuts.js'),
      overrides.shortcuts ?? path.join(__dirname, 'shortcuts.js')]];
    if (values['wayland-titlebar-workaround']) {
      scripts.push([path.join(output, 'titlebar.js'),
        overrides.titlebar ?? path.join(__dirname, 'titlebar.js')]);
    }
    // Check every destination and read every source before writing anything.
    for (const file of [configPath, ...scripts.map(([file]) => file)]) {
      const stat = lstat(file);
      if (!stat) continue;
      if (stat.isDirectory()) throw new Error(`cannot replace directory: ${file}`);
      if (!values.force) throw new Error(`${file} already exists; use --force to replace generated files`);
    }
    const contents = scripts.map(([file, source]) => [file, fs.readFileSync(source)]);
    const config = {
      url, name: values.name, enableFind: true, disabledWebShortcuts: true,
      hideOnClose: false, inject: scripts.map(([file]) => file),
    };
    if (platform === 'linux') config.bundle = Boolean(values.bundle || values.targets !== undefined);
    for (const [option, key] of [
      ['icon', 'icon'], ['width', 'width'], ['height', 'height'],
      ['targets', 'targets'], ['identifier', 'identifier'],
      ['activation-shortcut', 'activationShortcut'],
    ]) {
      if (values[option] !== undefined) config[key] = values[option];
    }
    fs.mkdirSync(output, { recursive: true });
    for (const [file, content] of [[configPath, JSON.stringify(config, null, 2) + '\n'], ...contents]) {
      if (values.force && lstat(file)) fs.unlinkSync(file);
      fs.writeFileSync(file, content, { flag: 'wx' });
    }
    if (values['generate-only']) return 0;

    let command;
    if (values.pake === undefined) {
      const lookup = overrides.which ?? which;
      const pake = lookup('pake');
      command = pake ? [pake] : [lookup('npx') ?? 'npx', 'pake-cli'];
    } else {
      const executable = values.pake;
      command = [executable.includes('/') || executable.includes(path.sep)
        ? resolvePath(executable) : executable];
    }
    command.push('--config', configPath, '--json');
    // Node has no per-child umask option. Spawn synchronously and restore immediately.
    const previousUmask = process.platform === 'win32' ? null : process.umask(0o022);
    let result;
    try {
      result = (overrides.run ?? (([executable, ...args], options) =>
        spawnSync(executable, args, options)))(command, { cwd: output, stdio: 'inherit' });
    } catch (error) {
      throw new Error(`cannot run Pake command ${JSON.stringify(command)}: ${error.message}`);
    } finally {
      if (previousUmask !== null) process.umask(previousUmask);
    }
    if (result.error) throw new Error(`cannot run Pake command ${JSON.stringify(command)}: ${result.error.message}`);
    if (result.signal) return 128 + (os.constants.signals[result.signal] ?? 1);
    return result.status ?? 1;
  } catch (error) {
    stderr.write(`superweave: error: ${error.message}\n`);
    return 2;
  }
}

module.exports = { main };
