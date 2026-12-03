import { ListTablesCommand } from '@aws-sdk/client-dynamodb';
import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { dynamodb, s3 } from './clients.ts';
import { getResources } from './resources.ts';

const { accountId, region } = await getResources();
console.log(`Account ${accountId} in ${region}, endpoint ${process.env.AWS_ENDPOINT_URL ?? 'AWS default'}`);

const { Buckets = [] } = await s3.send(new ListBucketsCommand({}));
const { TableNames = [] } = await dynamodb.send(new ListTablesCommand({}));
console.log('Buckets:', Buckets.map((bucket) => bucket.Name));
console.log('Tables:', TableNames);