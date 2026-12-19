import { CELLS, slots, WORDS } from './rhythm.js';
import { t, lang, setLang, store } from './i18n.js?v=23';
import { logo } from './logo.js';
import { pushSettingsPanel } from './push.js?v=2';
import { notifyError } from './ui.js?v=2';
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
  if(tag==='th'&&!attrs.scope)node.setAttribute('scope','col');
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
 cannot_delete_signed_in_owner:'You cannot delete the Owner account you are currently using.',
 deletion_confirmation_invalid:'The deletion confirmation is invalid. Start again.',
 deletion_challenge_expired:'The deletion confirmation expired. Start again.',
 deletion_username_mismatch:'The username does not match. Nothing was deleted.',
 recording_storage_not_configured:'Recording storage is not configured; the account was not deleted.',
 recording_cleanup_failed:'Some recordings could not be removed. The account was not deleted; please retry.',
 account_deletion_failed:'The account could not be fully deleted. Please retry or contact support.',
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
function fail(error){const message=errorMessage[error.message]||error.message.replaceAll('_',' ');notifyError(message);return '';}
function statusBox(message){return message?el('p',{className:'education-notice','aria-live':'polite'},message):el('span',{'aria-hidden':'true'});}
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
 const wrap=el('div',{className:'education-chart-bars',role:'group','aria-label':tr('Number of students at each learning level','מספר התלמידים בכל רמת למידה')});
 const rows=Array.from({length:8},(_,i)=>distribution.find(x=>Number(x.level)===i+1)||{level:i+1,students:0});
 const max=Math.max(1,...rows.map(x=>Number(x.students)||0));
 for(const item of rows){
  const count=Number(item.students)||0;
  wrap.append(el('div',{className:'education-chart-row'},
   el('span',{className:'education-chart-label'},'L'+item.level),
   el('div',{className:'education-chart-track',role:'progressbar','aria-label':tr('Level '+item.level+': '+count+' students','רמה '+item.level+': '+count+' תלמידים'),'aria-valuemin':'0','aria-valuemax':String(max),'aria-valuenow':String(count)},el('span',{className:'education-chart-fill',style:'width:'+(count/max*100)+'%'})),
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
   el('div',{className:'education-chart-track education-stage-track',role:'progressbar','aria-label':tr(student.displayName+' completed stages','השלבים שהושלמו על ידי '+student.displayName),'aria-valuemin':'0','aria-valuemax':'30','aria-valuenow':String(completed)},el('span',{className:'education-chart-fill education-stage-fill',style:'width:'+pct+'%'})),
   el('small',{className:'education-muted'},tr('Current practice level: ','רמת תרגול נוכחית: ')+student.level+'/8')
  ));
 }
 return wrap;
}
function renderProgressTimeline(timeline){
 const wrap=el('div',{className:'education-trend-wrap',role:'group','aria-label':tr('Daily learning progress over the last 30 days','התקדמות הלמידה היומית במהלך 30 הימים האחרונים')});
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
function renderAccountCreationTimeline(timeline){
 const wrap=el('div',{className:'education-trend-wrap',role:'group','aria-label':tr('New account registrations per day over the last 30 days','הרשמות חשבונות חדשות בכל יום במהלך 30 הימים האחרונים')});
 const values=new Map((timeline||[]).map(x=>[x.day,Number(x.accounts)||0]));
 const today=new Date(),days=[];
 for(let i=29;i>=0;i--){const d=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-i));const key=d.toISOString().slice(0,10);days.push({day:key,count:values.get(key)||0});}
 const max=Math.max(1,...days.map(x=>x.count));
 const chart=el('div',{className:'education-trend-chart'});
 days.forEach((item,index)=>chart.append(el('div',{className:'education-trend-day',title:item.day+' · '+item.count+' '+tr('new accounts','חשבונות חדשים')},
  el('div',{className:'education-trend-columns'},el('span',{className:'education-trend-assignment',style:'height:'+(item.count?Math.max(3,item.count/max*100):0)+'%'})),
  el('small',{},index%5===0||index===29?item.day.slice(5):''))));
 wrap.append(chart,el('div',{className:'education-chart-legend'},el('span',{},el('i',{className:'education-trend-assignment-key'}),tr('New registrations per day','הרשמות חדשות ביום'))));
 return wrap;
}
function renderActiveUsersTimeline(timeline){
 const wrap=el('div',{className:'education-trend-wrap',role:'group','aria-label':tr('Registered accounts active per day over the last 30 days','חשבונות רשומים פעילים בכל יום במהלך 30 הימים האחרונים')});
 const values=new Map((timeline||[]).map(x=>[x.day,Number(x.activeUsers)||0]));
 const today=new Date(),days=[];
 for(let i=29;i>=0;i--){const d=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-i));const key=d.toISOString().slice(0,10);days.push({day:key,count:values.get(key)||0});}
 const max=Math.max(1,...days.map(x=>x.count));
 const chart=el('div',{className:'education-trend-chart'});
 days.forEach((item,index)=>chart.append(el('div',{className:'education-trend-day',title:item.day+' · '+item.count+' '+tr('active accounts','חשבונות פעילים')},
  el('div',{className:'education-trend-columns'},el('span',{className:'education-trend-stage',style:'height:'+(item.count?Math.max(3,item.count/max*100):0)+'%'})),
  el('small',{},index%5===0||index===29?item.day.slice(5):''))));
 wrap.append(chart,el('div',{className:'education-chart-legend'},el('span',{},el('i',{className:'education-trend-stage-key'}),tr('Registered accounts active each day','חשבונות רשומים פעילים בכל יום'))));
 return wrap;
}
function activityLabel(value){
 if(!value)return tr('No recorded practice yet','אין עדיין תרגול מתועד');
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return tr('No recent activity','אין פעילות אחרונה');
 return date.toLocaleDateString();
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
   const oa=owner.analytics||{};
   const as=oa.assignmentSummary||{},rs=oa.recordingSummary||{},ms=oa.membershipSummary||{},ev=oa.emailVerification||{};
   sections.push(el('div',{className:'education-stats-strip'},
    el('div',{},el('strong',{},owner.users.length),el('span',{},tr('Registered accounts','חשבונות רשומים'))),
    el('div',{},el('strong',{},oa.activeUsers30d||0),el('span',{},tr('Active in 30 days','פעילים ב-30 יום'))),
    el('div',{},el('strong',{},owner.classCount),el('span',{},tr('Classes','כיתות'))),
    el('div',{},el('strong',{},ms.activeTeachers||0),el('span',{},tr('Active teachers','מורים פעילים'))),
    el('div',{},el('strong',{},as.attempts||0),el('span',{},tr('Assignment attempts','ניסיונות במשימות'))),
    el('div',{},el('strong',{},rs.recordings||0),el('span',{},tr('Shared recordings','הקלטות ששותפו')))
   ));
   sections.push(el('div',{className:'education-grid'},
    card(tr('Daily active accounts · 30 days','חשבונות פעילים ביום · 30 יום'),renderActiveUsersTimeline(oa.activeUserTimeline||[])),
    card(tr('New registrations · 30 days','הרשמות חדשות · 30 יום'),renderAccountCreationTimeline(oa.accountCreationTimeline||[])),
    card(tr('Practice progress · 30 days','התקדמות בתרגול · 30 יום'),renderProgressTimeline(oa.progressTimeline||[]))
   ));
   const platformStats=card(tr('Platform overview','סקירת הפלטפורמה'));
   platformStats.append(el('div',{className:'education-stats-strip'},
    el('div',{},el('strong',{},(as.successful||0)+' / '+(as.attempts||0)),el('span',{},tr('Successful assignment attempts','ניסיונות מוצלחים במשימות'))),
    el('div',{},el('strong',{},as.participatingStudents||0),el('span',{},tr('Students attempting assignments','תלמידים שניסו משימות'))),
    el('div',{},el('strong',{},ms.activeMemberships||0),el('span',{},tr('Active class memberships','חברויות פעילות בכיתות'))),
    el('div',{},el('strong',{},ms.pendingMemberships||0),el('span',{},tr('Pending class requests','בקשות הצטרפות ממתינות'))),
    el('div',{},el('strong',{},(ev.verified||0)+' / '+(ev.total||0)),el('span',{},tr('Verified email addresses','כתובות דוא״ל מאומתות'))),
    el('div',{},el('strong',{},rs.expiringSoon||0),el('span',{},tr('Recordings expiring within 7 days','הקלטות שיפוגו בתוך 7 ימים')))
   ));
   sections.push(platformStats);
   sections.push(card(tr('Accounts by practice level','חשבונות לפי רמת תרגול'),renderLevelDistribution(owner.analytics?.levelDistribution||[])));
   const ownerManagement=card(tr('Owner management','ניהול בעלים'));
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
   const notificationCard=card(tr('Browser push notifications','התראות דחיפה בדפדפן'),pushSettingsPanel());
   const emailStatus=await api('/api/owner/email-status');
   const emailCard=card(tr('Gmail email notifications','התראות בדוא״ל של Google'));
   emailCard.append(el('p',{className:'education-muted'},emailStatus.configured
    ?tr('Gmail notifications are enabled.','התראות Gmail מופעלות.')
    :tr('Email notifications are temporarily unavailable.','התראות הדוא״ל אינן זמינות כרגע.')));
   emailCard.append(el('p',{className:'education-muted'},emailStatus.emailVaultConfigured
    ?tr('Encrypted email storage is configured.','אחסון כתובות דוא״ל מוצפן מוגדר.')
    :tr('Email encryption is not configured in this environment.','הצפנת דוא״ל אינה מוגדרת בסביבה זו.')));
   if(emailStatus.recipient)emailCard.append(el('p',{className:'education-muted'},emailStatus.recipient+' · '+(emailStatus.recipientVerified?tr('Verified','מאומתת'):tr('Not verified','לא אומתה'))));
   const vaultProgress=owner.emailVaultMigration;
   if(emailStatus.emailVaultConfigured){
    if(vaultProgress){
     emailCard.append(el('p',{className:'education-muted'},tr('Email encryption batch: ','אצוות הצפנת דוא״ל: ')+vaultProgress.preparedPlayers+' '+tr('accounts and ','חשבונות ו-')+vaultProgress.preparedChallenges+' '+tr('verification records. Remaining: ','רשומות אימות. נותרו: ')+vaultProgress.playersRemaining+' / '+vaultProgress.challengesRemaining+'.'));
    }
    const vaultRequest=(actionName,extra={})=>api('/api/owner/email-vault-migration',{action:actionName,confirm:'TA-TE-EMAIL-VAULT-MIGRATION',...extra});
    if(!vaultProgress||!vaultProgress.complete){
     emailCard.append(action(tr('Process next email-encryption batch','עיבוד אצוות הצפנת הדוא״ל הבאה'),async()=>{
      try{
       const result=await vaultRequest('prepare',{limit:50});
       emailCard.append(statusBox(tr('Batch processed. Remaining records: ','האצווה עובדה. רשומות שנותרו: ')+result.playersRemaining+' / '+result.challengesRemaining+'.'));
      }catch(error){emailCard.append(statusBox(fail(error)));}
     }));
    }
    if(vaultProgress?.complete){
     emailCard.append(action(tr('Verify encrypted email addresses','אימות כתובות הדוא״ל המוצפנות'),async()=>{
      try{
       const result=await vaultRequest('verify');
       if(!result.valid){
        emailCard.append(statusBox(tr('Verification failed: ','האימות נכשל: ')+result.reason));
        return;
       }
       emailCard.append(statusBox(tr('Verified ','אומתו ')+result.playersChecked+' '+tr('accounts and ','חשבונות ו-')+result.challengesChecked+' '+tr('email challenges. Plaintext remaining: ','אתגרי דוא״ל. טקסט גלוי שנותר: ')+result.plaintextPlayerEmails+' / '+result.plaintextChallengeEmails+'.'));
       if(result.valid){
        emailCard.append(action(tr('Clear plaintext email values','ניקוי כתובות הדוא״ל הגלויות'),async()=>{
         if(!confirm(tr('This re-verifies every encrypted email and then clears the plaintext email columns. Continue?','פעולה זו תאמת מחדש את כל כתובות הדוא״ל המוצפנות ואז תנקה את עמודות הדוא״ל הגלויות. להמשיך?')))return;
         try{
          const finalized=await vaultRequest('finalize',{finalizeConfirm:'CLEAR-PLAINTEXT-EMAILS'});
          emailCard.append(statusBox(tr('Plaintext cleared. Accounts updated: ','הטקסט הגלוי נוקה. חשבונות שעודכנו: ')+finalized.finalizedPlayers+'; '+tr('email challenges updated: ','אתגרי דוא״ל שעודכנו: ')+finalized.finalizedChallenges+'.'));
          load();
         }catch(error){emailCard.append(statusBox(fail(error)));}
        }));
       }
      }catch(error){emailCard.append(statusBox(fail(error)));}
     }));
    }
   }
   if(emailStatus.configured&&emailStatus.emailVaultConfigured&&emailStatus.recipientVerified){
    emailCard.append(action(tr('Send a test email','שליחת הודעת בדיקה'),async()=>{
     try{
      await api('/api/owner/email-test',{});
      emailCard.append(statusBox(tr('Test email sent. Check your inbox and spam folder.','נשלחה הודעת בדיקה. בדקו את תיבת הדואר ואת תיקיית הספאם.')));
     }catch(error){
      emailCard.append(statusBox(fail(error)));
     }
    }));
   }
   // Keep the security-sensitive email setup controls near the top of the Owner dashboard.
   sections.splice(2,0,emailCard);
   const apps=card(tr('Teacher applications','בקשות הרשאה להוראה'));
   if(!owner.applications.length)apps.append(el('p',{},tr('No pending applications.','אין בקשות ממתינות.')));
   for(const a of owner.applications){
    const row=el('div',{className:'education-row'},el('div',{},el('strong',{},a.username),el('p',{className:'education-muted'},a.message||'No message supplied'),el('small',{className:'education-muted'},new Date(a.created_at).toLocaleString())),el('div',{className:'education-actions'},action(tr('Approve','אישור'),async()=>{await api('/api/owner/teacher-applications/'+a.id,{decision:'approve'});load();}),action(tr('Decline','דחייה'),async()=>{await api('/api/owner/teacher-applications/'+a.id,{decision:'decline'});load();})));
    apps.append(row);
   }
   const users=card(tr('Account activity','פעילות חשבונות'));
   const table=el('table',{},el('thead',{},el('tr',{},...[tr('Account','חשבון'),tr('Level','רמה'),tr('Stages','שלבים'),tr('Practice events','אירועי תרגול'),tr('Last activity','פעילות אחרונה'),tr('Roles','תפקידים'),tr('Details','פירוט'),tr('Danger zone','פעולות בלתי הפיכות')].map(x=>el('th',{},x)))));
    const tbody=el('tbody');
    for(const u of owner.users){
     const stageTable=el('table',{},el('thead',{},el('tr',{},...[tr('Stage','שלב'),tr('Best stars','כוכבים'),tr('Attempts','ניסיונות')].map(x=>el('th',{},x)))));
     const stageBody=el('tbody');
     for(const stage of (u.stageProgress||[]))stageBody.append(el('tr',{},el('td',{},stage.stage),el('td',{},stage.bestStars+'/3'),el('td',{},stage.attempts)));
     if(!u.stageProgress?.length)stageBody.append(el('tr',{},el('td',{colSpan:'3'},tr('No recorded stage attempts yet.','עדיין אין ניסיונות מתועדים.'))));
     stageTable.append(stageBody);
     const details=el('details',{},el('summary',{},tr('View stage breakdown','הצגת פירוט השלבים')),stageTable);
     const deleteButton=action(tr('Permanently delete','מחיקה לצמיתות'),async()=>{
      try{
       const prepared=await api('/api/owner/accounts/'+u.id+'/deletion-challenge',{});
       const dialog=el('dialog',{className:'account-delete-dialog'});
       const close=action(tr('Cancel','ביטול'),()=>dialog.close());
       const usernameInput=el('input',{type:'text',autocomplete:'off',autocapitalize:'off',spellcheck:'false',placeholder:u.username,required:true});
       const acknowledged=el('input',{type:'checkbox'});
       const message=el('p',{className:'education-notice','aria-live':'polite'});
       const confirmButton=action(tr('Delete account permanently','מחיקת החשבון לצמיתות'),async()=>{
        confirmButton.disabled=true;
        try{
         await api('/api/owner/accounts/delete',{challenge:prepared.challenge,username:usernameInput.value});
         dialog.close();load().then(()=>root.prepend(statusBox(tr('Account deleted.','החשבון נמחק.'))));
        }catch(error){confirmButton.disabled=false;message.textContent=fail(error)||tr('Deletion was not completed.','המחיקה לא הושלמה.');}
       });
       confirmButton.disabled=true;
       const updateConfirm=()=>{confirmButton.disabled=usernameInput.value!==u.username||!acknowledged.checked;};
       usernameInput.addEventListener('input',updateConfirm);
       acknowledged.addEventListener('change',updateConfirm);
       dialog.append(
        el('h2',{},tr('Permanently delete account?','למחוק את החשבון לצמיתות?')),
        el('p',{},tr('This cannot be undone. The following related data will also be removed:','אי אפשר לבטל את הפעולה. הנתונים הקשורים הבאים יימחקו גם הם:')),
        el('ul',{},
         el('li',{},prepared.impact.classes+' '+tr('classes created by this account (including their class data)','כיתות שנוצרו בחשבון זה (כולל נתוני הכיתה)')),
         el('li',{},prepared.impact.assignments+' '+tr('assignments created by this account or in its classes','משימות שנוצרו בחשבון זה או בכיתות שלו')),
         el('li',{},prepared.impact.recordings+' '+tr('recordings affected, including recordings by other students in deleted classes/assignments','הקלטות שיושפעו, כולל הקלטות של תלמידים אחרים בכיתות או במשימות שיימחקו')),
         el('li',{},prepared.impact.invitations+' '+tr('teacher invitations sent by this account','הזמנות מורים שנשלחו מחשבון זה'))
        ),
        el('p',{className:'education-muted'},tr('The account, password, recovery details, sessions, progress, roles, memberships, and related records will also be removed. This confirmation expires in 10 minutes.','החשבון, הסיסמה, פרטי השחזור, ההפעלות, ההתקדמות, התפקידים, החברויות והרשומות הקשורות יימחקו גם הם. אישור המחיקה יפוג בעוד 10 דקות.')),
        field(tr('Type the exact username to continue: ','יש להקליד את שם המשתמש המדויק כדי להמשיך: ')+u.username,usernameInput),
        el('label',{className:'account-delete-ack'},acknowledged,tr('I understand that this is permanent and may remove classes, assignments, and recordings belonging to other students.','אני מבין/ה שהפעולה לצמיתות ועלולה למחוק כיתות, משימות והקלטות השייכות גם לתלמידים אחרים.')),
        message,
        el('div',{className:'education-actions'},close,confirmButton)
       );
       document.body.append(dialog);
       dialog.addEventListener('close',()=>dialog.remove(),{once:true});
       dialog.showModal();
      }catch(error){fail(error);}
     });
     deleteButton.disabled=u.id===me.playerId;
     tbody.append(el('tr',{},el('td',{},u.displayName+' (@'+u.username+')'),el('td',{},u.level),el('td',{},u.completedStages+'/30'),el('td',{},u.activityCount||0),el('td',{},activityLabel(u.lastActivity)),el('td',{},[u.isOwner?tr('Owner','בעלים'):null,u.isTeacher?tr('Teacher','מורה'):null].filter(Boolean).join(' · ')||tr('Student','תלמיד')),el('td',{},details),el('td',{},deleteButton)));
    }
    table.append(tbody);users.append(table);
   sections.push(el('div',{className:'education-grid'},apps,users));
   sections.push(el('div',{className:'education-grid'},ownerManagement,notificationCard));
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
    el('div',{},el('strong',{},recording.username),el('p',{className:'education-muted'},recording.assignment_title+' · '+new Date(recording.created_at).toLocaleString()),el('small',{className:'education-muted'},(Number(recording.size_bytes)||0).toLocaleString()+' bytes · '+tr('Deletes: ','מחיקה: ')+new Date(recording.expires_at).toLocaleDateString())),
    el('audio',{controls:'',preload:'none',src:'/api/recordings/'+recording.id})
   ));
  }
  panel.append(recordingsCard);
  panel.append(el('h3',{},tr('Students','תלמידים')));
  const table=el('table',{},el('thead',{},el('tr',{},...[tr('Student','תלמיד'),tr('Level','שלב'),tr('Completed stages','שלבים שהושלמו'),tr('Rhythm points','נקודות קצב'),tr('Learning events','אירועי למידה'),tr('Last activity','פעילות אחרונה')].map(x=>el('th',{},x)))));
  const tbody=el('tbody');for(const s of data.students)tbody.append(el('tr',{},el('td',{},s.displayName+' (@'+s.username+')'),el('td',{},s.level),el('td',{},s.completedStages),el('td',{},s.rhythmPoints),el('td',{},s.activityCount||0),el('td',{},activityLabel(s.lastActivity))));
  table.append(tbody);panel.append(table);
  const ca=data.analytics||{};
  panel.append(el('div',{className:'education-stats-strip'},
   el('div',{},el('strong',{},data.students.length),el('span',{},tr('Enrolled students','תלמידים רשומים'))),
   el('div',{},el('strong',{},ca.activeStudents30d||0),el('span',{},tr('Active in 30 days','פעילים ב-30 יום'))),
   el('div',{},el('strong',{},ca.recordedLearningEvents||0),el('span',{},tr('Recorded learning events','אירועי למידה מתועדים'))),
   el('div',{},el('strong',{},ca.successfulAssignmentAttempts||0),el('span',{},tr('Successful assignment attempts','ניסיונות מוצלחים במשימות'))),
   el('div',{},el('strong',{},data.pending.length),el('span',{},tr('Pending join requests','בקשות הצטרפות ממתינות')))
  ));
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
   const detail=el('div',{},el('strong',{},a.title),el('p',{className:'education-muted'},a.level+' · '+a.meter+' · '+a.bars+' '+tr('bar(s)','תיבות')+' · '+a.pattern.map(rhythmCellLabel).join('  |  ')),el('p',{},a.instructions||''),el('p',{className:'education-muted'},(a.completedStudents||0)+' '+tr('of','מתוך')+' '+data.students.length+' '+tr('students completed this assignment.','תלמידים השלימו את המשימה.')),el('p',{className:'education-muted'},(a.successfulAttempts||0)+' / '+(a.attempts||0)+' '+tr('successful attempts','ניסיונות מוצלחים')+' · '+(a.participatingStudents||0)+' '+tr('participating students','תלמידים משתתפים')));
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
