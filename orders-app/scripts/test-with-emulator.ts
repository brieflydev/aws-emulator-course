import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { request } from 'node:https';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const port = process.env.TEST_EMULATOR_PORT ?? '9400';
const dir = join(homedir(), '.aws', 'emulator', port);
const caFile = join(dir, 'ca.pem');
const containerName = `aws-emulator-${port}`;
const native = spawnSync('aws-emulator', ['-v']).status === 0;

console.log(`Test emulator: port ${port}, ${native ? 'Linux package' : 'Docker'}`);
const emulator = native
  ? spawn('aws-emulator', ['-p', port, '-t', 'off', '--idle-timeout', '900'], { stdio: 'ignore' })
  : startContainer();

function startContainer() {
  mkdirSync(dir, { recursive: true });
  const { uid, gid } = userInfo();
  return spawn(
    'docker',
    [
      'run', '--rm', '--name', containerName,
      ...(process.platform === 'linux' ? ['--user', `${uid}:${gid}`] : []),
      '--memory=2g', '--memory-swap=2g',
      '-p', `127.0.0.1:${port}:${port}`,
      '-e', 'EMULATOR_TELEMETRY=off',
      '-v', `${dir}:/home/emulator/.aws/emulator/${port}`,
      'aws-emulator', '-p', port, '--idle-timeout', '900',
    ],
    { stdio: 'ignore' },
  );
}

function healthy(): Promise<boolean> {
  if (!existsSync(caFile)) return Promise.resolve(false);
  return new Promise((resolve) => {
    request(`https://127.0.0.1:${port}/__admin/health`, { ca: readFileSync(caFile) }, (res) =>
      resolve(res.statusCode === 200),
    )
      .on('error', () => resolve(false))
      .end();
  });
}

function stop() {
  if (native) emulator.kill('SIGTERM');
  else spawnSync('docker', ['stop', containerName], { stdio: 'ignore' });
}

let ready = false;
for (let i = 0; i < 60 && !ready; i++) {
  await sleep(500);
  ready = await healthy();
}
if (!ready) {
  stop();
  throw new Error(`The emulator on port ${port} did not become healthy`);
}

const env: NodeJS.ProcessEnv = {
  ...process.env,
  AWS_ENDPOINT_URL: `https://127.0.0.1:${port}`,
  AWS_SHARED_CREDENTIALS_FILE: join(dir, 'emulator_credentials'),
  AWS_CONFIG_FILE: join(dir, 'config'),
  AWS_CA_BUNDLE: caFile,
  NODE_EXTRA_CA_CERTS: caFile,
  AWS_EC2_METADATA_DISABLED: 'true',
  AWS_DISABLE_HOST_PREFIX_INJECTION: 'true',
  AWS_REGION: 'us-east-1',
  AWS_DEFAULT_REGION: 'us-east-1',
};
for (const name of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'AWS_PROFILE', 'AWS_DEFAULT_PROFILE']) {
  delete env[name];
}

const result = spawnSync(process.execPath, ['--test', 'tests/**/*.test.ts'], { stdio: 'inherit', env });
stop();
process.exitCode = result.status ?? 1;