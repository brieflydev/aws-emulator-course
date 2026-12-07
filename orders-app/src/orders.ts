import { randomUUID } from 'node:crypto';
import { GetCommand, PutCommand, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { db, s3, sns } from './clients.ts';
import { getResources } from './resources.ts';
import { PublishCommand } from '@aws-sdk/client-sns';

export interface Order {
  orderId: string;
  customer: string;
  item: string;
  amount: number;
  status: 'PENDING' | 'CONFIRMED';
  createdAt: string;
  receiptKey: string;
}

export interface NewOrder {
  customer: string;
  item: string;
  amount: number;
}

export async function placeOrder(input: NewOrder): Promise<Order> {
  const { tableName, bucketName, topicArn } = await getResources();
  const orderId = randomUUID();
  const order: Order = {
    orderId,
    ...input,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
    receiptKey: `receipts/${orderId}.json`,
  };

  await db.send(
    new PutCommand({
      TableName: tableName,
      Item: order,
      ConditionExpression: 'attribute_not_exists(orderId)',
    }),
  );

  await s3.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: order.receiptKey,
      Body: JSON.stringify(order, null, 2),
      ContentType: 'application/json',
    }),
  );

  await sns.send(
    new PublishCommand({
      TopicArn: topicArn,
      Message: JSON.stringify({ type: 'OrderPlaced', orderId, amount: order.amount }),
    }),
  );

  return order;
}

export async function getOrder(orderId: string): Promise<Order | undefined> {
  const { tableName } = await getResources();
  const { Item } = await db.send(new GetCommand({ TableName: tableName, Key: { orderId } }));
  return Item as Order | undefined;
}

export async function listOrders(): Promise<Order[]> {
  const { tableName } = await getResources();
  const { Items = [] } = await db.send(new ScanCommand({ TableName: tableName }));
  return (Items as Order[]).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getReceipt(order: Order): Promise<string> {
  const { bucketName } = await getResources();
  const { Body } = await s3.send(new GetObjectCommand({ Bucket: bucketName, Key: order.receiptKey }));
  return Body!.transformToString();
}

export async function confirmOrder(orderId: string): Promise<Order> {
  const { tableName } = await getResources();
  const { Attributes } = await db.send(
    new UpdateCommand({
      TableName: tableName,
      Key: { orderId },
      UpdateExpression: 'SET #status = :confirmed',
      ConditionExpression: '#status = :pending',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':confirmed': 'CONFIRMED', ':pending': 'PENDING' },
      ReturnValues: 'ALL_NEW',
    }),
  );
  return Attributes as Order;
}