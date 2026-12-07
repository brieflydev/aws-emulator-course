import { CreateTableCommand, DescribeTableCommand, waitUntilTableExists } from '@aws-sdk/client-dynamodb';
import { CreateBucketCommand } from '@aws-sdk/client-s3';
import { CreateTopicCommand, SubscribeCommand } from '@aws-sdk/client-sns';
import { CreateQueueCommand, GetQueueAttributesCommand, SetQueueAttributesCommand } from '@aws-sdk/client-sqs';
import { dynamodb, s3, sns, sqs } from './clients.ts';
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

  const { TopicArn } = await sns.send(new CreateTopicCommand({ Name: r.topicName }));
  const { QueueUrl } = await sqs.send(new CreateQueueCommand({ QueueName: r.queueName }));
  const { Attributes } = await sqs.send(
    new GetQueueAttributesCommand({ QueueUrl, AttributeNames: ['QueueArn'] }),
  );
  const queueArn = Attributes!.QueueArn!;

  const policy = {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Service: 'sns.amazonaws.com' },
        Action: 'sqs:SendMessage',
        Resource: queueArn,
        Condition: { ArnEquals: { 'aws:SourceArn': TopicArn } },
      },
    ],
  };
  await sqs.send(new SetQueueAttributesCommand({ QueueUrl, Attributes: { Policy: JSON.stringify(policy) } }));

  await sns.send(
    new SubscribeCommand({
      TopicArn,
      Protocol: 'sqs',
      Endpoint: queueArn,
      Attributes: { RawMessageDelivery: 'true' },
    }),
  );

  console.log(`Account ${r.accountId} in ${r.region}`);
  console.log(`  table   ${r.tableName}`);
  console.log(`  bucket  ${r.bucketName}`);
  console.log(`  topic   ${TopicArn}`);
  console.log(`  queue   ${QueueUrl}`);
}

if (process.argv[1] === import.meta.filename) {
  await setup();
}