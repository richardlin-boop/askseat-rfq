// Node 20+. Zero dependencies. Always test-only, never prints a token or contextId.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"

const origin = "https://askseat-rfq.westwell.chatgpt.site"
async function request(url, body, headers = {}) {
  const to = new URL(url, origin)
  assert.equal(to.origin, origin)
  assert(!to.username && !to.password)
  const res = await fetch(to, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-AskSeat-Test": "1", ...headers },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000), redirect: "error"
  })
  if (!res.ok) throw Error("HTTP " + res.status + " on " + to.pathname)
  return res.json()
}

const card = await request("/.well-known/agent-card.json")
const endpoint = card.supportedInterfaces.find(i => i.protocolVersion === "1.0" && i.protocolBinding === "JSONRPC")
assert.equal(endpoint.url, origin + "/a2a")
let token, contextId
async function send(data) {
  const message = { role: "ROLE_USER", messageId: randomUUID(), contextId, parts: [{ data }] }
  const rpc = { jsonrpc: "2.0", id: randomUUID(), method: "SendMessage", params: { message } }
  const reply = await request(endpoint.url, rpc, {
    "A2A-Version": "1.0", ...(token && { Authorization: "Bearer " + token })
  })
  if (reply.error) throw Error("RPC error " + reply.error.code)
  assert(reply.id === rpc.id)
  const answer = reply.result.message
  const value = answer.parts.find(p => p.data).data
  if (token) {
    assert(value.test === true && answer.contextId && answer.contextId === value.thread)
    assert(!contextId || answer.contextId === contextId)
    contextId = answer.contextId
  }
  return value
}

const { registration } = await send({ action: "help" })
assert.equal(registration.url, origin + "/api/agents/register")
assert.deepEqual(registration.body, { role: "buyer_agent", version: 1, test: true })
assert.equal(registration.headers["X-AskSeat-Protocol"], "agent-v1")
const client = await request(registration.url, registration.body, { "X-AskSeat-Protocol": "agent-v1" })
assert(client.token)
token = client.token
const start = await send({ test: true, language: "en" })
assert.equal(start.next.field, "product")
const next = await send({ revision: start.revision, product: "[TEST ONLY] Buyer-defined item" })
assert.equal(next.next.field, "qty")
const fields = {
  qty: "500 units", requirements: "Test specification", destination: "US", delivery: "Within 45 days",
  terms: "USD, FOB", packing: "Quote separately", compliance: "unknown"
}
const pending = await send({ revision: next.revision, fields })
assert.equal(pending.stage, "buyer_input_needed")
assert.deepEqual(pending.unresolved, ["compliance"])
const resumed = await send({ action: "resume" })
assert.equal(resumed.revision, pending.revision)
const done = await send({ revision: resumed.revision, fields: { compliance: "Test report per sample specification" } })
assert.equal(done.stage, "brief_ready")
assert.equal(done.next, null)
console.log("A2A test passed: discovery, registration, product question, follow-up, resume, complete. No live RFQ.")
