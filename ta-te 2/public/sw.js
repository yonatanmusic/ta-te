self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let data={};
 try{data=event.data?event.data.json():{};}catch{data={body:event.data?.text?.()||''};}
 const title=String(data.title||'Ta-Te').slice(0,80);
 const body=String(data.body||'').slice(0,180);
 const url=typeof data.url==='string'&&data.url.startsWith('/')?data.url:'/education.html';
 event.waitUntil(self.registration.showNotification(title,{body,icon:'/icon-512.png?v=5',badge:'/icon-512.png?v=5',tag:String(data.tag||'ta-te'),data:{url},renotify:false}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||'/education.html',self.location.origin).href;
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
  for(const client of list){if(client.url.startsWith(self.location.origin)&&'focus'in client)return client.focus().then(()=>client.navigate?client.navigate(target):undefined);}
  return self.clients.openWindow(target);
 }));
});
