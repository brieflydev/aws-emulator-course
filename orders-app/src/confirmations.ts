import { DeleteMessageCommand, GetQueueUrlCommand, ReceiveMessageCommand } from '@aws-sdk/client-sqs';
import { sqs } from './clients.ts';
import { confirmOrder, type Order } from './orders.ts';
import { getResources } from './resources.ts';

interface OrderPlacedEvent {
  type: 'OrderPlaced';
  orderId: string;
  amount: number;
}

export async function processConfirmations(waitTimeSeconds = 10): Promise<Order[]> {
  const { queueName } = await getResources();
  const { QueueUrl } = await sqs.send(new GetQueueUrlCommand({ QueueName: queueName }));
  const { Messages = [] } = await sqs.send(
    new ReceiveMessageCommand({ QueueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: waitTimeSeconds }),
  );

  const confirmed: Order[] = [];
  for (const message of Messages) {
    const event = JSON.parse(message.Body!) as OrderPlacedEvent;
    confirmed.push(await confirmOrder(event.orderId));
    await sqs.send(new DeleteMessageCommand({ QueueUrl, ReceiptHandle: message.ReceiptHandle }));
  }
  return confirmed;
}