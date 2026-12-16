"""macOS integration check with real MCP processes and a simulated Chrome peer.
Pass the disposable HOME used for doctor on all three local tarballs.
"""
from pathlib import Path
import json
import os
import select
import struct
import subprocess
import sys
import tempfile
import time


def start(args, root, env):
    return subprocess.Popen(args, cwd=root, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE)


def send(proc, method, params, number=None):
    req = dict(jsonrpc='2.0', method=method, params=params)
    if number is not None:
        req['id'] = number
    proc.stdin.write(json.dumps(req).encode()+b'\n')
    proc.stdin.flush()


def receive(proc):
    assert select.select([proc.stdout], [], [], 15)[0], 'No MCP reply'
    return json.loads(proc.stdout.readline())['result']


def result(proc):
    response = receive(proc)
    assert not response['isError'], response
    return json.loads(response['content'][0]['text'])


def main(home):
    assert sys.platform == 'darwin' and home.resolve() != Path.home().resolve()
    assert home.resolve().is_relative_to(Path('/tmp').resolve())
    root = home / '.juns-browser/runtime'
    procs = []
    with tempfile.TemporaryDirectory(dir='/tmp') as tmp:
        env = dict(os.environ, HOME=tmp, PYTHONNOUSERSITE='1')
        try:
            host = start([root/'packages/native_host/hands-host'], root, env)
            procs.append(host)
            sock = Path(tmp)/'.juns-browser/hands.sock'
            for _ in range(100):
                if sock.is_socket():
                    break
                time.sleep(.05)
            assert sock.is_socket()
            for product, scope, tool in [('browser','browser','browser_tabs'),
                                          ('flow','flow','flow_inspect'),
                                          ('flow-music','music','music_inspect')]:
                base = home / ('.juns-'+product) / 'runtime'
                args = ['-m','packages.mcp.server'] if scope=='browser' else ['juns_'+product.replace('-','_')+'.py']
                proc = start([base/'.venv/bin/python', *args, 'mcp'], base, env)
                procs.append(proc)
                send(proc,'initialize',dict(protocolVersion='2025-03-26',capabilities={},
                     clientInfo=dict(name='local-smoke',version='1')),1)
                info = receive(proc)
                send(proc,'notifications/initialized',{})
                send(proc,'tools/list',{},2)
                tools = receive(proc)['tools']
                assert tool in {t['name'] for t in tools}
                send(proc,'tools/call',dict(name=tool,arguments={}),3)
                assert select.select([host.stdout], [], [], 5)[0], 'Client did not reach shared host'
                size, = struct.unpack('=I',host.stdout.read(4))
                msg = json.loads(host.stdout.read(size))
                assert (msg['scope'],msg['protocol'],msg['op']) == (scope,1,'tabs' if scope=='browser' else 'inspect')
                reply = json.dumps(dict(id=msg['id'],reply={'received':scope})).encode()
                host.stdin.write(struct.pack('=I',len(reply))+reply)
                host.stdin.flush()
                assert result(proc)['received']==scope
                print(info['serverInfo']['name'],len(tools),scope,'OK')
            host.stdin.close()
            assert host.wait(timeout=5)==0
            send(proc,'tools/call',dict(name=tool,arguments={}),4)
            assert 'error' in result(proc)
            print('Disconnect OK')
        finally:
            for proc in procs:
                proc.stdin.close()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()


if __name__ == '__main__':
    main(Path(sys.argv[1]))
