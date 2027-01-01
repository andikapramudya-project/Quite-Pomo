const test = require("node:test");
const assert = require("node:assert/strict");

const core = import("../api/_alarm-core.mjs");
const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
const alarm = { id, endpoint: "https://fcm.googleapis.com/fcm/send/abc:123", authorization: "vapid t=aaa.bbb.ccc_-, k=BKey-_", delay: 1500 };
const request = (method, body) => new Request("https://example.test/api/alarm", { method, body: typeof body === "string" ? body : JSON.stringify(body) });

test("a session is queued until its end", async () => {
  const { handleRequest } = await core;
  const sent = [];
  const response = await handleRequest(request("POST", alarm), async (...args) => sent.push(args));
  assert.equal(response.status, 202);
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  const [topic, message, options] = sent[0];
  assert.equal(topic, "alarms");
  assert.equal(options.delaySeconds, 1500);
  assert.ok(options.retentionSeconds > options.delaySeconds);
  assert.ok(Math.abs(message.due - Date.now() - 1500000) < 1000);
});

test("only real push services and complete requests are accepted", async () => {
  const { handleRequest, validAlarm } = await core;
  const bad = [
    { endpoint: "http://fcm.googleapis.com/x" }, { endpoint: "https://169.254.169.254/" }, { endpoint: "https://fcm.googleapis.com.evil.test/" },
    { endpoint: "https://user@fcm.googleapis.com/" }, { endpoint: "https://fcm.googleapis.com:8443/" }, { endpoint: "nope" },
    { delay: -1 }, { delay: 1.5 }, { delay: 1e9 }, { delay: "5" }, { id: "x" }, { authorization: "Bearer x" }, { authorization: "vapid t=a\r\nX: y, k=b" },
  ];
  bad.forEach((change) => assert.equal(validAlarm({ ...alarm, ...change }), false, JSON.stringify(change)));
  ["https://web.push.apple.com/abc", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://sg2p.notify.windows.com/w/?token=x"]
    .forEach((endpoint) => assert.equal(validAlarm({ ...alarm, endpoint }), true, endpoint));
  const never = () => assert.fail("must not be queued");
  for (const body of [{ ...alarm, delay: -1 }, "{", "null"]) assert.equal((await handleRequest(request("POST", body), never)).status, 400);
  assert.equal((await handleRequest(request("DELETE", { id: "../x" }), never)).status, 400);
});

test("pausing leaves a note that stops the delivery", async () => {
  const { handleRequest, deliver, cancelTopic } = await core;
  const topics = new Set();
  await handleRequest(request("DELETE", { id }), async (topic) => topics.add(topic));
  const isCancelled = async (key) => topics.has(cancelTopic(key));
  const never = () => assert.fail("must not be pushed");
  assert.equal(await deliver({ ...alarm, due: Date.now() }, isCancelled, never), "cancelled");
  assert.equal(await deliver({ ...alarm, due: Date.now() - 3600000 }, async () => false, never), "late");
});

test("delivery retries only when it can still succeed", async () => {
  const { deliver } = await core;
  const due = { ...alarm, due: Date.now() };
  let call;
  assert.equal(await deliver(due, async () => false, async (...args) => { call = args; return new Response(null, { status: 201 }); }), "sent");
  assert.equal(call[0], alarm.endpoint);
  assert.equal(call[1].headers.Urgency, "high");
  assert.equal(await deliver(due, async () => false, async () => new Response(null, { status: 410 })), "refused");
  await assert.rejects(deliver(due, async () => false, async () => new Response(null, { status: 503 })), /503/);
});
