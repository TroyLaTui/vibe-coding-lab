import { resolve } from 'path';
import { config } from 'dotenv';

// Both src/config and dist/config are three levels below the repository root.
config({ path: resolve(__dirname, '../../../.env') });
