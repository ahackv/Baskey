const plannerOrigin='https://basketpilot.andrew-volovich.chatgpt.site';
window.addEventListener('message',async event=>{
 if(event.source!==window||event.origin!==plannerOrigin||event.data?.channel!=='basketpilot.request')return;
 const {action,offer,token}=event.data;
 if(typeof token!=='string'||token.length>80||!['hello','read','draft','review'].includes(action))return;
 const reply=data=>window.postMessage({channel:'basketpilot.response',token,...data},plannerOrigin);
 if(action==='hello'){reply({ready:true,cartReview:true});return;}
 try{const result=await chrome.runtime.sendMessage({action,offer});reply(result);}
 catch{reply({error:'Reconnect the BasketPilot browser helper.'});}
});
