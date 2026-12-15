import { env, exports } from "cloudflare:workers";
import { describe, it, expect } from "vitest";

const api=(path,options={})=>exports.default.fetch("https://ta-te.test"+path,options);
const json=value=>JSON.stringify(value);
const register=async prefix=>{
 const username=prefix+"_"+crypto.randomUUID().replaceAll("-","").slice(0,9);
 const r=await api("/api/auth/register",{method:"POST",headers:{"Content-Type":"application/json"},body:json({username,password:"Rhythm-Tea-2026!"})});
 expect(r.status).toBe(201);
 return {user:(await r.json()).user,cookie:r.headers.get("Set-Cookie")?.split(";")[0]};
};

describe("owner, classes, and rhythm assignments",()=>{
 it("keeps teacher applications owner-only, prevents duplicates, and scopes class rosters",async()=>{
  const owner=await register("owner"),teacher=await register("teacher"),student=await register("student"),outsider=await register("outsider");
  await env.DB.prepare("INSERT INTO owner_roles(player_id) VALUES (?)").bind(owner.user.id).run();

  const ownerView=await (await api("/api/education/me",{headers:{Cookie:owner.cookie}})).json();
  expect(ownerView.isOwner).toBe(true);
  expect(ownerView.isTeacher).toBe(true);

  const application=await api("/api/education/teacher-applications",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({message:"I would like to teach rhythm."})});
  expect(application.status).toBe(201);
  const duplicate=await api("/api/education/teacher-applications",{method:"POST",headers:{"Content-Type":"application/json",Cookie:teacher.cookie},body:json({message:"Duplicate"})});
  expect(duplicate.status).toBe(409);
  const studentMe=await (await api("/api/education/me",{headers:{Cookie:student.cookie}})).json();
  expect(studentMe.ownerPending).toBe(0);
  expect(studentMe.application).toBeNull();
  const teacherMe=await (await api("/api/education/me",{headers:{Cookie:teacher.cookie}})).json();
  expect(teacherMe.application.status).toBe("pending");

  const forbidden=await api("/api/owner/overview",{headers:{Cookie:student.cookie}});
  expect(forbidden.status).toBe(403);
  const overview=await (await api("/api/owner/overview",{headers:{Cookie:owner.cookie}})).json();
  expect(overview.applications).toHaveLength(1);
  expect(overview.applications[0].username).toBe(teacher.user.username);
  expect(overview.users.length).toBeGreaterThanOrEqual(4);

  const appId=overview.applications[0].id;
  const approve=await api("/api/owner/teacher-applications/"+appId,{method:"POST",headers:{"Content-Type":"application/json",Cookie:owner.cookie},body:json({decision:"approve"})});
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
  const teacherProgress=await (await api("/api/classes/"+klass.id,{headers:{Cookie:teacher.cookie}})).json();
  expect(teacherProgress.assignments[0].progress).toHaveLength(1);
  expect(teacherProgress.assignments[0].progress[0].successfulAttempts).toBe(4);
  expect(teacherProgress.assignments[0].progress[0].completedAt).toBeTruthy();
  const ownerAnalytics=await (await api("/api/owner/overview",{headers:{Cookie:owner.cookie}})).json();
  const studentAnalytics=ownerAnalytics.users.find(user=>user.id===student.user.id);
  expect(studentAnalytics.assignmentCompletions).toBe(1);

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
   const app=await api("/api/education/teacher-applications",{method:"POST",headers:{"Content-Type":"application/json",Cookie:t.cookie},body:json({message:"Teaching application"})});
   expect(app.status).toBe(201);
   const overview=await (await api("/api/owner/overview",{headers:{Cookie:owner.cookie}})).json();
   const pending=overview.applications.find(x=>x.username===t.user.username);
   const approved=await api("/api/owner/teacher-applications/"+pending.id,{method:"POST",headers:{"Content-Type":"application/json",Cookie:owner.cookie},body:json({decision:"approve"})});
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
});
