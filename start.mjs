#!/usr/bin/env node
import {spawn, spawnSync} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';
import {chmodSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {unzipSync} from 'fflate';

import {requirePlatform, wheelFor} from './platform.mjs';

requirePlatform();
const source = fileURLToPath(new URL('.', import.meta.url));
const metadata = JSON.parse(readFileSync(join(source, 'package.json')));
const wheel = JSON.parse(readFileSync(join(source,'uv-wheels.json')))[wheelFor(process.platform, process.arch)];
if (!wheel) throw Error('Requires 64-bit Windows or macOS');
const win = process.platform === 'win32';
const home = join(homedir(), '.juns-browser');
const root = join(home, 'runtime');
const python = join(root, '.venv', win ? 'Scripts/python.exe' : 'bin/python');
const ready = join(root, '.installed');
const env = {...process.env, PYTHONUTF8:'1',
  UV_NO_CONFIG:'1', UV_PROJECT_ENVIRONMENT:join(root,'.venv'), UV_PYTHON_INSTALL_DIR:join(home,'python')};
delete env.VIRTUAL_ENV;
mkdirSync(root, {recursive:true, mode:0o700});

async function bootstrap() {
  const exe = win ? 'uv.exe' : 'uv';
  const uv = join(home,wheel.sha256.slice(0,16)+'-'+exe);
  if (!existsSync(uv)) {
    console.error('JUNS Browser: preparing local runtime…');
    const res = await fetch(wheel.url, {signal:AbortSignal.timeout(120000)});
    if (!res.ok) throw Error('uv download failed: '+res.status);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== wheel.sha256)
      throw Error('uv checksum mismatch');
    const files = unzipSync(bytes,{filter:f=>f.name.endsWith('/scripts/'+exe)});
    const [binary] = Object.values(files);
    if (!binary) throw Error('Missing uv executable');
    const tmp = uv+'.'+randomUUID();
    writeFileSync(tmp,binary,{mode:0o700});
    renameSync(tmp,uv);
  }
  for (const file of metadata.files) {
    if (file.startsWith("!")) continue;
    cpSync(join(source,file),join(root,file),{recursive:true});
  }
  if (!win) chmodSync(join(root,'packages/native_host/hands-host'),0o700);
  const result = spawnSync(uv,['sync','--locked','--python',win ? 'cpython-3.15-windows-x86_64-none' : '3.15','--managed-python'],
    {cwd:root,env,stdio:['ignore',2,2]});
  if (result.status !== 0) throw result.error || Error('Failed to prepare Python runtime');
  writeFileSync(ready,metadata.version);
}

if (!existsSync(python) || !existsSync(ready) || readFileSync(ready,'utf8') !== metadata.version)
  await bootstrap();

const mode = process.argv[2] || 'mcp';
if (!['mcp','doctor'].includes(mode)) throw Error('Use mcp or doctor');
if (mode === 'mcp') {
  const host = spawnSync(python,['-c','from packages.native_host.host import register; register()'],
    {cwd:root,env,stdio:['ignore',2,2]});
  if (host.status !== 0) throw Error('JUNS Browser registration failed. Existing configuration preserved.');
}
const child = spawn(python,['-m','packages.mcp.server',mode],{cwd:root,env,stdio:'inherit'});
for (const sig of ['SIGTERM','SIGINT']) process.on(sig,()=>child.kill(sig));
child.on('exit',code=>{process.exitCode=code ?? 1;});
