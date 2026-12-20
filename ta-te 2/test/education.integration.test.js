import { env, exports } from "cloudflare:workers";
import { describe, it, expect, vi } from "vitest";
import { handleEducationApi, notifyOwners } from "../src/education.js";
import { purgeExpiredRecordings } from "../src/recordings.js";

const api=(path,options={},ctx)=>exports.default.fetch(new Request("https://ta-te.test"+path,options),env,ctx);
const educationApi=(path,options={},ctx,emailSender,recordingDeleter)=>handleEducationApi(new Request("https://ta-te.test"+path,options),env,ctx,emailSender,recordingDeleter);
const json=value=>JSON.stringify(value);
let registrationIp=1;
const register=async prefix=>{
 const username=prefix+"_"+crypto.randomUUID().replaceAll("-","").slice(0,9);
 const r=await api("/api/auth/register",{method:"POST",headers:{"Content-Type":"application/json","CF-Connecting-IP":"203.0.113."+registrationIp++},body:json({username,password:"Rhythm-Tea-2026!",termsAccepted:true,privacyAcknowledged:true,agePermissionConfirmed:true})});
 const payload=await r.clone().json().catch(()=>({}));
 expect(r.status,JSON.stringify(payload)).toBe(201);
 return {user:payload.user,cookie:r.headers.get("Set-Cookie")?.split(";")[0]};
};

describe("owner, classes, and rhythm assignments",()=>{
 it("keeps teacher applications owner-only, prevents duplicates, and scopes class rosters",async()=>{
  const owner=await register("owner"),teacher=await register("teacher"),student=await register("student"),outsider=await register("outsider");
  await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();

  const ownerView=await (await api("/api/education/me",{headers:{Cookie:owner.cookie}})).json();
  expect(ownerView.isOwner).toBe(true);
  expect(ownerView.isTeacher).toBe(true);

  const application=await educationApi("/api/education/teacher-applications",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({message:"I would like to teach rhythm."})});
  expect(application.status).toBe(201);
  const duplicate=await educationApi("/api/education/teacher-applications",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({message:"Duplicate"})});
  expect(duplicate.status).toBe(409);
  const studentMe=await (await api("/api/education/me",{headers:{Cookie:student.cookie}})).json();
  expect(studentMe.ownerPending).toBe(0);
  expect(studentMe.application).toBeNull();
  const teacherMe=await (await api("/api/education/me",{headers:{Cookie:teacher.cookie}})).json();
  expect(teacherMe.application.status).toBe("pending");

  const forbidden=await api("/api/owner/overview",{headers:{Cookie:student.cookie}});
  expect(forbidden.status).toBe(403);
  const overview=await (await api("/api/owner/overview",{headers:{Cookie:owner.cookie}})).json();
  expect(overview).not.toHaveProperty("emailVaultMigration");
  expect(overview.applications).toHaveLength(1);
  expect(overview.applications[0].username).toBe(teacher.user.username);
  expect(overview.users.length).toBeGreaterThanOrEqual(4);

  const appId=overview.applications[0].id;
  const approve=await api("/api/owner/teacher-applications/"+appId,{method:"POST",headers:{"Content-Type":"application/json",Cookie:owner.cookie},body:json({decision:"approve",password:"Rhythm-Tea-2026!"})});
  expect(approve.status).toBe(200);

  const created=await api("/api/classes",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({name:"Beginner Rhythm",description:"Foundations"})});
  expect(created.status).toBe(201);
  const {class:klass}=await created.json();
  expect(klass.joinCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);

  const joined=await api("/api/classes/join",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({code:klass.joinCode})});
  expect(joined.status).toBe(201);
  const joinId=(await joined.json()).request.id;
  const duplicateJoin=await api("/api/classes/join",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({code:klass.joinCode})});
  expect(duplicateJoin.status).toBe(409);

  const teacherClass=await (await api("/api/classes/"+klass.id,{headers:{Cookie:teacher.cookie}})).json();
  expect(teacherClass.pending).toHaveLength(1);
  expect(teacherClass.students).toHaveLength(0);
  const studentClass=await api("/api/classes/"+klass.id,{headers:{Cookie:student.cookie}});
  expect(studentClass.status).toBe(403);
  const outsiderClass=await api("/api/classes/"+klass.id,{headers:{Cookie:outsider.cookie}});
  expect(outsiderClass.status).toBe(403);

  const accepted=await api("/api/classes/"+klass.id+"/requests",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({requestId:joinId,decision:"approve"})});
  expect(accepted.status).toBe(200);
  const classAfter=await (await api("/api/classes/"+klass.id,{headers:{Cookie:teacher.cookie}})).json();
  expect(classAfter.students).toHaveLength(1);
  expect(classAfter.students[0].id).toBe(student.user.id);

  const assignment=await api("/api/classes/"+klass.id+"/assignments",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({title:"Eighth-note practice",level:1,meter:"4/4",bars:1,bpm:80,pattern:["ee","ee","ee","ee"],targetSuccesses:4})});
  expect(assignment.status).toBe(201);
  const studentAssignments=await api("/api/classes/"+klass.id+"/assignments",{headers:{Cookie:student.cookie}});
  expect(studentAssignments.status).toBe(200);
  expect((await studentAssignments.json()).assignments[0].pattern).toEqual(["ee","ee","ee","ee"]);

  const assignmentId=(await assignment.clone().json()).assignment.id;
  const assignmentView=await api("/api/assignments/"+assignmentId,{headers:{Cookie:student.cookie}});
  expect(assignmentView.status).toBe(200);
  expect((await assignmentView.json()).assignment.successfulAttempts).toBe(0);
  const outsiderAssignment=await api("/api/assignments/"+assignmentId,{headers:{Cookie:outsider.cookie}});
  expect(outsiderAssignment.status).toBe(403);

  const failedAttempt=await api("/api/assignments/"+assignmentId+"/repetitions",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({attemptId:crypto.randomUUID(),stars:1})});
  expect(failedAttempt.status).toBe(200);
  expect((await failedAttempt.json()).successfulAttempts).toBe(0);
  let completedProgress;
  for(let i=0;i<4;i++){
   const repetition=await api("/api/assignments/"+assignmentId+"/repetitions",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({attemptId:crypto.randomUUID(),stars:2})});
   expect(repetition.status).toBe(200);
   completedProgress=await repetition.json();
  }
  expect(completedProgress.successfulAttempts).toBe(4);
  expect(completedProgress.completed).toBe(true);
  const syncedStudentAssignments=await (await api("/api/classes/"+klass.id+"/assignments",{headers:{Cookie:student.cookie}})).json();
  expect(syncedStudentAssignments.assignments[0].successfulAttempts).toBe(4);
  expect(syncedStudentAssignments.assignments[0].completedAt).toBeTruthy();
  const stageCompletion=await api("/api/progress/complete",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({stage:1,accuracy:0.96,turns:4})});
  expect(stageCompletion.status).toBe(200);
  const teacherProgress=await (await api("/api/classes/"+klass.id,{headers:{Cookie:teacher.cookie}})).json();
  expect(teacherProgress.assignments[0].progress).toHaveLength(1);
  expect(teacherProgress.assignments[0].progress[0].successfulAttempts).toBe(4);
  expect(teacherProgress.assignments[0].progress[0].completedAt).toBeTruthy();
  expect(teacherProgress.analytics.progressTimeline.reduce((sum,day)=>sum+day.stageCompletions,0)).toBe(1);
  expect(teacherProgress.analytics.progressTimeline.reduce((sum,day)=>sum+day.successfulAssignmentRepetitions,0)).toBe(4);
  expect(teacherProgress.analytics.activeStudents30d).toBe(1);
  expect(teacherProgress.analytics.recordedLearningEvents).toBe(6);
  expect(teacherProgress.analytics.successfulAssignmentAttempts).toBe(4);
  expect(teacherProgress.assignments[0].attempts).toBe(5);
  expect(teacherProgress.assignments[0].successfulAttempts).toBe(4);
  expect(teacherProgress.assignments[0].participatingStudents).toBe(1);
  const ownerAnalytics=await (await api("/api/owner/overview",{headers:{Cookie:owner.cookie}})).json();
  const studentAnalytics=ownerAnalytics.users.find(user=>user.id===student.user.id);
  expect(studentAnalytics.assignmentCompletions).toBe(1);
  expect(ownerAnalytics.analytics.levelDistribution).toHaveLength(8);
  expect(ownerAnalytics.analytics.progressTimeline.reduce((sum,day)=>sum+day.stageCompletions,0)).toBe(1);
  expect(ownerAnalytics.analytics.progressTimeline.reduce((sum,day)=>sum+day.successfulAssignmentRepetitions,0)).toBe(4);
  expect(ownerAnalytics.analytics.assignmentSummary.attempts).toBe(5);
  expect(ownerAnalytics.analytics.assignmentSummary.successful).toBe(4);
  expect(ownerAnalytics.analytics.assignmentSummary.participatingStudents).toBe(1);
  expect(ownerAnalytics.analytics.recordingSummary.recordings).toBe(0);
  expect(ownerAnalytics.analytics.emailVerification.total).toBeGreaterThanOrEqual(4);
  expect(Array.isArray(ownerAnalytics.analytics.accountCreationTimeline)).toBe(true);

  const invalidPattern=await api("/api/classes/"+klass.id+"/assignments",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({title:"Bad pattern",level:1,meter:"4/4",bars:1,bpm:80,pattern:["ee"],targetSuccesses:3})});
  expect(invalidPattern.status).toBe(400);
 });

 it("rejects class join spam across classes and rejects unauthorised teacher actions",async()=>{
  const teacher=await register("teacher"),student=await register("student");
  await env.DB.prepare("INSERT INTO teacher_roles(player_id) VALUES (?)").bind(teacher.user.id).run();
  const created=await api("/api/classes",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({name:"Class A"})});
  const {class:klass}=await created.json();
  const noRole=await api("/api/classes",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({name:"No"})});
  expect(noRole.status).toBe(403);
  const request=await api("/api/classes/join",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({code:klass.joinCode})});
  expect(request.status).toBe(201);
  const pending=await api("/api/classes/join",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({code:klass.joinCode})});
  expect(pending.status).toBe(409);
 });

 it("supports optional co-teachers only after owner approval and invite acceptance",async()=>{
  const owner=await register("owner"),first=await register("teacher"),second=await register("teacher");
  await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();
  for(const t of [first,second]){
   const app=await educationApi("/api/education/teacher-applications",{method:"POST",headers:{"Content-Type":"application/json",Cookie:t.cookie},body:json({message:"Teaching application"})});
   expect(app.status).toBe(201);
   const overview=await (await api("/api/owner/overview",{headers:{Cookie:owner.cookie}})).json();
   const pending=overview.applications.find(x=>x.username===t.user.username);
   const approved=await api("/api/owner/teacher-applications/"+pending.id,{method:"POST",headers:{"Content-Type":"application/json",Cookie:owner.cookie},body:json({decision:"approve",password:"Rhythm-Tea-2026!"})});
   expect(approved.status).toBe(200);
  }
  const created=await api("/api/classes",{method:"POST",headers:{"Content-Type":"application/json",Cookie:first.cookie},body:json({name:"Shared teaching"})});
  const {class:klass}=await created.json();
  const invite=await api("/api/classes/"+klass.id+"/teachers",{method:"POST",headers:{"Content-Type":"application/json",Cookie:first.cookie},body:json({username:second.user.username})});
  expect(invite.status).toBe(201);
  const incoming=await (await api("/api/education/teacher-invitations",{headers:{Cookie:second.cookie}})).json();
  expect(incoming.invitations).toHaveLength(1);
  const accepted=await api("/api/education/teacher-invitations/"+incoming.invitations[0].id,{method:"POST",headers:{"Content-Type":"application/json",Cookie:second.cookie},body:json({decision:"accept"})});
  expect(accepted.status).toBe(200);
  const shared=await (await api("/api/classes/"+klass.id,{headers:{Cookie:second.cookie}})).json();
  expect(shared.coTeachers.map(t=>t.id)).toContain(first.user.id);
  expect(shared.coTeachers.map(t=>t.id)).toContain(second.user.id);
 });
 it("sends an Owner email test only to that Owner's own verified address",async()=>{
  const owner=await register("eowner"),outsider=await register("eoutsider");
  await env.DB.prepare("DELETE FROM owner_roles").run();
  const ownerEmail=owner.user.username+"@example.com";
  await env.DB.prepare("UPDATE players SET email=?,email_verified=1 WHERE id=?").bind(ownerEmail,owner.user.id).run();
  await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();
  const mailEnv=Object.assign(Object.create(env),{
   EMAIL_VAULT_KEY:"test-email-vault-key",
   GMAIL_SMTP_USER:"tate.netpage@gmail.com",
   GMAIL_SMTP_APP_PASSWORD:"test-app-password",
   GMAIL_FROM:"tate.netpage@gmail.com",
  });
  const emails=[];
  const sender=async(_env,message)=>{emails.push(message);return {sent:true};};
  const request=(cookie,ip)=>new Request("https://ta-te.test/api/owner/email-test",{
   method:"POST",
   headers:{Cookie:cookie,Origin:"https://ta-te.test","Content-Type":"application/json","CF-Connecting-IP":ip},
   body:json({password:"Rhythm-Tea-2026!"}),
  });
  const sent=await handleEducationApi(request(owner.cookie,"203.0.113.70"),mailEnv,undefined,sender);
  expect(sent.status).toBe(200);
  expect(await sent.json()).toEqual({ok:true});
  expect(emails).toHaveLength(1);
  expect(emails[0].to).toBe(ownerEmail);
  expect(emails[0].subject).toBe("Ta-Te email delivery test");
  const denied=await handleEducationApi(request(outsider.cookie,"203.0.113.71"),mailEnv,undefined,sender);
  expect(denied.status).toBe(403);
  expect(emails).toHaveLength(1);
 });
 it("sends generic Gmail alerts only to verified Owner addresses",async()=>{
  const owner=await register("owner"),applicant=await register("applicant");
  await env.DB.prepare("DELETE FROM owner_roles").run();
  const ownerEmail=owner.user.username+"@example.com";
  await env.DB.prepare("UPDATE players SET email=?,email_verified=1 WHERE id=?").bind(ownerEmail,owner.user.id).run();
  await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();
  const status=await (await api("/api/owner/email-status",{headers:{Cookie:owner.cookie}})).json();
  expect(status.recipient).toBe(ownerEmail);
  expect(status.recipientVerified).toBe(true);
  const mailEnv=Object.assign(Object.create(env),{
   GMAIL_SMTP_USER:"tate.netpage@gmail.com",
   GMAIL_SMTP_APP_PASSWORD:"test-app-password",
   GMAIL_FROM:"tate.netpage@gmail.com",
  });
  const mailStatusResponse=await handleEducationApi(new Request("https://ta-te.test/api/owner/email-status",{headers:{Cookie:owner.cookie}}),mailEnv);
  expect(mailStatusResponse.status).toBe(200);
  expect((await mailStatusResponse.json()).configured).toBe(true);
  const pushes=[],emails=[];
  await notifyOwners(mailEnv,async(url,options)=>{pushes.push({url:String(url),options});return new Response(null,{status:200});},
   async(_env,message)=>{emails.push(message);return {sent:true};});
  expect(pushes).toHaveLength(0);
  expect(emails).toHaveLength(1);
  expect(emails[0].to).toBe(ownerEmail);
  expect(emails[0].subject).toContain("teacher application");
  expect(emails[0].text).toContain("Owner dashboard");
  expect(emails[0].text).not.toContain(applicant.user.username);
  expect(emails[0].text).not.toContain("private application message");
 });
 it("requires a fresh correct password before Owner grants and does not mutate state on failure",async()=>{
  const owner=await register("owner"),target=await register("target");
  await env.DB.prepare("DELETE FROM owner_roles").run();
  await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();
  const call=password=>api("/api/owner/owners",{method:"POST",headers:{"Content-Type":"application/json",Cookie:owner.cookie},body:json({username:target.user.username,...(password===undefined?{}:{password})})});
  expect((await call(undefined)).status).toBe(401);
  expect((await call("Incorrect-Password-2026!")).status).toBe(401);
  expect(await env.DB.prepare("SELECT player_id FROM owner_roles WHERE player_id=?").bind(target.user.id).first()).toBeNull();
  const accepted=await call("Rhythm-Tea-2026!");
  expect(accepted.status).toBe(201);
  expect(await env.DB.prepare("SELECT player_id FROM owner_roles WHERE player_id=?").bind(target.user.id).first()).not.toBeNull();
 });

 it("supports multiple Owners, restricts management to Owners, and protects the final Owner",async()=>{
  const owner=await register("owner"),second=await register("second"),outsider=await register("outsider");
  await env.DB.prepare("DELETE FROM owner_roles").run();
  await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();
  const forbidden=await api("/api/owner/owners",{headers:{Cookie:outsider.cookie}});
  expect(forbidden.status).toBe(403);
  const promoted=await api("/api/owner/owners",{method:"POST",headers:{"Content-Type":"application/json",Cookie:owner.cookie},body:json({username:second.user.username,password:"Rhythm-Tea-2026!"})});
  expect(promoted.status).toBe(201);
  const secondOwnerView=await api("/api/owner/overview",{headers:{Cookie:second.cookie}});
  expect(secondOwnerView.status).toBe(200);
  const roster=await (await api("/api/owner/owners",{headers:{Cookie:second.cookie}})).json();
  expect(roster.owners).toHaveLength(2);
  const revoke=await api("/api/owner/owners/"+owner.user.id,{method:"POST",headers:{"Content-Type":"application/json",Cookie:second.cookie},body:json({action:"revoke",password:"Rhythm-Tea-2026!"})});
  expect(revoke.status).toBe(200);
  const lastOwner=await api("/api/owner/owners/"+second.user.id,{method:"POST",headers:{"Content-Type":"application/json",Cookie:second.cookie},body:json({action:"revoke",password:"Rhythm-Tea-2026!"})});
  expect(lastOwner.status).toBe(409);
  const nonOwnerPromote=await api("/api/owner/owners",{method:"POST",headers:{"Content-Type":"application/json",Cookie:outsider.cookie},body:json({username:outsider.user.username})});
  expect(nonOwnerPromote.status).toBe(403);
 });

 it("does not expose or send Owner ntfy notifications",async()=>{
  const owner=await register("owner");
  await env.DB.prepare("DELETE FROM owner_roles").run();
  await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();
  const sends=[];
  await notifyOwners(env,async(url,options)=>{sends.push({url:String(url),options});return new Response(null,{status:200});});
  expect(sends).toHaveLength(0);
  const topic=await educationApi("/api/owner/notifications",{headers:{Cookie:owner.cookie}});
  const test=await educationApi("/api/owner/notifications/test",{method:"POST",headers:{Cookie:owner.cookie}});
  expect(topic.status).toBe(404);
  expect(test.status).toBe(404);
 });
 it("does not use ntfy when a teacher application is submitted",async()=>{
  const owner=await register("owner"),applicant=await register("applicant");
  await env.DB.prepare("DELETE FROM owner_roles").run();
  await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();
  const pending=[],sends=[];
  const submitted=await educationApi("/api/education/teacher-applications",{method:"POST",headers:{"Content-Type":"application/json",Cookie:applicant.cookie},body:json({message:"private application message"})},{waitUntil:p=>pending.push(p),ntfyFetch:async(url,options)=>{sends.push({url:String(url),options});return new Response(null,{status:200});}});
  expect(submitted.status).toBe(201);
  await Promise.all(pending);
  expect(sends).toHaveLength(0);
 });
 it("stores private class recordings and restricts playback to the student and class teachers",async()=>{
  const teacher=await register("teacher"),student=await register("student"),outsider=await register("outsider");
  await env.DB.prepare("INSERT INTO teacher_roles(player_id) VALUES (?)").bind(teacher.user.id).run();
  const created=await api("/api/classes",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({name:"Recording review class"})});
  expect(created.status).toBe(201);
  const {class:klass}=await created.json();
  const joined=await api("/api/classes/join",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({code:klass.joinCode})});
  expect(joined.status).toBe(201);
  const requestId=(await joined.json()).request.id;
  const approved=await api("/api/classes/"+klass.id+"/requests",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({requestId,decision:"approve"})});
  expect(approved.status).toBe(200);
  const assignment=await api("/api/classes/"+klass.id+"/assignments",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({title:"Say the rhythm",level:1,meter:"4/4",bars:1,bpm:80,pattern:["ee","ee","ee","ee"],targetSuccesses:2})});
  expect(assignment.status).toBe(201);
  const assignmentId=(await assignment.json()).assignment.id;
  const storageEnv=Object.assign(Object.create(env),{
   SUPABASE_URL:"https://storage.example",
   SUPABASE_SECRET_KEY:"test-only-secret",
   SUPABASE_BUCKET:"student-recordings"
  });
  const calls=[];
  vi.stubGlobal("fetch",async(url,options={})=>{
   calls.push({url:String(url),options});
   return options.method==="GET"
    ?new Response(new Uint8Array([1,2,3]),{status:200,headers:{"Content-Type":"audio/webm"}})
    :new Response(null,{status:200});
  });
  try {
   const uploaded=await handleEducationApi(new Request("https://ta-te.test/api/assignments/"+assignmentId+"/recordings",{method:"POST",headers:{Cookie:student.cookie,"Content-Type":"audio/webm"},body:new Uint8Array([1,2,3])}),storageEnv);
   expect(uploaded.status).toBe(201);
   const recordingId=(await uploaded.json()).recording.id;
   expect(calls[0].url).toContain("https://storage.example/storage/v1/object/student-recordings/");
   expect(calls[0].options.headers.apikey).toBe("test-only-secret");
   expect(calls[0].options.headers.Authorization).toBeUndefined();

   const teacherList=await handleEducationApi(new Request("https://ta-te.test/api/classes/"+klass.id+"/recordings",{headers:{Cookie:teacher.cookie}}),storageEnv);
   expect(teacherList.status).toBe(200);
   expect((await teacherList.json()).recordings).toHaveLength(1);
   const outsiderList=await handleEducationApi(new Request("https://ta-te.test/api/classes/"+klass.id+"/recordings",{headers:{Cookie:outsider.cookie}}),storageEnv);
   expect(outsiderList.status).toBe(403);

   const teacherAudio=await handleEducationApi(new Request("https://ta-te.test/api/recordings/"+recordingId,{headers:{Cookie:teacher.cookie}}),storageEnv);
   expect(teacherAudio.status).toBe(200);
   expect([...new Uint8Array(await teacherAudio.arrayBuffer())]).toEqual([1,2,3]);
   const outsiderAudio=await handleEducationApi(new Request("https://ta-te.test/api/recordings/"+recordingId,{headers:{Cookie:outsider.cookie}}),storageEnv);
   expect(outsiderAudio.status).toBe(403);

   // A different student in the same class must not gain access just by knowing the recording ID.
   const secondStudent=await register("student");
   const secondJoin=await api("/api/classes/join",{method:"POST",headers:{"Content-Type":"application/json",Cookie:secondStudent.cookie},body:json({code:klass.joinCode})});
   expect(secondJoin.status).toBe(201);
   const secondRequestId=(await secondJoin.json()).request.id;
   const secondApproved=await api("/api/classes/"+klass.id+"/requests",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({requestId:secondRequestId,decision:"approve"})});
   expect(secondApproved.status).toBe(200);
   const crossStudentAudio=await handleEducationApi(new Request("https://ta-te.test/api/recordings/"+recordingId,{headers:{Cookie:secondStudent.cookie}}),storageEnv);
   expect(crossStudentAudio.status).toBe(403);

   // The student can still retrieve their own recording.
   const ownAudio=await handleEducationApi(new Request("https://ta-te.test/api/recordings/"+recordingId,{headers:{Cookie:student.cookie}}),storageEnv);
   expect(ownAudio.status).toBe(200);
   expect(ownAudio.headers.get("Cache-Control")).toBe("private, no-store");

   // Removing a teacher's class assignment revokes recording access immediately.
   await env.DB.prepare("DELETE FROM class_teachers WHERE class_id=? AND teacher_id=?").bind(klass.id,teacher.user.id).run();
   const formerTeacherAudio=await handleEducationApi(new Request("https://ta-te.test/api/recordings/"+recordingId,{headers:{Cookie:teacher.cookie}}),storageEnv);
   expect(formerTeacherAudio.status).toBe(403);

   // Owner access is explicit and remains separate from ordinary teacher membership.
   const owner=await register("owner");
   await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();
   const ownerAudio=await handleEducationApi(new Request("https://ta-te.test/api/recordings/"+recordingId,{headers:{Cookie:owner.cookie}}),storageEnv);
   expect(ownerAudio.status).toBe(200);

   // No session is never sufficient, even if the recording identifier is known.
   const anonymousAudio=await handleEducationApi(new Request("https://ta-te.test/api/recordings/"+recordingId),storageEnv);
   expect(anonymousAudio.status).toBe(401);

   // A non-member cannot upload to the assignment, and the request never reaches Storage.
   const storageCallsBefore=calls.length;
   const outsiderUpload=await handleEducationApi(new Request("https://ta-te.test/api/assignments/"+assignmentId+"/recordings",{method:"POST",headers:{"Content-Type":"audio/webm",Cookie:outsider.cookie},body:new Uint8Array([4,5,6])}),storageEnv);
   expect(outsiderUpload.status).toBe(403);
   expect(calls).toHaveLength(storageCallsBefore);
  } finally {
   vi.unstubAllGlobals();
  }
 });


});

describe("recording quota simulations",()=>{
 const fixture=async(prefix,studentPrefixes)=>{
  const teacher=await register(prefix.slice(0,8)+"t");
  await env.DB.prepare("INSERT INTO teacher_roles(player_id) VALUES (?)").bind(teacher.user.id).run();
  const created=await api("/api/classes",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({name:"Quota simulation class"})});
  expect(created.status).toBe(201);
  const {class:klass}=await created.json();
  const students=[];
  for(const studentPrefix of studentPrefixes){
   const student=await register(studentPrefix);
   const joined=await api("/api/classes/join",{method:"POST",headers:{"Content-Type":"application/json",Cookie:student.cookie},body:json({code:klass.joinCode})});
   expect(joined.status).toBe(201);
   const requestId=(await joined.json()).request.id;
   const approved=await api("/api/classes/"+klass.id+"/requests",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({requestId,decision:"approve"})});
   expect(approved.status).toBe(200);
   students.push(student);
  }
  const assignment=await api("/api/classes/"+klass.id+"/assignments",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({title:"Quota test",level:1,meter:"4/4",bars:1,bpm:80,pattern:["ee","ee","ee","ee"],targetSuccesses:2})});
  expect(assignment.status).toBe(201);
  return {teacher,students,klass,assignmentId:(await assignment.json()).assignment.id};
 };
 const storageEnv=(extra={})=>Object.assign(Object.create(env),{
  SUPABASE_URL:"https://storage.example",
  SUPABASE_SECRET_KEY:"test-only-secret",
  SUPABASE_BUCKET:"student-recordings",
  ...extra
 });
 const upload=(student,assignmentId,storeEnv,size)=>handleEducationApi(new Request("https://ta-te.test/api/assignments/"+assignmentId+"/recordings",{
  method:"POST",headers:{Cookie:student.cookie,"Content-Type":"audio/webm"},body:new Uint8Array(size)
 }),storeEnv);

 it("enforces per-student and combined byte quotas at exact boundaries",async()=>{
  const {students,assignmentId}=await fixture("quota",["qstudent","qstudent","qstudent"]);
  const current=await env.DB.prepare("SELECT COALESCE(SUM(size_bytes),0) AS n FROM student_recordings WHERE expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')").first();
  const storeEnv=storageEnv({
   RECORDING_MAX_FILE_BYTES:"10",
   RECORDING_STUDENT_QUOTA_BYTES:"10",
   RECORDING_TOTAL_QUOTA_BYTES:String(Number(current.n||0)+20),
   RECORDING_DAILY_UPLOAD_LIMIT:"10"
  });
  let storageCalls=0;
  vi.stubGlobal("fetch",async()=>{storageCalls++;return new Response(null,{status:200});});
  try{
   expect((await upload(students[0],assignmentId,storeEnv,10)).status).toBe(201);
   const afterFirst=storageCalls;
   expect((await upload(students[0],assignmentId,storeEnv,1)).status).toBe(429);
   expect(storageCalls).toBe(afterFirst);
   expect((await upload(students[1],assignmentId,storeEnv,5)).status).toBe(201);
   expect((await upload(students[2],assignmentId,storeEnv,5)).status).toBe(201);
   const beforeGlobalDenial=storageCalls;
   expect((await upload(students[2],assignmentId,storeEnv,1)).status).toBe(429);
   expect(storageCalls).toBe(beforeGlobalDenial);
   const totals=await env.DB.prepare("SELECT COALESCE(SUM(size_bytes),0) AS n FROM student_recordings WHERE student_id IN (?,?,?)").bind(students[0].user.id,students[1].user.id,students[2].user.id).first();
   expect(Number(totals.n)).toBe(20);
  }finally{vi.unstubAllGlobals();}
 });

 it("enforces the daily upload-count cap independently of byte quotas",async()=>{
  const {students,assignmentId}=await fixture("daily",["dailystu"]);
  const current=await env.DB.prepare("SELECT COALESCE(SUM(size_bytes),0) AS n FROM student_recordings WHERE expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')").first();
  const storeEnv=storageEnv({
   RECORDING_MAX_FILE_BYTES:"10",
   RECORDING_STUDENT_QUOTA_BYTES:"100",
   RECORDING_TOTAL_QUOTA_BYTES:String(Number(current.n||0)+100),
   RECORDING_DAILY_UPLOAD_LIMIT:"1"
  });
  vi.stubGlobal("fetch",async()=>new Response(null,{status:200}));
  try{
   expect((await upload(students[0],assignmentId,storeEnv,1)).status).toBe(201);
   expect((await upload(students[0],assignmentId,storeEnv,1)).status).toBe(429);
  }finally{vi.unstubAllGlobals();}
 });

 it("allows only one of two simultaneous uploads to reserve the same remaining quota",async()=>{
  const {students,assignmentId}=await fixture("race",["racestu"]);
  const current=await env.DB.prepare("SELECT COALESCE(SUM(size_bytes),0) AS n FROM student_recordings WHERE expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')").first();
  const storeEnv=storageEnv({
   RECORDING_MAX_FILE_BYTES:"10",
   RECORDING_STUDENT_QUOTA_BYTES:"6",
   RECORDING_TOTAL_QUOTA_BYTES:String(Number(current.n||0)+6),
   RECORDING_DAILY_UPLOAD_LIMIT:"10"
  });
  vi.stubGlobal("fetch",async()=>new Response(null,{status:200}));
  try{
   const responses=await Promise.all([
    upload(students[0],assignmentId,storeEnv,6),
    upload(students[0],assignmentId,storeEnv,6)
   ]);
   expect(responses.map(response=>response.status).sort()).toEqual([201,429]);
   const reservations=await env.DB.prepare("SELECT COUNT(*) AS n FROM recording_upload_reservations WHERE student_id=?").bind(students[0].user.id).first();
   expect(Number(reservations.n)).toBe(0);
   const recordings=await env.DB.prepare("SELECT COUNT(*) AS n FROM student_recordings WHERE student_id=?").bind(students[0].user.id).first();
   expect(Number(recordings.n)).toBe(1);
  }finally{vi.unstubAllGlobals();}
 });

 it("rejects an oversized streamed body before contacting Storage",async()=>{
  const {students,assignmentId}=await fixture("size",["sizestu"]);
  const storeEnv=storageEnv({RECORDING_MAX_FILE_BYTES:"4"});
  const calls=[];
  vi.stubGlobal("fetch",async(url,options)=>{calls.push({url:String(url),options});return new Response(null,{status:200});});
  try{
   const response=await upload(students[0],assignmentId,storeEnv,5);
   expect(response.status).toBe(413);
   expect(calls).toHaveLength(0);
  }finally{vi.unstubAllGlobals();}
 });

 it("keeps quota reserved after failed storage cleanup and releases it only after retry succeeds",async()=>{
  const {students,assignmentId}=await fixture("retry",["retrystu"]);
  const storeEnv=storageEnv({RECORDING_MAX_FILE_BYTES:"10",RECORDING_STUDENT_QUOTA_BYTES:"10",RECORDING_TOTAL_QUOTA_BYTES:"100"});
  const calls=[];
  vi.stubGlobal("fetch",async(url,options)=>{
   calls.push(options.method);
   return options.method==="POST"?new Response("failed",{status:503}):new Response("failed",{status:503});
  });
  try{
   const response=await upload(students[0],assignmentId,storeEnv,4);
   expect(response.status).toBe(502);
   const held=await env.DB.prepare("SELECT id,storage_path FROM recording_upload_reservations WHERE student_id=?").bind(students[0].user.id).first();
   expect(held).not.toBeNull();
   expect(calls).toEqual(["POST","DELETE"]);
   await env.DB.prepare("UPDATE recording_upload_reservations SET expires_at='2000-01-01T00:00:00.000Z' WHERE id=?").bind(held.id).run();
   const cleanup=await purgeExpiredRecordings(storeEnv,async(_url,options)=>{
    expect(options.method).toBe("DELETE");
    return new Response(null,{status:204});
   });
   expect(cleanup.failed).toBe(0);
   expect(await env.DB.prepare("SELECT id FROM recording_upload_reservations WHERE id=?").bind(held.id).first()).toBeNull();
  }finally{vi.unstubAllGlobals();}
 });
});


describe("owner account deletion",()=>{
 it("requires a short-lived username confirmation and removes linked account/class data",async()=>{
  const owner=await register("delowner"),backup=await register("delbackup"),target=await register("deltarget");
  await env.DB.batch([
   env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id),
   env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(backup.user.id),
   env.DB.prepare("INSERT INTO teacher_roles(player_id,granted_by) VALUES (?,?)").bind(target.user.id,owner.user.id),
   env.DB.prepare("INSERT INTO classes(id,name,description,join_code_hash,created_by) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),"Deletion test class","Synthetic test class","join_"+crypto.randomUUID(),target.user.id),
  ]);
  const klass=await env.DB.prepare("SELECT id FROM classes WHERE created_by=?").bind(target.user.id).first();
  const assignmentId=crypto.randomUUID();
  await env.DB.batch([
   env.DB.prepare("INSERT INTO class_memberships(id,class_id,student_id,status) VALUES (?,?,?,'active')").bind(crypto.randomUUID(),klass.id,target.user.id),
   env.DB.prepare("INSERT INTO class_assignments(id,class_id,created_by,title,meter,level,bars,bpm,pattern_json) VALUES (?,?,?,'Synthetic assignment','4/4',1,1,80,'[\"ee\",\"ee\",\"ee\",\"ee\"]')").bind(assignmentId,klass.id,target.user.id),
  ]);
  const recordingPath=klass.id+"/"+assignmentId+"/"+target.user.id+"/synthetic.webm";
  const reservationPath=klass.id+"/"+assignmentId+"/"+target.user.id+"/inflight.webm";
  await env.DB.batch([
   env.DB.prepare("INSERT INTO student_recordings (id,assignment_id,class_id,student_id,storage_path,mime_type,size_bytes,expires_at) VALUES (?,?,?,?,?,'audio/webm',12,?)")
    .bind(crypto.randomUUID(),assignmentId,klass.id,target.user.id,recordingPath,new Date(Date.now()+86400000).toISOString()),
   env.DB.prepare("INSERT INTO recording_upload_reservations (id,student_id,assignment_id,class_id,storage_path,size_bytes,expires_at) VALUES (?,?,?,?,?,?,?)")
    .bind(crypto.randomUUID(),target.user.id,assignmentId,klass.id,reservationPath,12,new Date(Date.now()+3600000).toISOString())
  ]);
  const deletedPaths=[];
  const headers={"Content-Type":"application/json",Cookie:owner.cookie,Origin:"https://ta-te.test"};
  const challengeResponse=await api("/api/owner/accounts/"+target.user.id+"/deletion-challenge",{method:"POST",headers,body:json({password:"Rhythm-Tea-2026!"})});
  expect(challengeResponse.status).toBe(201);
  const prepared=await challengeResponse.json();
  expect(prepared.impact.classes).toBe(1);
  expect(prepared.impact.assignments).toBe(1);
  expect(prepared.impact.recordings).toBe(2);
  const mismatch=await api("/api/owner/accounts/delete",{method:"POST",headers,body:json({challenge:prepared.challenge,username:"not_the_username",password:"Rhythm-Tea-2026!"})});
  expect(mismatch.status).toBe(400);
  const deleted=await educationApi("/api/owner/accounts/delete",{method:"POST",headers,body:json({challenge:prepared.challenge,username:target.user.username,password:"Rhythm-Tea-2026!"})},undefined,undefined,async(_env,path)=>{deletedPaths.push(path);return true;});
  expect(deleted.status).toBe(200);
  expect((await deleted.json()).ok).toBe(true);
  expect(deletedPaths).toEqual([recordingPath,reservationPath].sort());
  expect(await env.DB.prepare("SELECT id FROM players WHERE id=?").bind(target.user.id).first()).toBeNull();
  expect(await env.DB.prepare("SELECT id FROM classes WHERE id=?").bind(klass.id).first()).toBeNull();
  expect(await env.DB.prepare("SELECT id FROM class_assignments WHERE id=?").bind(assignmentId).first()).toBeNull();
  expect(await env.DB.prepare("SELECT token_hash FROM sessions WHERE player_id=?").bind(target.user.id).first()).toBeNull();
  expect(await env.DB.prepare("SELECT id FROM recording_upload_reservations WHERE student_id=?").bind(target.user.id).first()).toBeNull();
  const replay=await api("/api/owner/accounts/delete",{method:"POST",headers,body:json({challenge:prepared.challenge,username:target.user.username,password:"Rhythm-Tea-2026!"})});
  expect(replay.status).toBe(410);
  expect(Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM owner_roles WHERE player_id IN (?,?)").bind(owner.user.id,backup.user.id).first()).n)).toBe(2);
 });
});


describe("class-code guessing protection", () => {
  it("rate-limits repeated class-code guesses for one signed-in account", async () => {
    const student = await register("guess");
    const attempt = () => api("/api/classes/join", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: student.cookie },
      body: json({ code: "ABCDEFGH" }),
    });
    for (let index = 0; index < 9; index++) {
      const response = await attempt();
      expect(response.status).toBe(404);
      expect((await response.json()).error).toBe("class_not_found_or_closed");
    }
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBe("120");
    expect((await blocked.json()).error).toBe("join_request_rate_limited");
  });
});
