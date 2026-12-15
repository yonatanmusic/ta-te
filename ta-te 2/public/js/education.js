import { CELLS, slots, WORDS } from './rhythm.js';
const root=document.querySelector('#education-root');
const el=(tag,attrs={},...children)=>{
  const node=document.createElement(tag);
  for(const [key,value] of Object.entries(attrs||{})){
    if(key==='className')node.className=value;
    else if(key.startsWith('on')&&typeof value==='function')node.addEventListener(key.slice(2).toLowerCase(),value);
    else if(value!==undefined&&value!==null)node.setAttribute(key,String(value));
  }
  for(const child of children.flat()) if(child!==null&&child!==undefined) node.append(child instanceof Node?child:document.createTextNode(String(child)));
  return node;
};
const card=(title,...children)=>el('section',{className:'education-card'},el('h2',{},title),...children);
const field=(label,input)=>el('label',{},label,input);
const input=(name,placeholder,type='text')=>el('input',{name,placeholder,type,required:true});
const action=(label,fn,kind='button')=>el('button',{type:kind,className:'education-button',onclick:fn},label);
const rhythmLabel=id=>slots(id).map(slot=>WORDS.en[slot.key]??String(slot.key)).filter(Boolean).join(' · ');
const rhythmCellLabel=id=>id+' — '+rhythmLabel(id);
async function api(path,data){
  const r=await fetch(path,{method:data?'POST':'GET',credentials:'same-origin',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
  const payload=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(payload.error||'request_failed');
  return payload;
}
const errorMessage={
 not_signed_in:'Please sign in first, then open Education again.',
 owner_access_required:'This area is only available to an Owner.',
 already_owner:'That account is already an Owner.',
 account_not_found:'No account with that username was found.',
 last_owner_required:'At least one Owner must remain.',
 owner_not_found:'That account is not an Owner.',
 teacher_access_required:'Teacher permission is required.',
 application_pending:'You already have a pending teacher application.',
 application_cooldown:'Please wait before submitting another teacher application.',
 application_rate_limited:'You have submitted the maximum number of applications recently.',
 join_request_pending:'Your request is already pending.',
 already_in_class:'You are already in this class.',
 join_request_rate_limited:'You have reached the daily class-request limit.',
 join_request_cooldown:'Please wait before requesting this class again.',
 class_not_found_or_closed:'That class code is invalid or the class is closed.',
 assignment_invalid:'Please check the rhythm, meter, level, and assignment settings.',
 username_invalid:'Enter a valid username (3–20 letters, numbers, _ or -).'
};
function fail(error){return errorMessage[error.message]||error.message.replaceAll('_',' ');}
function statusBox(message){return el('p',{className:'education-notice','aria-live':'polite'},message);}
function renderClasses(classes,isTeacher){
 const wrap=el('div',{className:'education-list'});
 for(const c of classes){
   const item=el('div',{className:'education-row'},el('div',{},el('strong',{},c.name),el('div',{className:'education-muted'},isTeacher?c.students+' students · '+c.pending+' pending':c.status)));
   if(isTeacher)item.append(action('Manage',()=>loadClass(c.id)));
   wrap.append(item);
 }
 return wrap;
}
let current=null;
async function load(){
 root.replaceChildren(el('p',{},'Loading your education workspace…'));
 try{
  const me=await api('/api/education/me');
  current=me;
  const header=el('div',{className:'education-header'},el('div',{},el('h1',{},me.isOwner?'Owner dashboard':'Education'),el('p',{className:'education-muted'},'Classes, teaching permissions, and rhythm practice.')),el('a',{href:'/',className:'education-button'},'← Back to Ta-Te'));
  const sections=[header];
  if(me.isOwner){
   const owner=await api('/api/owner/overview');
   const ownersData=await api('/api/owner/owners');
   const ownerManagement=card('Owner management',el('p',{className:'education-muted'},'Owners can administer the entire site. Promote only accounts you trust; the final Owner cannot be removed.'));
   for(const o of ownersData.owners){
    ownerManagement.append(el('div',{className:'education-row'},
     el('div',{},el('strong',{},o.displayName+' (@'+o.username+')'),el('p',{className:'education-muted'},o.isCurrent?'Your account':'Owner since '+new Date(o.grantedAt).toLocaleDateString())),
     action(o.isCurrent?'Leave Owner role':'Remove Owner',async()=>{
      if(!confirm(o.isCurrent?'Give up your Owner role? Another Owner must remain.':'Remove Owner permissions from this account?'))return;
      try{await api('/api/owner/owners/'+o.id,{action:'revoke'});load();}catch(err){ownerManagement.append(statusBox(fail(err)));}
     })));
   }
   const promoteUsername=input('ownerUsername','Existing account username');
   const promoteForm=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();try{await api('/api/owner/owners',{username:promoteUsername.value});load();}catch(err){ownerManagement.append(statusBox(fail(err)));}}},field('Promote an existing account',promoteUsername),action('Grant Owner status',()=>{},'submit'));
   ownerManagement.append(promoteForm);
   const notification=await api('/api/owner/notifications');
   const notificationCard=card('Push notifications for teacher requests',
    el('p',{className:'education-muted'},'Subscribe to this randomly generated ntfy topic. Notifications contain no student names or application details.'),
    el('code',{},notification.topic),
    el('a',{href:notification.subscribeUrl,target:'_blank',rel:'noopener noreferrer',className:'education-button'},'Open ntfy topic'),
    action('Copy topic',async()=>{try{await navigator.clipboard.writeText(notification.topic);notificationCard.append(statusBox('Topic copied. Subscribe to it in the ntfy app.'));}catch{notificationCard.append(statusBox('Copy was unavailable. Select the topic text above.'));}})
   );
   const apps=card('Teacher applications',el('p',{className:'education-muted'},'Only you can see these applications and their pending count.'));
   if(!owner.applications.length)apps.append(el('p',{},'No pending applications.'));
   for(const a of owner.applications){
    const row=el('div',{className:'education-row'},el('div',{},el('strong',{},a.username),el('p',{className:'education-muted'},a.message||'No message supplied'),el('small',{className:'education-muted'},new Date(a.created_at).toLocaleString())),el('div',{className:'education-actions'},action('Approve',async()=>{await api('/api/owner/teacher-applications/'+a.id,{decision:'approve'});load();}),action('Decline',async()=>{await api('/api/owner/teacher-applications/'+a.id,{decision:'decline'});load();})));
    apps.append(row);
   }
   const users=card('All app users',el('p',{className:'education-muted'},owner.users.length+' accounts · '+owner.classCount+' classes'));
   const table=el('table',{},el('thead',{},el('tr',{},...['Student','Level','Stages','Rhythm points','Teacher','Owner'].map(x=>el('th',{},x)))));
   const tbody=el('tbody');
   for(const u of owner.users)tbody.append(el('tr',{},el('td',{},u.displayName+' (@'+u.username+')'),el('td',{},u.level),el('td',{},u.completedStages),el('td',{},u.rhythmPoints),el('td',{},u.isTeacher?'Yes':'No'),el('td',{},u.isOwner?'Yes':'No')));
   table.append(tbody);users.append(table);
   sections.push(el('div',{className:'education-grid'},apps,users));
   sections.push(el('div',{className:'education-grid'},ownerManagement,notificationCard));
  }
  if(me.isTeacher){
   const create=card('Create a class');
   const name=input('name','Class name'),description=el('textarea',{name:'description',rows:'2',placeholder:'Optional description'});
   const form=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();const b=new FormData(form);try{const r=await api('/api/classes',{name:b.get('name'),description:b.get('description')});create.replaceChildren(el('h2',{},'Class created'),el('p',{},'Share this one-time join code with your students:'),el('span',{className:'education-code'},r.class.joinCode),el('p',{className:'education-muted'},'Copy it now; the stored version is not recoverable.'));}catch(err){create.append(statusBox(fail(err)));}}},field('Name',name),field('Description',description),action('Create class',()=>{},'submit'));
   create.append(form);
   const classes=card('My classes',renderClasses(me.teacherClasses,true));
   sections.push(el('div',{className:'education-grid'},create,classes));
   const invites=await api('/api/education/teacher-invitations').catch(()=>({invitations:[]}));
   if(invites.invitations.length){
    const incoming=card('Co-teacher invitations');
    for(const invitation of invites.invitations)incoming.append(el('div',{className:'education-row'},el('span',{},invitation.className+' · invited by '+invitation.invitedBy),el('div',{className:'education-actions'},action('Accept',async()=>{await api('/api/education/teacher-invitations/'+invitation.id,{decision:'accept'});load();}),action('Decline',async()=>{await api('/api/education/teacher-invitations/'+invitation.id,{decision:'decline'});load();}))));
    sections.push(incoming);
   }
  }
  if(!me.isTeacher&&!me.isOwner){
   const apply=card('Apply to become a teacher');
   if(me.application?.status==='pending')apply.append(statusBox('Your application is awaiting the site owner’s review. You do not need to submit it again.'));
   else if(me.application?.status==='approved')apply.append(statusBox('Your teacher permission is active. Refresh this page.'));
   else{
    const message=el('textarea',{name:'message',rows:'3',maxlength:'500',placeholder:'Briefly explain why you would like to teach.'});
    const form=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();try{await api('/api/education/teacher-applications',{message:message.value});load();}catch(err){apply.append(statusBox(fail(err)));}}},field('Message to the site owner (optional)',message),action('Send teacher application',()=>{},'submit'));
    apply.append(form);
   }
   sections.push(apply);
  }
  const join=card('Join a class');
  const code=input('code','8-character class code');
  const joinForm=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();try{const r=await api('/api/classes/join',{code:code.value});join.append(statusBox('Request sent to '+r.request.className+'. The class teacher will review it.'));}catch(err){join.append(statusBox(fail(err)));}}},field('Class code',code),action('Request to join',()=>{},'submit'));
  join.append(el('p',{className:'education-muted'},'Ask your teacher for the class code. Your request is sent only to the teachers of that class; it does not notify other students.'),joinForm);
  const my=card('My classes as a student',renderClasses(me.studentClasses,false));
  const assigned=card('Rhythm assignments');
  let assignmentCount=0;
  for(const membership of me.studentClasses.filter(x=>x.status==='active')){
   try{
    const list=await api('/api/classes/'+membership.id+'/assignments');
    for(const a of list.assignments){
     assignmentCount++;
     assigned.append(el('div',{className:'education-row'},
      el('div',{},el('strong',{},a.title),
        el('p',{className:'education-muted'},membership.name+' · Level '+a.level+' · '+a.meter+' · '+a.bars+' bar(s)'),
        el('p',{},a.instructions||''),
        el('p',{className:'education-muted'},'Rhythm: '+a.pattern.map(rhythmCellLabel).join('  |  ')+' · Goal: '+a.target_successes+' successful repetitions'))));
    }
   }catch{}
  }
  if(!assignmentCount)assigned.append(el('p',{className:'education-muted'},'No active rhythm assignments yet.'));
  sections.push(el('div',{className:'education-grid'},join,my,assigned));
  root.replaceChildren(...sections);
 }catch(err){root.replaceChildren(el('h1',{},'Education'),statusBox(fail(err)),el('a',{href:'/'},'Back to Ta-Te'));}
}
async function loadClass(id){
 try{
  const data=await api('/api/classes/'+id);
  const panel=el('section',{className:'education-card'},el('div',{className:'education-header'},el('h2',{},data.class.name),action('Back',load)));
  panel.append(el('p',{className:'education-muted'},data.class.description||''));
  panel.append(el('h3',{},'Teachers'));
  panel.append(el('p',{className:'education-muted'},(data.coTeachers||[]).map(t=>'@'+t.username).join(', ')||'No teachers listed.'));
  const coName=input('teacherUsername','Existing teacher username');
  const coForm=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();try{await api('/api/classes/'+id+'/teachers',{username:coName.value});panel.append(statusBox('Invitation sent. The other teacher must accept it.'));coName.value='';}catch(err){panel.append(statusBox(fail(err)));}}},field('Invite another approved teacher',coName),action('Invite co-teacher',()=>{},'submit'));
  panel.append(coForm);
  if(data.pending.length){
   panel.append(el('h3',{},'Join requests'));
   for(const p of data.pending)panel.append(el('div',{className:'education-row'},el('span',{},p.username),el('div',{className:'education-actions'},action('Approve',async()=>{await api('/api/classes/'+id+'/requests',{requestId:p.id,decision:'approve'});loadClass(id);}),action('Decline',async()=>{await api('/api/classes/'+id+'/requests',{requestId:p.id,decision:'decline'});loadClass(id);}))));
  }
  panel.append(el('h3',{},'Students'));
  const table=el('table',{},el('thead',{},el('tr',{},...['Student','Level','Completed stages','Rhythm points'].map(x=>el('th',{},x)))));
  const tbody=el('tbody');for(const s of data.students)tbody.append(el('tr',{},el('td',{},s.displayName+' (@'+s.username+')'),el('td',{},s.level),el('td',{},s.completedStages),el('td',{},s.rhythmPoints)));
  table.append(tbody);panel.append(table);
  const assignment=card('Create a rhythm assignment');
  const title=input('title','Assignment title');
  const instructions=el('textarea',{name:'instructions',rows:'2',placeholder:'Instructions (optional)'});
  const level=el('select',{name:'level'},...Array.from({length:8},(_,i)=>el('option',{value:i+1},'Level '+(i+1))));
  const meter=el('select',{name:'meter'},...['2/4','3/4','4/4','5/4','6/8','9/8','12/8','5/8','7/8','11/8','13/8','15/8','17/16'].map(x=>el('option',{value:x},x)));
  const bars=el('select',{name:'bars'},...[1,2,4].map(x=>el('option',{value:x},x+' bar(s)')));
  const bpm=el('input',{name:'bpm',type:'number',min:'40',max:'180',value:'80',required:true});
  const patternCells=[];
  const patternSelect=el('select',{name:'cell'},...Object.keys(CELLS).map(id=>el('option',{value:id},rhythmCellLabel(id))));
  const patternDisplay=el('p',{className:'education-notice'},'No rhythm figures added yet.');
  const hiddenPattern=el('input',{name:'pattern',type:'hidden'});
  const refreshPattern=()=>{hiddenPattern.value=patternCells.join(',');patternDisplay.textContent=patternCells.length?patternCells.map(rhythmCellLabel).join('  |  '):'No rhythm figures added yet.';};
  const addCell=action('Add figure',()=>{patternCells.push(patternSelect.value);refreshPattern();});
  const removeCell=action('Remove last',()=>{patternCells.pop();refreshPattern();});
  const target=el('input',{name:'target',type:'number',min:'1',max:'20',value:'3',required:true});
  const form=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();const f=new FormData(form);try{await api('/api/classes/'+id+'/assignments',{title:f.get('title'),instructions:f.get('instructions'),level:Number(f.get('level')),meter:f.get('meter'),bars:Number(f.get('bars')),bpm:Number(f.get('bpm')),pattern:patternCells,targetSuccesses:Number(f.get('target'))});loadClass(id);}catch(err){assignment.append(statusBox(fail(err)));}}},field('Title',title),field('Instructions',instructions),field('Level',level),field('Meter',meter),field('Bars',bars),field('Tempo (BPM)',bpm),field('Add rhythm figure',patternSelect),el('div',{className:'education-actions'},addCell,removeCell),patternDisplay,hiddenPattern,field('Successful repetitions goal',target),action('Publish assignment',()=>{},'submit'));
  assignment.append(el('p',{className:'education-muted'},'Use rhythm cell IDs from the app, such as q, ee, ssss, syn, or tri. The selected pattern must exactly fill the chosen number of bars.'),form);
  const assignments=card('Assignments');
  if(!data.assignments.length)assignments.append(el('p',{},'No assignments yet.'));
  for(const a of data.assignments)assignments.append(el('div',{className:'education-row'},el('div',{},el('strong',{},a.title),el('p',{className:'education-muted'},a.level+' · '+a.meter+' · '+a.bars+' bar(s) · '+a.pattern.map(rhythmCellLabel).join('  |  ')),el('p',{},a.instructions||''))));
  panel.append(assignment,assignments);
  root.replaceChildren(el('div',{className:'education-header'},el('h1',{},'Class management'),el('a',{href:'/education.html'},'Dashboard')),panel);
 }catch(err){root.append(statusBox(fail(err)));}
}
load();
