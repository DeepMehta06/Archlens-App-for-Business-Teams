/** Generates the local signing key and JWKS file the Docker backends verify against. */
import { ensureLocalKeys, LOCAL_APP_ID } from '../src/adapters/local/fit';
import { LOCAL_DIR } from './local';

const { jwksPath } = ensureLocalKeys(LOCAL_DIR);
console.log(`Local JWKS: ${jwksPath}`);
console.log(`Local app id: ${LOCAL_APP_ID}`);
