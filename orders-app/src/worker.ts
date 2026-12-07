import { processConfirmations } from './confirmations.ts';

console.log('Waiting for OrderPlaced events (Ctrl+C to stop)');
while (true) {
  for (const order of await processConfirmations()) {
    console.log(`Confirmed order ${order.orderId} for ${order.customer}`);
  }
}