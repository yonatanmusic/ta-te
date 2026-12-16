import { CELLS, slots, WORDS } from './rhythm.js';
import { t, lang, setLang, store } from './i18n.js?v=22';
import { logo } from './logo.js';
const top=document.querySelector('#top');
const theme=()=>document.documentElement.dataset.theme;
function setTheme(next){document.documentElement.dataset.theme=next;store.set('theme',next);}
setTheme(store.get('theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
const tr=(en,he)=>lang==='he'?he:en;
function renderTop(){
 document.documentElement.lang=lang;
 document.documentElement.dir=lang==='he'?'rtl':'ltr';
 top.replaceChildren(
  el('a',{href:'/',className:'brand','aria-label':t('home')},logo(),t('appName')),
  el('div',{className:'education-top-controls'},
   el('button',{type:'button',className:'btn quiet',lang:lang==='he'?'en':'he',onclick:()=>{setLang(lang==='he'?'en':'he');load();}},t('language')),
   el('button',{type:'button',className:'btn theme',title:t('theme'),'aria-label':t('theme'),onclick:()=>setTheme(theme()==='dark'?'light':'dark')}),
   el('a',{href:'/#account',className:'account-link'},t('account'))
  )
 ); 
}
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
const rhythmLabel=id=>slots(id).map(slot=>WORDS[lang]?.[slot.key]??WORDS.en[slot.key]??String(slot.key)).filter(Boolean).join(' · ');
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
   if(isTeacher)item.append(action(tr('Manage','ניהול'),()=>loadClass(c.id)));
   wrap.append(item);
 }
 return wrap;
}

function renderLevelDistribution(distribution){
 const wrap=el('div',{className:'education-chart-bars'});
 const rows=Array.from({length:8},(_,i)=>distribution.find(x=>Number(x.level)===i+1)||{level:i+1,students:0});
 const max=Math.max(1,...rows.map(x=>Number(x.students)||0));
 for(const item of rows){
  const count=Number(item.students)||0;
  wrap.append(el('div',{className:'education-chart-row'},
   el('span',{className:'education-chart-label'},'L'+item.level),
   el('div',{className:'education-chart-track'},el('span',{className:'education-chart-fill',style:'width:'+(count/max*100)+'%'})),
   el('strong',{className:'education-chart-value'},count)
  ));
 }
 return wrap;
}
function renderStudentProgress(students){
 const wrap=el('div',{className:'education-student-bars'});
 if(!students.length)return el('p',{className:'education-muted'},tr('No students are enrolled yet.','עדיין אין תלמידים רשומים בכיתה.'));
 for(const student of students){
  const completed=Math.max(0,Math.min(30,Number(student.completedStages)||0));
  const pct=completed/30*100;
  wrap.append(el('div',{className:'education-student-bar'},
   el('div',{className:'education-student-bar-heading'},
    el('strong',{},student.displayName+' (@'+student.username+')'),
    el('span',{},tr('Stage ','שלב ')+student.unlockedStage+' · '+completed+'/30 '+tr('completed','הושלמו'))
   ),
   el('div',{className:'education-chart-track education-stage-track'},el('span',{className:'education-chart-fill education-stage-fill',style:'width:'+pct+'%'})),
   el('small',{className:'education-muted'},tr('Current practice level: ','רמת תרגול נוכחית: ')+student.level+'/8')
  ));
 }
 return wrap;
}
function renderProgressTimeline(timeline){
 const wrap=el('div',{className:'education-trend-wrap'});
 const values=new Map((timeline||[]).map(x=>[x.day,x]));
 const today=new Date();
 const days=[];
 for(let i=29;i>=0;i--){
  const d=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-i));
  const key=d.toISOString().slice(0,10);
  const item=values.get(key)||{};
  days.push({day:key,stages:Number(item.stageCompletions)||0,assignments:Number(item.successfulAssignmentRepetitions)||0});
 }
 const max=Math.max(1,...days.flatMap(x=>[x.stages,x.assignments]));
 const chart=el('div',{className:'education-trend-chart'});
 days.forEach((item,index)=>{
  const stageHeight=item.stages?Math.max(3,item.stages/max*100):0;
  const assignmentHeight=item.assignments?Math.max(3,item.assignments/max*100):0;
  const dayLabel=index%5===0||index===29?item.day.slice(5):'';
  chart.append(el('div',{className:'education-trend-day',title:item.day+' · '+item.stages+' '+tr('stage completions','שלבים שהושלמו')+' · '+item.assignments+' '+tr('successful assignment repetitions','חזרות מוצלחות במשימות')},
   el('div',{className:'education-trend-columns'},
    el('span',{className:'education-trend-stage',style:'height:'+stageHeight+'%'}),
    el('span',{className:'education-trend-assignment',style:'height:'+assignmentHeight+'%'})
   ),
   el('small',{},dayLabel)
  ));
 });
 wrap.append(chart,el('div',{className:'education-chart-legend'},
  el('span',{},el('i',{className:'education-trend-stage-key'}),tr('Stages completed','שלבים שהושלמו')),
  el('span',{},el('i',{className:'education-trend-assignment-key'}),tr('Successful assignment repetitions','חזרות מוצלחות במשימות'))
 ));
 if(!(timeline||[]).length)wrap.append(el('p',{className:'education-muted'},tr('No recorded progress events in this period yet. New activity will appear here.','עדיין אין אירועי התקדמות בתקופה זו. פעילות חדשה תופיע כאן.')));
 return wrap;
}
let current=null;
async function load(){
 renderTop();
 root.replaceChildren(el('p',{},tr('Loading your education workspace…','טוען את סביבת הלמידה…')));
 try{
  const me=await api('/api/education/me');
  current=me;
  const header=el('div',{className:'education-header'},el('div',{},el('h1',{},me.isOwner?tr('Owner dashboard','לוח הבקרה של הבעלים'):tr('Education','למידה')),el('p',{className:'education-muted'},tr('Classes, teaching permissions, and rhythm practice.','כיתות, הרשאות הוראה ותרגול מקצבים.'))),el('a',{href:'/',className:'education-button'},tr('← Back to Ta-Te','חזרה לתא־תה')));
  const sections=[header];
  if(me.isOwner){
   const owner=await api('/api/owner/overview');
   const ownersData=await api('/api/owner/owners');
   sections.push(el('div',{className:'education-grid'},
    card(tr('Students by practice level','תלמידים לפי רמת תרגול'),renderLevelDistribution(owner.analytics?.levelDistribution||[])),
    card(tr('Progress over the last 30 days','התקדמות ב-30 הימים האחרונים'),renderProgressTimeline(owner.analytics?.progressTimeline||[]))
   ));
   sections.push(card(tr('Stage progress by student','התקדמות בשלבים לפי תלמיד'),renderStudentProgress(owner.users)));
   const ownerManagement=card(tr('Owner management','ניהול בעלים'),el('p',{className:'education-muted'},tr('Owners can administer the entire site. Promote only accounts you trust; the final Owner cannot be removed.','לבעלים הרשאות ניהול מלאות. העניקו הרשאה רק לחשבונות מהימנים; אי אפשר להסיר את הבעלים האחרון.')));
   for(const o of ownersData.owners){
    ownerManagement.append(el('div',{className:'education-row'},
     el('div',{},el('strong',{},o.displayName+' (@'+o.username+')'),el('p',{className:'education-muted'},o.isCurrent?tr('Your account','החשבון שלך'):'Owner since '+new Date(o.grantedAt).toLocaleDateString())),
     action(o.isCurrent?tr('Leave Owner role','ויתור על הרשאת בעלים'):tr('Remove Owner','הסרת הרשאת בעלים'),async()=>{
      if(!confirm(o.isCurrent?tr('Give up your Owner role? Another Owner must remain.','לוותר על הרשאת הבעלים? חייב להישאר לפחות בעלים אחד.'):tr('Remove Owner permissions from this account?','להסיר את הרשאות הבעלים מהחשבון הזה?')))return;
      try{await api('/api/owner/owners/'+o.id,{action:'revoke'});load();}catch(err){ownerManagement.append(statusBox(fail(err)));}
     })));
   }
   const promoteUsername=input('ownerUsername',tr('Existing account username','שם המשתמש של החשבון הקיים'));
   const promoteForm=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();try{await api('/api/owner/owners',{username:promoteUsername.value});load();}catch(err){ownerManagement.append(statusBox(fail(err)));}}},field(tr('Promote an existing account','הענקת הרשאת בעלים לחשבון קיים'),promoteUsername),action(tr('Grant Owner status','הענקת הרשאת בעלים'),()=>{},'submit'));
   ownerManagement.append(promoteForm);
   const notification=await api('/api/owner/notifications');
   const notificationCard=card(tr('Push notifications for teacher requests','התראות על בקשות למורה'));
   notificationCard.append(
    el('p',{className:'education-muted'},tr('Subscribe to this private topic in the ntfy app on your phone. Teacher-request alerts contain no student names or application details.','הירשמו לנושא הפרטי הזה באפליקציית ntfy בטלפון. ההתראות אינן כוללות שמות תלמידים או פרטי בקשות.')),
    el('div',{className:'notification-topic'},el('span',{className:'notification-topic-label'},tr('Your private ntfy topic','נושא ntfy הפרטי שלך')),el('code',{className:'notification-topic-code'},notification.topic)),
    el('div',{className:'notification-actions'},
     action(tr('Open topic','פתיחת הנושא'),()=>window.open(notification.subscribeUrl,'_blank','noopener,noreferrer')),
     action(tr('Copy topic','העתקת הנושא'),async()=>{try{await navigator.clipboard.writeText(notification.topic);notificationCard.append(statusBox(tr('Topic copied. Open ntfy on your phone and subscribe to it.','הנושא הועתק. פתחו את ntfy בטלפון והירשמו אליו.')));}catch{notificationCard.append(statusBox(tr('Copy was unavailable. Select the topic text above.','לא ניתן להעתיק. סמנו את הנושא שמופיע למעלה.')));}})
    ),
    el('p',{className:'education-muted'},tr('After subscribing, use the test below. A successful server response means ntfy accepted the message; it cannot confirm that your phone displayed it.','לאחר ההרשמה, השתמשו בבדיקה למטה. תגובת שרת מוצלחת פירושה ש-ntfy קיבל את ההודעה, אך אינה מאשרת שהטלפון הציג אותה.')),
    el('div',{className:'notification-test-wrap'},
     action(tr('Send test notification','שליחת התראת בדיקה'),async(event)=>{
      const button=event.currentTarget;
      button.disabled=true;
      button.textContent=tr('Sending…','שולח…');
      try {
       const result=await api('/api/owner/notifications/test',{});
       notificationCard.append(statusBox(tr('ntfy accepted the test (HTTP '+result.status+'). Check that your phone is subscribed to this exact topic and that notifications are enabled.','ntfy קיבל את הבדיקה (HTTP '+result.status+'). ודאו שהטלפון רשום לנושא הזה בדיוק ושההתראות מופעלות.')));
      } catch(err) {
       notificationCard.append(statusBox(tr('The test failed: ','הבדיקה נכשלה: ')+fail(err)));
      } finally {
       button.disabled=false;
       button.textContent=tr('Send test notification','שליחת התראת בדיקה');
      }
     })
    )
   );
   const emailStatus=await api('/api/owner/email-status');
   const emailCard=card(tr('Gmail email notifications','התראות בדוא״ל של Google'));
   emailCard.append(el('p',{className:'education-muted'},emailStatus.configured
    ?tr('Gmail SMTP is configured. New teacher-application alerts are sent to Owners with verified email addresses.','שירות Gmail מוגדר. התראות על בקשות מורה נשלחות לבעלים שכתובת הדוא״ל שלהם אומתה.')
    :tr('Gmail SMTP is not configured yet. Account verification, password recovery, and Owner email alerts will remain inactive until the Cloudflare Worker secrets are added.','שירות Gmail עדיין לא הוגדר. אימות חשבונות, שחזור סיסמה והתראות לבעלים בדוא״ל לא יפעלו עד להוספת הסודות ב-Cloudflare.')));
   if(emailStatus.sender)emailCard.append(el('p',{},tr('Sending account: ','חשבון שולח: ')+emailStatus.sender));
   if(emailStatus.recipient)emailCard.append(el('p',{},tr('Your notification address: ','כתובת ההתראות שלך: ')+emailStatus.recipient+' · '+(emailStatus.recipientVerified?tr('verified','מאומתת'):tr('not verified','לא אומתה'))));
   else emailCard.append(el('p',{className:'education-muted'},tr('Add an email address to your account and verify it to receive Owner alerts.','הוסיפו כתובת דוא״ל לחשבון ואמתו אותה כדי לקבל התראות לבעלים.')));
   emailCard.append(el('p',{className:'education-muted'},tr('Cloudflare secrets required: GMAIL_FROM and GMAIL_SMTP_APP_PASSWORD (plus optional GMAIL_SMTP_USER). Never put these values in the website or GitHub.','נדרשים סודות Cloudflare: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_FROM. אין להכניס את הערכים לאתר או ל-GitHub.')));
   const apps=card(tr('Teacher applications','בקשות הרשאה להוראה'),el('p',{className:'education-muted'},tr('Only you can see these applications and their pending count.','רק בעלים יכולים לראות את הבקשות ואת מספר הבקשות הממתינות.')));
   if(!owner.applications.length)apps.append(el('p',{},tr('No pending applications.','אין בקשות ממתינות.')));
   for(const a of owner.applications){
    const row=el('div',{className:'education-row'},el('div',{},el('strong',{},a.username),el('p',{className:'education-muted'},a.message||'No message supplied'),el('small',{className:'education-muted'},new Date(a.created_at).toLocaleString())),el('div',{className:'education-actions'},action(tr('Approve','אישור'),async()=>{await api('/api/owner/teacher-applications/'+a.id,{decision:'approve'});load();}),action(tr('Decline','דחייה'),async()=>{await api('/api/owner/teacher-applications/'+a.id,{decision:'decline'});load();})));
    apps.append(row);
   }
   const users=card(tr('All app users','כל חשבונות האתר'),el('p',{className:'education-muted'},owner.users.length+' accounts · '+owner.classCount+' classes'));
   const table=el('table',{},el('thead',{},el('tr',{},...[tr('Student','תלמיד'),tr('Level','שלב'),tr('Stages completed','שלבים שהושלמו'),tr('Stage attempts','ניסיונות בשלבים'),tr('Best stars','כוכבים'),tr('Rhythm points','נקודות קצב'),tr('Assignments completed','משימות שהושלמו'),tr('Teacher','מורה'),tr('Owner','בעלים'),tr('Stage details','פירוט שלבים')].map(x=>el('th',{},x)))));
   const tbody=el('tbody');
   for(const u of owner.users){
    const stageTable=el('table',{},el('thead',{},el('tr',{},...[tr('Stage','שלב'),tr('Best stars','כוכבים'),tr('Attempts','ניסיונות')].map(x=>el('th',{},x)))));
    const stageBody=el('tbody');
    for(const stage of (u.stageProgress||[]))stageBody.append(el('tr',{},el('td',{},stage.stage),el('td',{},stage.bestStars+'/3'),el('td',{},stage.attempts)));
    if(!u.stageProgress?.length)stageBody.append(el('tr',{},el('td',{colSpan:'3'},tr('No recorded stage attempts yet.','עדיין אין ניסיונות מתועדים.'))));
    stageTable.append(stageBody);
    const details=el('details',{},el('summary',{},tr('View stage breakdown','הצגת פירוט השלבים')),stageTable);
    tbody.append(el('tr',{},el('td',{},u.displayName+' (@'+u.username+')'),el('td',{},u.level),el('td',{},u.completedStages),el('td',{},u.totalAttempts),el('td',{},u.totalStars+'/3'),el('td',{},u.rhythmPoints),el('td',{},u.assignmentCompletions),el('td',{},u.isTeacher?tr('Yes','כן'):tr('No','לא')),el('td',{},u.isOwner?tr('Yes','כן'):tr('No','לא')),el('td',{},details)));
   }
   table.append(tbody);users.append(table);
   sections.push(el('div',{className:'education-grid'},apps,users));
   sections.push(el('div',{className:'education-grid'},ownerManagement,notificationCard,emailCard));
  }
  if(me.isTeacher){
   const create=card(tr('Create a class','יצירת כיתה'));
   const name=input('name',tr('Class name','שם הכיתה')),description=el('textarea',{name:'description',rows:'2',placeholder:tr('Optional description','תיאור (לא חובה)')});
   const form=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();const b=new FormData(form);try{const r=await api('/api/classes',{name:b.get('name'),description:b.get('description')});create.replaceChildren(el('h2',{},tr('Class created','הכיתה נוצרה')),el('p',{},tr('Share this one-time join code with your students:','שתפו עם התלמידים את קוד ההצטרפות החד-פעמי:')),el('span',{className:'education-code'},r.class.joinCode),el('p',{className:'education-muted'},tr('Copy it now; the stored version is not recoverable.','העתיקו אותו כעת; לא ניתן לשחזר את הקוד השמור.')));}catch(err){create.append(statusBox(fail(err)));}}},field('Name',name),field(tr('Description','תיאור'),description),action(tr('Create class','יצירת כיתה'),()=>{},'submit'));
   create.append(form);
   const classes=card(tr('My classes','הכיתות שלי'),renderClasses(me.teacherClasses,true));
   sections.push(el('div',{className:'education-grid'},create,classes));
   const invites=await api('/api/education/teacher-invitations').catch(()=>({invitations:[]}));
   if(invites.invitations.length){
    const incoming=card(tr('Co-teacher invitations','הזמנות למורים שותפים'));
    for(const invitation of invites.invitations)incoming.append(el('div',{className:'education-row'},el('span',{},invitation.className+' · invited by '+invitation.invitedBy),el('div',{className:'education-actions'},action(tr('Accept','אישור'),async()=>{await api('/api/education/teacher-invitations/'+invitation.id,{decision:'accept'});load();}),action(tr('Decline','דחייה'),async()=>{await api('/api/education/teacher-invitations/'+invitation.id,{decision:'decline'});load();}))));
    sections.push(incoming);
   }
  }
  if(!me.isTeacher&&!me.isOwner){
   const apply=card(tr('Apply to become a teacher','בקשה להפוך למורה'));
   if(me.application?.status==='pending')apply.append(statusBox(tr('Your application is awaiting the site owner’s review. You do not need to submit it again.','הבקשה ממתינה לבדיקה של בעל האתר. אין צורך לשלוח אותה שוב.')));
   else if(me.application?.status==='approved')apply.append(statusBox(tr('Your teacher permission is active. Refresh this page.','הרשאת המורה שלך פעילה. רעננו את הדף.')));
   else{
    const message=el('textarea',{name:'message',rows:'3',maxlength:'500',placeholder:tr('Briefly explain why you would like to teach.','הסבירו בקצרה מדוע תרצו ללמד.')});
    const form=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();try{await api('/api/education/teacher-applications',{message:message.value});load();}catch(err){apply.append(statusBox(fail(err)));}}},field(tr('Message to the site owner (optional)','הודעה לבעל האתר (לא חובה)'),message),action(tr('Send teacher application','שליחת בקשה להרשאת מורה'),()=>{},'submit'));
    apply.append(form);
   }
   sections.push(apply);
  }
  const join=card(tr('Join a class','הצטרפות לכיתה'));
  const code=input('code',tr('8-character class code','קוד כיתה בן 8 תווים'));
  const joinForm=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();try{const r=await api('/api/classes/join',{code:code.value});join.append(statusBox('Request sent to '+r.request.className+'. The class teacher will review it.'));}catch(err){join.append(statusBox(fail(err)));}}},field('Class code',code),action(tr('Request to join','בקשת הצטרפות'),()=>{},'submit'));
  join.append(el('p',{className:'education-muted'},tr('Ask your teacher for the class code. Your request is sent only to the teachers of that class; it does not notify other students.','בקשו מהמורה את קוד הכיתה. הבקשה נשלחת רק למורי הכיתה ואינה מודיעה לתלמידים אחרים.')),joinForm);
  const my=card(tr('My classes as a student','הכיתות שלי כתלמיד'),renderClasses(me.studentClasses,false));
  const assigned=card(tr('Rhythm assignments','משימות מקצב'));
  let assignmentCount=0;
  for(const membership of me.studentClasses.filter(x=>x.status==='active')){
   try{
    const list=await api('/api/classes/'+membership.id+'/assignments');
    for(const a of list.assignments){
     assignmentCount++;
     assigned.append(el('div',{className:'education-row'},
      el('div',{},el('strong',{},a.title),
       el('p',{className:'education-muted'},membership.name+' · '+tr('Level','שלב')+' '+a.level+' · '+a.meter+' · '+a.bars+' '+tr('bar(s)','תיבות')),
       el('p',{},a.instructions||''),
       el('p',{className:'education-muted'},tr('Rhythm: ','מקצב: ')+a.pattern.map(rhythmCellLabel).join('  |  ')+' · '+tr('Goal: ','יעד: ')+a.target_successes+' '+tr('successful repetitions','חזרות מוצלחות')),
       el('p',{className:'education-notice'},tr('Your progress: ','ההתקדמות שלך: ')+a.successfulAttempts+'/'+a.target_successes+' '+tr('successful repetitions','חזרות מוצלחות')+(a.completedAt?' · '+tr('Completed','הושלם'):'')),
       el('a',{href:'/#assignment/'+a.id,className:'btn primary'},a.completedAt?tr('Practise again','לתרגל שוב'):tr('Practise assignment','תרגול המשימה')))));
    }
   }catch{}
  }
  if(!assignmentCount)assigned.append(el('p',{className:'education-muted'},tr('No active rhythm assignments yet.','אין עדיין משימות מקצב פעילות.')));
  sections.push(el('div',{className:'education-grid'},join,my,assigned));
  sections.push(card(tr('Play without a class','משחקים גם ללא כיתה'),el('p',{className:'education-muted'},tr('A class is optional. You can use the game, practise and keep your own progress without joining any teacher’s class.','הצטרפות לכיתה היא רשות בלבד. אפשר לשחק, להתאמן ולשמור התקדמות אישית גם ללא מורה או כיתה.'))));
  root.replaceChildren(...sections);
 }catch(err){root.replaceChildren(el('h1',{},'Education'),statusBox(fail(err)),el('a',{href:'/'},'Back to Ta-Te'));}
}
async function loadClass(id){
 renderTop();
 try{
  const data=await api('/api/classes/'+id);
  const panel=el('section',{className:'education-card'},el('div',{className:'education-header'},el('h2',{},data.class.name),action(tr('Back','חזרה'),load)));
  panel.append(el('p',{className:'education-muted'},data.class.description||''));
  panel.append(el('h3',{},tr('Teachers','מורים')));
  panel.append(el('p',{className:'education-muted'},(data.coTeachers||[]).map(t=>'@'+t.username).join(', ')||tr('No teachers listed.','לא צוינו מורים.')));
  const coName=input('teacherUsername',tr('Existing teacher username','שם המשתמש של המורה'));
  const coForm=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();try{await api('/api/classes/'+id+'/teachers',{username:coName.value});panel.append(statusBox(tr('Invitation sent. The other teacher must accept it.','ההזמנה נשלחה. המורה השני צריך לאשר אותה.')));coName.value='';}catch(err){panel.append(statusBox(fail(err)));}}},field(tr('Invite another approved teacher','הזמנת מורה מאושר נוסף'),coName),action(tr('Invite co-teacher','הזמנת מורה שותף'),()=>{},'submit'));
  panel.append(coForm);
  if(data.pending.length){
   panel.append(el('h3',{},tr('Join requests','בקשות הצטרפות')));
   for(const p of data.pending)panel.append(el('div',{className:'education-row'},el('span',{},p.username),el('div',{className:'education-actions'},action(tr('Approve','אישור'),async()=>{await api('/api/classes/'+id+'/requests',{requestId:p.id,decision:'approve'});loadClass(id);}),action(tr('Decline','דחייה'),async()=>{await api('/api/classes/'+id+'/requests',{requestId:p.id,decision:'decline'});loadClass(id);}))));
  }
  const recordingData=await api('/api/classes/'+id+'/recordings').catch(()=>({recordings:[]}));
  const recordingsCard=card(tr('Student recordings','הקלטות תלמידים'));
  if(!recordingData.recordings.length) recordingsCard.append(el('p',{className:'education-muted'},tr('No recordings have been shared with the class yet.','עדיין לא שותפו הקלטות עם הכיתה.')));
  for(const recording of recordingData.recordings){
   recordingsCard.append(el('div',{className:'education-row recording-review-row'},
    el('div',{},el('strong',{},recording.username),el('p',{className:'education-muted'},recording.assignment_title+' · '+new Date(recording.created_at).toLocaleString()),el('small',{className:'education-muted'},tr('Automatically deleted: ','מחיקה אוטומטית: ')+new Date(recording.expires_at).toLocaleDateString())),
    el('audio',{controls:'',preload:'none',src:'/api/recordings/'+recording.id})
   ));
  }
  panel.append(recordingsCard);
  panel.append(el('h3',{},tr('Students','תלמידים')));
  const table=el('table',{},el('thead',{},el('tr',{},...[tr('Student','תלמיד'),tr('Level','שלב'),tr('Completed stages','שלבים שהושלמו'),tr('Rhythm points','נקודות קצב')].map(x=>el('th',{},x)))));
  const tbody=el('tbody');for(const s of data.students)tbody.append(el('tr',{},el('td',{},s.displayName+' (@'+s.username+')'),el('td',{},s.level),el('td',{},s.completedStages),el('td',{},s.rhythmPoints)));
  table.append(tbody);panel.append(table);
  panel.append(el('div',{className:'education-grid'},
   card(tr('Students by practice level','תלמידים לפי רמת תרגול'),renderLevelDistribution(data.analytics?.levelDistribution||[])),
   card(tr('Class progress over the last 30 days','התקדמות הכיתה ב-30 הימים האחרונים'),renderProgressTimeline(data.analytics?.progressTimeline||[]))
  ));
  panel.append(card(tr('Stage progress by student','התקדמות בשלבים לפי תלמיד'),renderStudentProgress(data.students)));
  const assignment=card(tr('Create a rhythm assignment','יצירת משימת מקצב'));
  const title=input('title',tr('Assignment title','שם המשימה'));
  const instructions=el('textarea',{name:'instructions',rows:'2',placeholder:tr('Instructions (optional)','הנחיות (לא חובה)')});
  const level=el('select',{name:'level'},...Array.from({length:8},(_,i)=>el('option',{value:i+1},'Level '+(i+1))));
  const meter=el('select',{name:'meter'},...['2/4','3/4','4/4','5/4','6/8','9/8','12/8','5/8','7/8','11/8','13/8','15/8','17/16'].map(x=>el('option',{value:x},x)));
  const bars=el('select',{name:'bars'},...[1,2,4].map(x=>el('option',{value:x},x+' bar(s)')));
  const bpm=el('input',{name:'bpm',type:'number',min:'40',max:'180',value:'80',required:true});
  const patternCells=[];
  const patternSelect=el('select',{name:'cell'},...Object.keys(CELLS).map(id=>el('option',{value:id},rhythmCellLabel(id))));
  const patternDisplay=el('p',{className:'education-notice'},tr('No rhythm figures added yet.','עדיין לא נוספו תבניות מקצב.'));
  const hiddenPattern=el('input',{name:'pattern',type:'hidden'});
  const refreshPattern=()=>{hiddenPattern.value=patternCells.join(',');patternDisplay.textContent=patternCells.length?patternCells.map(rhythmCellLabel).join('  |  '):tr('No rhythm figures added yet.','עדיין לא נוספו תבניות מקצב.');};
  const addCell=action(tr('Add figure','הוספת תבנית'),()=>{patternCells.push(patternSelect.value);refreshPattern();});
  const removeCell=action(tr('Remove last','הסרת האחרונה'),()=>{patternCells.pop();refreshPattern();});
  const target=el('input',{name:'target',type:'number',min:'1',max:'20',value:'3',required:true});
  const form=el('form',{className:'education-form',onsubmit:async e=>{e.preventDefault();const f=new FormData(form);try{await api('/api/classes/'+id+'/assignments',{title:f.get('title'),instructions:f.get('instructions'),level:Number(f.get('level')),meter:f.get('meter'),bars:Number(f.get('bars')),bpm:Number(f.get('bpm')),pattern:patternCells,targetSuccesses:Number(f.get('target'))});loadClass(id);}catch(err){assignment.append(statusBox(fail(err)));}}},field('Title',title),field('Instructions',instructions),field(tr('Level','שלב'),level),field(tr('Meter','משקל'),meter),field(tr('Bars','תיבות'),bars),field(tr('Tempo (BPM)','קצב (פעימות בדקה)'),bpm),field(tr('Add rhythm figure','הוספת תבנית מקצב'),patternSelect),el('div',{className:'education-actions'},addCell,removeCell),patternDisplay,hiddenPattern,field(tr('Successful repetitions goal','יעד חזרות מוצלחות'),target),action(tr('Publish assignment','פרסום המשימה'),()=>{},'submit'));
  assignment.append(el('p',{className:'education-muted'},tr('Use rhythm cell IDs from the app, such as q, ee, ssss, syn, or tri. The selected pattern must exactly fill the chosen number of bars.','בחרו תבניות מקצב מתוך האפליקציה. התבנית צריכה למלא בדיוק את מספר התיבות שנבחר.')),form);
  const assignments=card(tr('Assignments','משימות'));
  if(!data.assignments.length)assignments.append(el('p',{},tr('No assignments yet.','אין עדיין משימות.')));
  for(const a of data.assignments){
   const detail=el('div',{},el('strong',{},a.title),el('p',{className:'education-muted'},a.level+' · '+a.meter+' · '+a.bars+' '+tr('bar(s)','תיבות')+' · '+a.pattern.map(rhythmCellLabel).join('  |  ')),el('p',{},a.instructions||''),el('p',{className:'education-muted'},(a.completedStudents||0)+' '+tr('of','מתוך')+' '+data.students.length+' '+tr('students completed this assignment.','תלמידים השלימו את המשימה.')));
   const progressTable=el('table',{},el('thead',{},el('tr',{},...[tr('Student','תלמיד'),tr('Successful repetitions','חזרות מוצלחות'),tr('Status','מצב')].map(x=>el('th',{},x)))));
   const progressBody=el('tbody');
   for(const student of (a.progress||[]))progressBody.append(el('tr',{},el('td',{},student.displayName+' (@'+student.username+')'),el('td',{},student.successfulAttempts+' / '+a.target_successes),el('td',{},student.completedAt?tr('Completed','הושלם'):tr('In progress','בתהליך'))));
   progressTable.append(progressBody);
   assignments.append(el('div',{className:'assignment-progress'},detail,progressTable));
  }
  panel.append(assignment,assignments);
  root.replaceChildren(el('div',{className:'education-header'},el('h1',{},tr('Class management','ניהול כיתה')),el('a',{href:'/education.html'},'Dashboard')),panel);
 }catch(err){root.append(statusBox(fail(err)));}
}
load();
