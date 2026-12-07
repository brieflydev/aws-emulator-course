import { CreateTableCommand, DescribeTableCommand, waitUntilTableExists } from '@aws-sdk/client-dynamodb';
import { CreateBucketCommand } from '@aws-sdk/client-s3';
import { dynamodb, s3 } from './clients.ts';
import { getResources } from './resources.ts';

export async function setup(): Promise<void> {
  const r = await getResources();

  try {
    await dynamodb.send(new DescribeTableCommand({ TableName: r.tableName }));
  } catch (error) {
    if ((error as Error).name !== 'ResourceNotFoundException') throw error;
    await dynamodb.send(
      new CreateTableCommand({
        TableName: r.tableName,
        AttributeDefinitions: [{ AttributeName: 'orderId', AttributeType: 'S' }],
        KeySchema: [{ AttributeName: 'orderId', KeyType: 'HASH' }],
        BillingMode: 'PAY_PER_REQUEST',
      }),
    );
    await waitUntilTableExists({ client: dynamodb, maxWaitTime: 120 }, { TableName: r.tableName });
  }

  try {
    await s3.send(new CreateBucketCommand({ Bucket: r.bucketName }));
  } catch (error) {
    if ((error as Error).name !== 'BucketAlreadyOwnedByYou') throw error;
  }

  console.log(`Account ${r.accountId} in ${r.region}`);
  console.log(`  table   ${r.tableName}`);
  console.log(`  bucket  ${r.bucketName}`);
}

if (process.argv[1] === import.meta.filename) {
  await setup();
}