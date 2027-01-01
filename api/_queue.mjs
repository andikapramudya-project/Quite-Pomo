import { PollingQueueClient } from "@vercel/queue";

// Messages can only be read back from the region they were sent to, so it is fixed here.
export const queue = new PollingQueueClient({ region: "sin1" });
