import { handleRequest } from "./_alarm-core.mjs";
import { queue } from "./_queue.mjs";

const handler = (request) => handleRequest(request, queue.send);
export { handler as POST, handler as DELETE, handler as OPTIONS };
