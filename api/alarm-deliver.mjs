import { QueueClient } from "@vercel/queue";
import { cancelTopic, deliver } from "./_alarm-core.mjs";
import { queue } from "./_queue.mjs";

// Private: vercel.json connects this function to the "alarms" topic, and only the queue can call it.
const isCancelled = async (id) => (await queue.receive(cancelTopic(id), "deliver", () => {})).ok;

export const POST = new QueueClient({ region: "sin1" }).handleCallback(async (alarm) => { await deliver(alarm, isCancelled); }, {
  retry: (error, { deliveryCount }) => deliveryCount > 6 ? { acknowledge: true } : { afterSeconds: 5 * deliveryCount },
});
