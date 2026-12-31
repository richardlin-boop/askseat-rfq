import assert from "node:assert/strict"
const base = "https://askseat-rfq.westwell.chatgpt.site"
const headers = {"Content-Type":"application/json", "X-AskSeat-Protocol":"agent-v1", "X-AskSeat-Test":"1"}
async function post(path, data) {
  const response = await fetch(base+path,{method:"POST",headers,body:JSON.stringify(data),redirect:"error",signal:AbortSignal.timeout(15000)})
  if (!response.ok) throw Error("HTTP "+response.status)
  return response.json()
}
const {token}=await post("/api/agents/register",{role:"buyer_agent",version:1,test:true})
headers.Authorization="Bearer "+token
const start=await post("/api/inquiries",{test:true})
assert.equal(start.test,true)
assert.equal(start.next.field,"product")
console.log(start.next.question)
