// Summarizes the scores.json.gz file published with each AWS Emulator release.
// Usage: node fidelity-scores.ts scores.json.gz dynamodb s3 sqs sns
//        node fidelity-scores.ts scores.json.gz cloudwatchlogs --failing=metric-filter

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

interface Unit {
  unitId: string;
  outcome: 'pass' | 'fail' | 'skipped';
  services: string[];
  detail?: { actual?: { errorCode?: string } };
}

interface Report {
  commit: string;
  units: Unit[];
}

const [file, ...args] = process.argv.slice(2);
const failingFilter = args.find((arg) => arg.startsWith('--failing'))?.split('=')[1] ?? '';
const showFailing = args.some((arg) => arg.startsWith('--failing'));
const wanted = args.filter((arg) => !arg.startsWith('--'));

const report = JSON.parse(gunzipSync(readFileSync(file)).toString()) as Report;
const namespace = (shape: string) => shape.slice('com.amazonaws.'.length, shape.indexOf('#'));
console.log(`Emulator commit ${report.commit.slice(0, 7)}, ${report.units.length} fidelity tests\n`);

for (const service of wanted) {
  const own = report.units.filter((u) => u.services.length === 1 && namespace(u.services[0]) === service);
  const passed = own.filter((u) => u.outcome === 'pass').length;
  const failing = own.filter((u) => u.outcome === 'fail');
  const notImplemented = failing.filter((u) => u.detail?.actual?.errorCode === 'NotImplemented').length;
  const percent = own.length ? ((passed / own.length) * 100).toFixed(1) : '0.0';
  console.log(`${service.padEnd(24)} ${passed} of ${own.length} pass (${percent}%), ${notImplemented} fail with 501`);

  if (showFailing) {
    const matches = failing.filter((u) => u.unitId.toLowerCase().includes(failingFilter.toLowerCase()));
    for (const unit of matches.slice(0, 20)) console.log(`  failing: ${unit.unitId}`);
    if (matches.length > 20) console.log(`  ...and ${matches.length - 20} more`);
  }
}