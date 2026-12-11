import { DeleteTableCommand } from '@aws-sdk/client-dynamodb';
import { DeleteBucketCommand, DeleteObjectsCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { DeleteTopicCommand, ListSubscriptionsByTopicCommand, UnsubscribeCommand } from '@aws-sdk/client-sns';
import { DeleteQueueCommand, GetQueueUrlCommand } from '@aws-sdk/client-sqs';
import { dynamodb, s3, sns, sqs } from './clients.ts';
import { getResources } from './resources.ts';

const r = await getResources();
console.log(`Deleting the orders app from account ${r.accountId} in ${r.region}`);

const { Subscriptions = [] } = await sns.send(
  new ListSubscriptionsByTopicCommand({ TopicArn: r.topicArn }),
);
for (const { SubscriptionArn } of Subscriptions) {
  await sns.send(new UnsubscribeCommand({ SubscriptionArn }));
}
await sns.send(new DeleteTopicCommand({ TopicArn: r.topicArn }));

const { QueueUrl } = await sqs.send(new GetQueueUrlCommand({ QueueName: r.queueName }));
await sqs.send(new DeleteQueueCommand({ QueueUrl }));

const { Contents = [] } = await s3.send(
  new ListObjectsV2Command({ Bucket: r.bucketName }),
);
if (Contents.length > 0) {
  await s3.send(
    new DeleteObjectsCommand({
      Bucket: r.bucketName,
      Delete: { Objects: Contents.map(({ Key }) => ({ Key })) },
    }),
  );
}
await s3.send(new DeleteBucketCommand({ Bucket: r.bucketName }));

await dynamodb.send(new DeleteTableCommand({ TableName: r.tableName }));
console.log('Done');