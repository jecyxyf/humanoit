// Only the web host talks to the model provider. Do not display upstream
// errors, which can include private provider and account details.
const errors={
  unavailable:'Agent is unavailable. Contact the site administrator.',
  model:'This model is no longer available. Refresh the list and choose another model.',
  quota:'Too many requests. Please try again later.',
  tools:'Request rejected. Check tool support or turn off editor tools.',
  empty:'No models are available right now.',
  timeout:'The model service took too long to respond.',
  provider:'The model service is unavailable. Try again later.',
  size:'The conversation is too long. Start a new chat.'
}

export async function agentAPI(action,body,signal){
  let response,data
  try{
    response=await fetch('/agent/'+action,{
      method:'POST',redirect:'error',cache:'no-store',
      headers:{'X-Humanoit':'agent','Content-Type':'application/json'},
      signal:AbortSignal.any([signal,AbortSignal.timeout(action==='chat'?125000:25000)]),
      body:JSON.stringify(body)
    })
    data=await response.json()
  }catch{
    signal.throwIfAborted()
    throw Error(errors.provider)
  }
  if(!response.ok)throw Error(errors[data?.error]||errors.provider)
  return data
}
