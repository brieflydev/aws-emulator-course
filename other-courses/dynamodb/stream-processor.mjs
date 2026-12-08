import {
  DynamoDBStreamsClient,
  DescribeStreamCommand,
  GetShardIteratorCommand,
  GetRecordsCommand,
} from '@aws-sdk/client-dynamodb-streams';
import { DynamoDBClient, DescribeTableCommand } from '@aws-sdk/client-dynamodb';

const dynamoClient = new DynamoDBClient();
const streamsClient = new DynamoDBStreamsClient();

const TABLE_NAME = 'Users';

async function getStreamArn() {
  try {
    const command = new DescribeTableCommand({ TableName: TABLE_NAME });
    const response = await dynamoClient.send(command);
    return response.Table.LatestStreamArn;
  } catch (error) {
    console.error('Error getting stream ARN:', error.message);
    return null;
  }
}

function processRecord(record) {
  try {
    const eventName = record.eventName;
    const keys = record.dynamodb.Keys;

    console.log('\n--- Stream Record ---');
    console.log('Event:', eventName);
    console.log('User ID:', keys.userId?.S || keys.userId);

    if (eventName === 'INSERT') {
      const newImage = record.dynamodb.NewImage;
      console.log('New user created:', newImage?.name?.S || '(enable New image in stream settings)');
      console.log('Email:', newImage?.email?.S || 'N/A');
    } else if (eventName === 'MODIFY') {
      const oldImage = record.dynamodb.OldImage;
      const newImage = record.dynamodb.NewImage;
      console.log('User modified');
      console.log('Old email:', oldImage?.email?.S);
      console.log('New email:', newImage?.email?.S);
      console.log('Old age:', oldImage?.age?.N);
      console.log('New age:', newImage?.age?.N);
    } else if (eventName === 'REMOVE') {
      const oldImage = record.dynamodb.OldImage;
      console.log('User deleted:', oldImage?.name?.S || '(enable Old image in stream settings)');
    }
  } catch (error) {
    console.error('Error processing record:', error.message);
  }
}

async function pollShard(streamArn, shardId) {
  const iteratorCommand = new GetShardIteratorCommand({
    StreamArn: streamArn,
    ShardId: shardId,
    ShardIteratorType: 'LATEST',
  });

  const iteratorResponse = await streamsClient.send(iteratorCommand);
  let shardIterator = iteratorResponse.ShardIterator;

  if (!shardIterator) {
    console.error(`Shard ${shardId}: no iterator returned (shard may be closed)`);
    return;
  }

  console.log(`Polling shard ${shardId}...`);

  let pollCount = 0;

  while (shardIterator) {
    const recordsCommand = new GetRecordsCommand({ ShardIterator: shardIterator });
    const recordsResponse = await streamsClient.send(recordsCommand);

    const records = recordsResponse.Records || [];

    for (const record of records) {
      processRecord(record);
    }

    shardIterator = recordsResponse.NextShardIterator;
    pollCount++;

    if (pollCount % 10 === 0) {
      console.log(`Shard ${shardId}: still listening (${pollCount} polls, last batch: ${records.length} record(s))`);
    }

    if (!shardIterator) {
      console.log(`Shard ${shardId}: closed, stopping this shard`);
      break;
    }

    await new Promise(resolve => setTimeout(resolve, 1000));
  }
}

async function pollStream() {
  const streamArn = await getStreamArn();
  if (!streamArn) {
    console.error('No stream ARN found. Is DynamoDB Streams enabled on the Users table?');
    return;
  }

  console.log('Stream ARN:', streamArn);

  try {
    const describeCommand = new DescribeStreamCommand({ StreamArn: streamArn });
    const streamDescription = await streamsClient.send(describeCommand);

    const shards = streamDescription.StreamDescription.Shards || [];
    const openShards = shards.filter(shard => !shard.SequenceNumberRange?.EndingSequenceNumber);

    console.log(`Found ${shards.length} shard(s), ${openShards.length} open`);

    if (openShards.length === 0) {
      console.error('No open shards to poll');
      return;
    }

    console.log('\nListening for changes (make some changes in another terminal)...');
    console.log('Press Ctrl+C to stop\n');

    await Promise.all(openShards.map(shard => pollShard(streamArn, shard.ShardId)));
  } catch (error) {
    console.error('Error polling stream:', error.message);
  }
}

pollStream().catch(error => {
  console.error('Unhandled error:', error.message);
});
