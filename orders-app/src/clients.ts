import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { SNSClient } from '@aws-sdk/client-sns';
import { SQSClient } from '@aws-sdk/client-sqs';
import { STSClient } from '@aws-sdk/client-sts';

export const dynamodb = new DynamoDBClient({});
export const db = DynamoDBDocumentClient.from(dynamodb);
export const s3 = new S3Client({});
export const sns = new SNSClient({});
export const sqs = new SQSClient({});
export const sts = new STSClient({});