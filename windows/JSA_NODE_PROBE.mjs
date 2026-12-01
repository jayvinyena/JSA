// BUILD_MARKER: JSA_LOCAL_G3C2_V1_5_3_20261105 | native node actual execution probe
import process from 'node:process';
process.stdout.write(JSON.stringify({
  marker: 'JSA_NODE_EXECUTION_OK_V103',
  release: process.release?.name,
  version: process.version,
  execPath: process.execPath,
  electron: Boolean(process.versions?.electron),
  argv1: process.argv[1],
}) + '\n');
